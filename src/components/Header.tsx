import React, { useRef } from 'react';
import {
  AlertTriangle,
  Box,
  Cloud,
  CloudOff,
  Download,
  Loader2,
  Moon,
  RotateCcw,
  Sun,
  Upload,
} from 'lucide-react';
import type { SyncStatus } from '../types';

interface HeaderProps {
  printerName: string;
  theme: 'light' | 'dark';
  syncStatus: SyncStatus;
  onSyncButtonClick: () => void;
  onToggleTheme: () => void;
  onExportJSON: () => void;
  onImportJSON: (file: File) => void;
  onRequestReset: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  printerName,
  theme,
  syncStatus,
  onSyncButtonClick,
  onToggleTheme,
  onExportJSON,
  onImportJSON,
  onRequestReset,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportJSON(file);
    }
    e.target.value = '';
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 flex-wrap">
        {/* Marca */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 via-indigo-500 to-cyan-500 flex items-center justify-center text-white shadow-md shadow-indigo-500/25 shrink-0">
            <Box className="w-5 h-5" strokeWidth={2.2} />
          </div>
          <div>
            <h1 className="text-lg font-extrabold tracking-tight leading-tight text-slate-900 dark:text-white">
              Calculadora 3D{' '}
              <span className="text-indigo-600 dark:text-indigo-400">Pro</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              {printerName || 'Impressora 3D'}
            </p>
          </div>
        </div>

        {/* Ações */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSyncButtonClick}
            title={
              syncStatus === 'disconnected'
                ? 'Configurar sincronização via GitHub Gist Privado'
                : syncStatus === 'conflict'
                  ? 'Conflito de sincronização — clique para resolver'
                  : 'Sincronizar agora com GitHub Gist Privado'
            }
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl border transition cursor-pointer ${
              syncStatus === 'synced'
                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                : syncStatus === 'conflict'
                  ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border-amber-500/40'
                  : syncStatus === 'error'
                    ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 border-rose-500/30'
                    : syncStatus === 'syncing'
                      ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            {syncStatus === 'syncing' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : syncStatus === 'conflict' ? (
              <AlertTriangle className="w-3.5 h-3.5" />
            ) : syncStatus === 'disconnected' ? (
              <CloudOff className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <Cloud className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">
              {syncStatus === 'syncing'
                ? 'Sincronizando...'
                : syncStatus === 'synced'
                  ? 'Gist Sync'
                  : syncStatus === 'conflict'
                    ? 'Conflito Gist'
                    : syncStatus === 'error'
                      ? 'Erro Sync'
                      : syncStatus === 'idle'
                        ? 'Enviar Gist'
                        : 'Nuvem (Gist)'}
            </span>
          </button>

          <button
            type="button"
            onClick={onExportJSON}
            title="Baixar backup em JSON"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-indigo-500" />
            <span>Exportar JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Importar backup JSON"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-emerald-500" />
            <span>Importar JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleFileChange}
            aria-label="Importar backup JSON"
          />

          <button
            type="button"
            onClick={onRequestReset}
            title="Restaurar dados de exemplo"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-rose-100 dark:bg-slate-800 dark:hover:bg-rose-950/60 text-slate-600 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400 border border-slate-200 dark:border-slate-700 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Resetar</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
            aria-label={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-amber-400 border border-slate-200 dark:border-slate-700 transition cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
