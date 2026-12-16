import React, { useMemo, useRef, useState } from 'react';
import { ArrowUp, Check, FolderOpen, Loader2, Wrench, X } from 'lucide-react';
import type { FinancialEntry, ProjectExtra, SlicerParseResult } from '../types';
import { parseSlicerFile } from '../lib/slicerParser';
import { parseDescriptionAndBom } from '../lib/bomParser';
import { formatBRL } from '../lib/calculations';

export interface SlicerImportState {
  fileName: string;
  result: SlicerParseResult;
}

interface SlicerDropzoneProps {
  imported: SlicerImportState | null;
  inventoryEntries: FinancialEntry[];
  onImported: (fileName: string, result: SlicerParseResult) => void;
  onAddBomExtras: (extras: ProjectExtra[]) => void;
  onClear: () => void;
  onNotify: (message: string, type: 'success' | 'error' | 'info') => void;
}

export const SlicerDropzone: React.FC<SlicerDropzoneProps> = ({
  imported,
  inventoryEntries,
  onImported,
  onAddBomExtras,
  onClear,
  onNotify,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [addedBomDone, setAddedBomDone] = useState(false);

  const detectedBom = useMemo(() => {
    if (!imported?.result.description) return [];
    return parseDescriptionAndBom(imported.result.description, inventoryEntries).bomItems;
  }, [imported, inventoryEntries]);

  const handleFile = async (file: File) => {
    setIsLoading(true);
    setAddedBomDone(false);
    try {
      const result = await parseSlicerFile(file);
      if (result.totalSeconds <= 0 && result.totalGrams <= 0) {
        onNotify('Não foi possível extrair tempo ou peso deste arquivo.', 'error');
        return;
      }
      onImported(file.name, result);
      onNotify(
        result.isEstimate
          ? 'Malha 3D analisada! Estimativa automática preenchida.'
          : 'Dados do fatiador importados com sucesso!',
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Erro ao processar o arquivo. Verifique se não está corrompido.';
      onNotify(msg, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const handleQuickAddBom = () => {
    if (detectedBom.length === 0) return;
    const extras: ProjectExtra[] = detectedBom.map((item) => ({
      name: item.name,
      value: Number((item.unitPrice * item.quantity).toFixed(2)),
    }));
    onAddBomExtras(extras);
    setAddedBomDone(true);
  };

  const totalMinutes = imported ? Math.round(imported.result.totalSeconds / 60) : 0;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400">
          <FolderOpen className="w-4 h-4" />
        </div>
        <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-blue-700 dark:text-blue-400">
          Importar do Fatiador
        </h3>
        <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800">
          Opcional
        </span>
      </div>

      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(false);
        }}
        onDrop={onDrop}
        className={`cursor-pointer rounded-2xl border-2 border-dashed transition-all p-6 sm:p-7 text-center flex flex-col items-center justify-center gap-3 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
          isDragging
            ? 'border-blue-600 bg-blue-500/10 scale-[1.005]'
            : 'border-blue-200 dark:border-blue-800/70 bg-blue-50/40 dark:bg-slate-800/40 hover:bg-blue-50/80 dark:hover:bg-slate-800/70'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".gcode,.3mf,.gcode.3mf,.stl"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
            e.target.value = '';
          }}
        />

        <div className="w-11 h-11 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-600/25 flex items-center justify-center transition">
          {isLoading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <ArrowUp className="w-5 h-5" strokeWidth={2.5} />
          )}
        </div>

        <div className="space-y-1 max-w-lg">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            <span className="text-blue-600 dark:text-blue-400 font-bold">
              Toque para escolher
            </span>{' '}
            ou arraste um .gcode, .gcode.3mf, .3mf ou .stl
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Bambu Studio, OrcaSlicer, PrusaSlicer e Cura. Preenche peso, tempo, miniatura,
            especificações e filamentos. Tudo é lido localmente no seu navegador.
          </p>
        </div>
      </div>

      {imported && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/50 dark:bg-blue-950/30 p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              {imported.result.thumbnailDataUrl && (
                <img
                  src={imported.result.thumbnailDataUrl}
                  alt="Prévia da mesa 3MF"
                  className="w-16 h-16 rounded-lg object-cover border border-slate-200 dark:border-slate-700 bg-slate-900 shrink-0"
                />
              )}
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 break-all">
                    {imported.result.modelTitle || imported.fileName}
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                      imported.result.isEstimate
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {imported.result.isEstimate
                      ? 'Estimativa automática (malha 3D)'
                      : 'Dados exatos do fatiador'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  {imported.result.slicer}
                  {imported.result.designer ? ` • Autor: ${imported.result.designer}` : ''}
                  {imported.result.printer ? ` • Impressora: ${imported.result.printer}` : ''}
                  {` • Peso: ${imported.result.totalGrams}g • Tempo: ${hours}h ${minutes}m`}
                  {imported.result.volumeCm3 ? ` • Volume: ${imported.result.volumeCm3} cm³` : ''}
                </p>
                {(imported.result.nozzleDiameter ||
                  imported.result.layerHeight ||
                  imported.result.wallLoops ||
                  imported.result.infillDensity ||
                  imported.result.plateCount) && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {imported.result.nozzleDiameter && (
                      <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                        Bico {imported.result.nozzleDiameter}
                      </span>
                    )}
                    {imported.result.layerHeight && (
                      <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                        Camada {imported.result.layerHeight}
                      </span>
                    )}
                    {imported.result.wallLoops && (
                      <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                        {imported.result.wallLoops} paredes
                      </span>
                    )}
                    {imported.result.infillDensity && (
                      <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                        Infill {imported.result.infillDensity}
                      </span>
                    )}
                    {imported.result.plateCount && (
                      <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                        {imported.result.plateCount} mesa(s)
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClear}
              title="Remover arquivo importado"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 transition shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Limpar
            </button>
          </div>

          {imported.result.filaments.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {imported.result.filaments.map((f, idx) => (
                <span
                  key={`${f.type}-${idx}`}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold"
                >
                  {f.color && (
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-slate-300 dark:border-slate-600"
                      style={{ backgroundColor: f.color }}
                    />
                  )}
                  <span>
                    #{idx + 1} {f.type}: {f.grams}g
                  </span>
                </span>
              ))}
            </div>
          )}

          {/* Peças/BOM detectadas automaticamente dentro da descrição embutida do .3mf */}
          {detectedBom.length > 0 && !addedBomDone && (
            <div className="pt-2.5 border-t border-blue-200/70 dark:border-blue-900/60 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 min-w-0">
                <Wrench className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                <span className="truncate">
                  <strong>{detectedBom.length} peça(s)</strong> detectada(s) no .3mf:{' '}
                  {detectedBom.map((b) => b.name).join(', ')}
                </span>
              </div>
              <button
                type="button"
                onClick={handleQuickAddBom}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-[11px] font-bold transition cursor-pointer shrink-0"
              >
                <Check className="w-3 h-3" />
                <span>
                  Adicionar em Hardware ({formatBRL(detectedBom.reduce((acc, b) => acc + b.unitPrice * b.quantity, 0))})
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
