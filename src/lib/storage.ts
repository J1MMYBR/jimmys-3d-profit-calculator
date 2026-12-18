import type { AppState, GistSyncConfig } from '../types';
import { getDefaultState, normalizeState } from './defaults';
import { idbGet, idbSet, isIndexedDBSupported } from './indexedDb';

export const STORAGE_KEY = 'makercalc3d_state_v1';
export const THEME_STORAGE_KEY = 'makercalc3d_theme';
export const GIST_CONFIG_KEY = 'jimmys3d_gist_config_v1';
/** Último estado sincronizado com o Gist (base do merge de 3 vias). Fica só no IndexedDB. */
export const SYNC_BASE_KEY = 'jimmys3d_sync_base_v1';

export async function loadSyncBase(): Promise<AppState | null> {
  const raw = await idbGet<unknown>(SYNC_BASE_KEY);
  return raw ? normalizeState(raw) : null;
}

export async function persistSyncBase(state: AppState | null): Promise<boolean> {
  return idbSet(SYNC_BASE_KEY, state);
}

/**
 * Leitura síncrona inicial (localStorage) para primeira renderização imediata.
 */
export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw);
    return normalizeState(parsed);
  } catch (err) {
    console.error('Erro ao ler localStorage:', err);
    return getDefaultState();
  }
}

/**
 * Hidratação assíncrona do IndexedDB (com migração automática do localStorage).
 * Garante suporte a centenas de projetos + miniaturas sem estourar os 5 MB do localStorage.
 */
export async function loadStateAsync(): Promise<{
  state: AppState;
  backend: 'indexeddb' | 'localstorage';
}> {
  const localFallback = loadState();
  if (!isIndexedDBSupported()) {
    return { state: localFallback, backend: 'localstorage' };
  }

  const fromIdb = await idbGet<unknown>(STORAGE_KEY);
  if (fromIdb) {
    const normalizedIdb = normalizeState(fromIdb);
    // Se o localStorage tiver timestamp mais recente (ex.: importação anterior), respeita o mais novo
    if (
      localFallback.updatedAt &&
      (!normalizedIdb.updatedAt || localFallback.updatedAt > normalizedIdb.updatedAt)
    ) {
      await idbSet(STORAGE_KEY, localFallback);
      return { state: localFallback, backend: 'indexeddb' };
    }
    return { state: normalizedIdb, backend: 'indexeddb' };
  }

  // Primeira vez usando IndexedDB: migra o estado atual do localStorage
  await idbSet(STORAGE_KEY, localFallback);
  return { state: localFallback, backend: 'indexeddb' };
}

/**
 * Salva o estado no IndexedDB (armazenamento principal sem limite de 5 MB)
 * e espelha no localStorage com fallback seguro sem miniaturas caso a cota de 5 MB lote.
 */
export async function persistStateAsync(state: AppState): Promise<boolean> {
  let savedIdb = false;
  if (isIndexedDBSupported()) {
    savedIdb = await idbSet(STORAGE_KEY, state);
  }

  let savedLocal = false;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    savedLocal = true;
  } catch {
    // Se localStorage atingir a cota (~5 MB) por causa de muitas miniaturas,
    // salva no localStorage a cópia leve sem as miniaturas (as fotos ficam seguras no IndexedDB!)
    try {
      const liteState: AppState = {
        ...state,
        projects: state.projects.map((p) => ({ ...p, thumbnailDataUrl: undefined })),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(liteState));
      savedLocal = true;
    } catch {
      savedLocal = false;
    }
  }

  return savedIdb || savedLocal;
}

export function persistState(state: AppState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (err) {
    console.error('Erro ao salvar no navegador:', err);
    return false;
  }
}

export function estimateStateSizeKB(state: AppState): {
  totalKB: number;
  thumbnailsKB: number;
  thumbnailsCount: number;
} {
  const fullBytes = new Blob([JSON.stringify(state)]).size;
  let thumbChars = 0;
  let thumbnailsCount = 0;
  for (const p of state.projects) {
    if (p.thumbnailDataUrl) {
      thumbChars += p.thumbnailDataUrl.length;
      thumbnailsCount++;
    }
  }
  return {
    totalKB: Number((fullBytes / 1024).toFixed(1)),
    thumbnailsKB: Number((thumbChars / 1024).toFixed(1)),
    thumbnailsCount,
  };
}

export function loadGistConfig(): GistSyncConfig {
  try {
    const raw = localStorage.getItem(GIST_CONFIG_KEY);
    if (!raw) {
      return { token: '', gistId: '' };
    }
    const parsed = JSON.parse(raw) as Partial<GistSyncConfig>;
    return {
      token: typeof parsed.token === 'string' ? parsed.token : '',
      gistId: typeof parsed.gistId === 'string' ? parsed.gistId : '',
      lastSyncedAt: parsed.lastSyncedAt,
      lastRemoteUpdatedAt: parsed.lastRemoteUpdatedAt,
      gistUrl: parsed.gistUrl,
    };
  } catch {
    return { token: '', gistId: '' };
  }
}

export function persistGistConfig(config: GistSyncConfig): void {
  try {
    localStorage.setItem(GIST_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

export function clearGistConfig(): void {
  try {
    localStorage.removeItem(GIST_CONFIG_KEY);
  } catch {
    // ignore
  }
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore
  }
  return 'dark';
}

export function persistTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore
  }
}

export function exportStateAsJSON(state: AppState): void {
  const dateStr = new Date().toISOString().slice(0, 10);
  const blob = new Blob([JSON.stringify(state, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `makercalc3d-backup-${dateStr}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function parseImportedJSON(file: File): Promise<AppState> {
  const text = await file.text();
  const parsed = JSON.parse(text);
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !parsed.settings ||
    !Array.isArray(parsed.filaments) ||
    !Array.isArray(parsed.projects)
  ) {
    throw new Error('Formato de backup JSON inválido ou incompatível.');
  }
  return normalizeState(parsed);
}
