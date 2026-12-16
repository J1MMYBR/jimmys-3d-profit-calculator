import type { AppState, GistSyncConfig } from '../types';
import { normalizeState } from './defaults';

export const GIST_STATE_FILENAME = 'jimmys3d-state.json';
export const GIST_THUMBS_FILENAME = 'jimmys3d-thumbnails.json';
const GITHUB_API = 'https://api.github.com';

interface GitHubGistFile {
  filename?: string;
  content?: string;
  truncated?: boolean;
  raw_url?: string;
}

interface GitHubGistResponse {
  id: string;
  html_url: string;
  updated_at: string;
  description?: string;
  files: Record<string, GitHubGistFile>;
}

export interface GistSerializedFiles {
  [GIST_STATE_FILENAME]: { content: string };
  [GIST_THUMBS_FILENAME]: { content: string };
}

/**
 * Separa o estado principal das miniaturas em 2 arquivos no Gist:
 * - jimmys3d-state.json: leve, legível e versionável
 * - jimmys3d-thumbnails.json: mapa { [projectId]: dataUrl }
 */
export function serializeStateForGist(
  state: AppState,
  updatedAt: string = new Date().toISOString()
): GistSerializedFiles {
  const thumbnails: Record<string, string> = {};
  const projectsWithoutThumbs = state.projects.map((p) => {
    if (p.thumbnailDataUrl) {
      thumbnails[p.id] = p.thumbnailDataUrl;
    }
    const { thumbnailDataUrl: _ignored, ...rest } = p;
    return rest;
  });

  const cleanState = {
    schemaVersion: 2,
    updatedAt,
    settings: state.settings,
    filaments: state.filaments,
    projects: projectsWithoutThumbs,
    financialEntries: state.financialEntries,
  };

  return {
    [GIST_STATE_FILENAME]: { content: JSON.stringify(cleanState, null, 2) },
    [GIST_THUMBS_FILENAME]: { content: JSON.stringify(thumbnails) },
  };
}

/**
 * Recombina jimmys3d-state.json + jimmys3d-thumbnails.json em um AppState normalizado.
 */
export function deserializeStateFromGist(
  stateJsonText: string,
  thumbsJsonText?: string
): { state: AppState; updatedAt: string } {
  const parsed = JSON.parse(stateJsonText) as Partial<AppState> & { updatedAt?: string };
  let thumbsMap: Record<string, string> = {};
  if (thumbsJsonText) {
    try {
      const parsedThumbs = JSON.parse(thumbsJsonText);
      if (parsedThumbs && typeof parsedThumbs === 'object') {
        thumbsMap = parsedThumbs as Record<string, string>;
      }
    } catch {
      // ignora se o arquivo de miniaturas estiver vazio/corrompido
    }
  }

  const normalized = normalizeState(parsed);
  const mergedProjects = normalized.projects.map((p) => ({
    ...p,
    thumbnailDataUrl: p.thumbnailDataUrl || thumbsMap[p.id] || undefined,
  }));

  const updatedAt =
    (typeof parsed.updatedAt === 'string' && parsed.updatedAt) ||
    new Date().toISOString();

  return {
    state: {
      ...normalized,
      projects: mergedProjects,
      updatedAt,
    },
    updatedAt,
  };
}

function buildAuthHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };
}

function mapGitHubError(status: number, fallback: string): Error {
  if (status === 401) {
    return new Error('Token do GitHub inválido ou expirado (401).');
  }
  if (status === 403) {
    return new Error(
      'Permissão negada (403). Verifique se o token possui o escopo "gist".'
    );
  }
  if (status === 404) {
    return new Error(
      'Gist não encontrado (404). Verifique o ID ou deixe em branco para criar um novo.'
    );
  }
  return new Error(`${fallback} (HTTP ${status}).`);
}

async function readGistFileContent(
  file: GitHubGistFile | undefined,
  fetchFn: typeof fetch
): Promise<string> {
  if (!file) return '';
  if (!file.truncated && typeof file.content === 'string') {
    return file.content;
  }
  if (file.raw_url) {
    const rawRes = await fetchFn(file.raw_url, { cache: 'no-store' });
    if (!rawRes.ok) {
      throw new Error(`Erro ao baixar conteúdo completo do Gist (HTTP ${rawRes.status}).`);
    }
    return await rawRes.text();
  }
  return file.content || '';
}

/**
 * Procura automaticamente um Gist privado existente que contenha `jimmys3d-state.json`.
 * Ideal ao conectar um 2º dispositivo (ex.: celular) usando apenas o token.
 */
export async function findExistingCalculatorGist(
  token: string,
  fetchFn: typeof fetch = fetch
): Promise<{ gistId: string; gistUrl: string; updatedAt: string } | null> {
  const cleanToken = token.trim();
  if (!cleanToken) throw new Error('Informe seu Personal Access Token do GitHub.');

  const res = await fetchFn(`${GITHUB_API}/gists?per_page=50`, {
    method: 'GET',
    headers: buildAuthHeaders(cleanToken),
    cache: 'no-store',
  });

  if (!res.ok) {
    throw mapGitHubError(res.status, 'Erro ao listar Gists no GitHub');
  }

  const list = (await res.json()) as GitHubGistResponse[];
  const found = list.find(
    (g) => g.files && Object.prototype.hasOwnProperty.call(g.files, GIST_STATE_FILENAME)
  );
  if (!found) return null;

  return {
    gistId: found.id,
    gistUrl: found.html_url,
    updatedAt: found.updated_at,
  };
}

