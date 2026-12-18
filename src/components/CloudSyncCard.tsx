import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  GitMerge,
  HelpCircle,
  Loader2,
  RefreshCw,
  Search,
  Unlink,
} from 'lucide-react';
import type { GistSyncConfig, SyncStatus } from '../types';

export interface StorageStatsInfo {
  backend: 'indexeddb' | 'localstorage';
  totalKB: number;
  thumbnailsKB: number;
  thumbnailsCount: number;
}

export interface GistConflictInfo {
  remoteUpdatedAt: string;
  gistUrl: string;
}

interface CloudSyncCardProps {
  config: GistSyncConfig;
  syncStatus: SyncStatus;
  syncError: string | null;
  conflict: GistConflictInfo | null;
  storageStats: StorageStatsInfo;
  onUpdateConfig: (patch: Partial<GistSyncConfig>) => void;
  onPush: (force?: boolean) => void;
  onPull: () => void;
  onFindExisting: () => void;
  onDisconnect: () => void;
  onResolveUseRemote: () => void;
  onResolveMerge: () => void;
}

function formatDateTimeBR(iso?: string): string {
  if (!iso) return 'Nunca';
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const CloudSyncCard: React.FC<CloudSyncCardProps> = ({
  config,
  syncStatus,
  syncError,
  conflict,
  storageStats,
  onUpdateConfig,
  onPush,
  onPull,
  onFindExisting,
  onDisconnect,
  onResolveUseRemote,
  onResolveMerge,
}) => {
  const [showToken, setShowToken] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const isBusy = syncStatus === 'syncing';
  const hasToken = config.token.trim().length > 0;
  const hasGistId = config.gistId.trim().length > 0;

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition';

  return (
    <div
      id="cloud-sync-section"
      className="lg:col-span-12 bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5"
    >
      {/* Cabeçalho + Badge de IndexedDB */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Cloud className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Armazenamento Local (IndexedDB) &amp; Sincronização Privada (GitHub Gist)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sincronize projetos, financeiro e miniaturas entre PC e celular 100% grátis, sem
              backend.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
            <Database className="w-3.5 h-3.5" />
            {storageStats.backend === 'indexeddb' ? 'IndexedDB Ativo' : 'localStorage'}
          </span>
          <span className="px-2.5 py-1 rounded-full font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            Banco local: {storageStats.totalKB} KB ({storageStats.thumbnailsCount} foto(s) •{' '}
            {storageStats.thumbnailsKB} KB)
          </span>
        </div>
      </div>

      {/* Alerta de Conflito entre dispositivos */}
      {conflict && (
        <div className="rounded-xl border border-amber-500/50 bg-amber-500/10 p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <p className="font-extrabold text-amber-700 dark:text-amber-300 text-sm">
                Os dados da nuvem diferem dos deste aparelho
              </p>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                O Gist privado (atualizado em{' '}
                <strong>{formatDateTimeBR(conflict.remoteUpdatedAt)}</strong>) ainda não foi
                sincronizado com este navegador. Escolha como combinar os dados:
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={onResolveMerge}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              <GitMerge className="w-4 h-4" />
              Mesclar os dois (recomendado)
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={onResolveUseRemote}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              <CloudDownload className="w-4 h-4" />
              Usar só a versão da nuvem
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onPush(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              <CloudUpload className="w-4 h-4" />
              Sobrescrever nuvem com dados deste aparelho
            </button>
          </div>
        </div>
      )}

      {/* Erro de sincronização */}
      {syncError && !conflict && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-600 dark:text-rose-400">
          {syncError}
        </div>
      )}

      {/* Guia rápido de criação do token */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
            <span>
              {showGuide
                ? 'Ocultar passo a passo de configuração'
                : 'Como configurar em 30 segundos (Token seguro apenas escopo "gist")'}
            </span>
          </button>

          <a
            href="https://github.com/settings/tokens/new?scopes=gist&description=Jimmys-3D-Profit-Calculator"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/25 transition"
          >
            <span>Gerar Token no GitHub</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {showGuide && (
          <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-1 list-decimal list-inside pt-1 leading-relaxed">
            <li>
              Clique em <strong>Gerar Token no GitHub</strong> acima (o escopo mínimo{' '}
              <code className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-[11px]">
                gist
              </code>{' '}
              já vem pré-marcado — não dá acesso a nenhum repositório seu).
            </li>
            <li>
              Role até o final, clique em <strong>Generate token</strong> e cole o código (
              <code className="font-mono text-[11px]">ghp_...</code>) no campo abaixo. Ele fica
              salvo <strong>somente neste navegador</strong>.
            </li>
            <li>
              No <strong>1º aparelho (PC)</strong>: deixe o <em>Gist ID</em> vazio e clique em{' '}
              <strong>Enviar p/ Nuvem</strong> — o app cria um Gist privado automaticamente.
            </li>
            <li>
              No <strong>2º aparelho (Celular)</strong>: cole o mesmo token, clique em{' '}
              <strong>Buscar Gist Existente</strong> e escolha <strong>Mesclar</strong> ou{' '}
              <strong>Usar só a versão da nuvem</strong>.
            </li>
          </ol>
        )}
      </div>

      {/* Formulário Token + Gist ID */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="gist-token" className="block text-xs font-semibold mb-1.5">
            GitHub Personal Access Token (escopo <code className="font-mono">gist</code>)
          </label>
          <div className="relative">
            <input
              id="gist-token"
              type={showToken ? 'text' : 'password'}
              value={config.token}
              onChange={(e) => onUpdateConfig({ token: e.target.value })}
              placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
              autoComplete="off"
              className={`${inputClass} pr-10 font-mono text-xs`}
            />
            <button
              type="button"
              onClick={() => setShowToken((v) => !v)}
              aria-label={showToken ? 'Ocultar token' : 'Mostrar token'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label htmlFor="gist-id" className="block text-xs font-semibold">
              Gist ID (opcional — criado automaticamente)
            </label>
            {config.gistUrl && (
              <a
                href={config.gistUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-500 hover:underline"
              >
                <span>Ver Gist / Revisões</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
          <input
            id="gist-id"
            type="text"
            value={config.gistId}
            onChange={(e) => onUpdateConfig({ gistId: e.target.value })}
            placeholder="Deixe vazio no 1º envio ou clique em Buscar Gist"
            className={`${inputClass} font-mono text-xs`}
          />
        </div>
      </div>

      {/* Auto-sync + Ações */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-1">
        <p className="inline-flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 max-w-xl">
          <RefreshCw className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
          <span>
            <strong className="text-slate-800 dark:text-slate-100">
              Sincronização automática:
            </strong>{' '}
            envia 2s após cada alteração, busca a nuvem ao abrir ou voltar para a página e
            mescla edições feitas em outros aparelhos (nada é sobrescrito por inteiro).
          </span>
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!hasToken || isBusy}
            onClick={() => onPush(false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50"
          >
            {isBusy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CloudUpload className="w-3.5 h-3.5" />
            )}
            <span>{hasGistId ? 'Enviar p/ Nuvem' : 'Criar Gist & Enviar'}</span>
          </button>

          <button
            type="button"
            disabled={!hasToken || !hasGistId || isBusy}
            onClick={onPull}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50"
          >
            <CloudDownload className="w-3.5 h-3.5" />
            <span>Baixar da Nuvem</span>
          </button>

          <button
            type="button"
            disabled={!hasToken || isBusy}
            onClick={onFindExisting}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold transition cursor-pointer disabled:opacity-50"
          >
            <Search className="w-3.5 h-3.5 text-cyan-500" />
            <span>Buscar Gist Existente</span>
          </button>

          {(hasToken || hasGistId) && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onDisconnect}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold transition cursor-pointer"
            >
              <Unlink className="w-3.5 h-3.5" />
              <span>Desconectar</span>
            </button>
          )}
        </div>
      </div>

      {/* Rodapé de status da última sincronização */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
        <span className="inline-flex items-center gap-1.5">
          {syncStatus === 'synced' ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          ) : syncStatus === 'conflict' ? (
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
          ) : (
            <Cloud className="w-3.5 h-3.5 text-slate-400" />
          )}
          <span>
            Última sincronização:{' '}
            <strong className="text-slate-700 dark:text-slate-200">
              {formatDateTimeBR(config.lastSyncedAt)}
            </strong>
          </span>
        </span>
        <span>
          O token nunca é salvo dentro do Gist nem nos arquivos de backup JSON exportados.
        </span>
      </div>
    </div>
  );
};
