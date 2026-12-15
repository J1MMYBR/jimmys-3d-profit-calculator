import type { AppState } from '../types';
import { getDefaultState, normalizeState } from './defaults';

export const STORAGE_KEY = 'makercalc3d_state_v1';
export const THEME_STORAGE_KEY = 'makercalc3d_theme';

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

export function persistState(state: AppState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (err) {
    console.error('Erro ao salvar no navegador:', err);
    return false;
  }
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore
  }
  return 'light';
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