/**
 * Baixa o estado completo (projetos, financeiro, configurações e miniaturas) do Gist privado.
 */
export async function pullStateFromGist(
  config: Pick<GistSyncConfig, 'token' | 'gistId'>,
  fetchFn: typeof fetch = fetch
): Promise<{
  state: AppState;
  updatedAt: string;
  gistUrl: string;
}> {
  const token = config.token.trim();
  const gistId = config.gistId.trim();
  if (!token) throw new Error('Informe seu token do GitHub.');
  if (!gistId) throw new Error('Informe o ID do Gist ou clique em "Buscar Gist Existente".');

  const res = await fetchFn(`${GITHUB_API}/gists/${encodeURIComponent(gistId)}`, {
    method: 'GET',
    headers: buildAuthHeaders(token),
    cache: 'no-store',
  });

  if (!res.ok) {
    throw mapGitHubError(res.status, 'Erro ao baixar dados do Gist');
  }

  const gist = (await res.json()) as GitHubGistResponse;
  const stateFile = gist.files?.[GIST_STATE_FILENAME];
  if (!stateFile) {
    throw new Error(
      `O Gist informado não contém o arquivo "${GIST_STATE_FILENAME}".`
    );
  }

  const stateText = await readGistFileContent(stateFile, fetchFn);
  const thumbsText = await readGistFileContent(
    gist.files?.[GIST_THUMBS_FILENAME],
    fetchFn
  );

  const { state, updatedAt } = deserializeStateFromGist(stateText, thumbsText);
  return {
    state,
    updatedAt: updatedAt || gist.updated_at,
    gistUrl: gist.html_url,
  };
}

export type PushGistResult =
  | {
      status: 'synced';
      gistId: string;
      gistUrl: string;
      updatedAt: string;
      created: boolean;
    }
  | {
      status: 'conflict';
      remoteUpdatedAt: string;
      remoteState: AppState;
      gistUrl: string;
    };

/**
 * Envia o estado local para um Gist Privado (cria automaticamente se `gistId` estiver vazio).
 * Antes de atualizar um Gist existente, verifica se a versão remota é mais nova que a última
 * sincronização deste dispositivo para evitar sobrescrever alterações feitas em outro aparelho.
 */
export async function pushStateToGist(
  config: GistSyncConfig,
  state: AppState,
  options: { force?: boolean; fetchFn?: typeof fetch } = {}
): Promise<PushGistResult> {
  const fetchFn = options.fetchFn || fetch;
  const token = config.token.trim();
  const gistId = config.gistId.trim();
  if (!token) throw new Error('Informe seu token do GitHub.');

  // Se já existe gistId e não é envio forçado, verifica conflito remoto primeiro
  if (gistId && !options.force) {
    const remote = await pullStateFromGist({ token, gistId }, fetchFn);
    if (
      remote.updatedAt &&
      (!config.lastRemoteUpdatedAt || remote.updatedAt > config.lastRemoteUpdatedAt)
    ) {
      return {
        status: 'conflict',
        remoteUpdatedAt: remote.updatedAt,
        remoteState: remote.state,
        gistUrl: remote.gistUrl,
      };
    }
  }

  const nowIso = new Date().toISOString();
  const files = serializeStateForGist(state, nowIso);

  if (!gistId) {
    // Criar novo Secret Gist (privado)
    const createRes = await fetchFn(`${GITHUB_API}/gists`, {
      method: 'POST',
      headers: buildAuthHeaders(token),
      body: JSON.stringify({
        description: "Jimmy's 3D Profit Calculator — Backup Privado",
        public: false,
        files,
      }),
    });

    if (!createRes.ok) {
      throw mapGitHubError(createRes.status, 'Erro ao criar Gist privado no GitHub');
    }

    const created = (await createRes.json()) as GitHubGistResponse;
    return {
      status: 'synced',
      gistId: created.id,
      gistUrl: created.html_url,
      updatedAt: nowIso,
      created: true,
    };
  }

  // Atualizar Gist existente
  const patchRes = await fetchFn(`${GITHUB_API}/gists/${encodeURIComponent(gistId)}`, {
    method: 'PATCH',
    headers: buildAuthHeaders(token),
    body: JSON.stringify({
      description: "Jimmy's 3D Profit Calculator — Backup Privado",
      files,
    }),
  });

  if (!patchRes.ok) {
    throw mapGitHubError(patchRes.status, 'Erro ao atualizar Gist privado');
  }

  const updated = (await patchRes.json()) as GitHubGistResponse;
  return {
    status: 'synced',
    gistId: updated.id,
    gistUrl: updated.html_url,
    updatedAt: nowIso,
    created: false,
  };
}
