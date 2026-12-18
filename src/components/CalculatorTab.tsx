import React, { useRef } from 'react';
import {
  Check,
  Copy,
  ImagePlus,
  PackagePlus,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CatalogFilament,
  FinancialEntry,
  PrinterSettings,
  ProjectExtra,
  ProjectFilament,
  ProjectStatus,
  SlicerParseResult,
} from '../types';
import {
  MARGIN_PRESETS,
  PROJECT_CATEGORIES,
  PROJECT_STATUSES,
} from '../lib/defaults';
import {
  buildWhatsAppQuote,
  calculateProjectMetrics,
  formatBRL,
  formatDuration,
  getFinancialEntryUnitCost,
  getMarkupFromPrice,
  type ProjectInput,
} from '../lib/calculations';
import { compressThumbnailDataUrl } from '../lib/imageUtils';
import { SlicerDropzone, type SlicerImportState } from './SlicerDropzone';

export interface CalculatorFormState {
  name: string;
  category: string;
  qty: number;
  status: ProjectStatus;
  notes: string;
  thumbnailDataUrl?: string;
  filaments: ProjectFilament[];
  purgeGrams: number;
  printHours: number;
  printMinutes: number;
  failureRate: number;
  laborMinutes: number;
  extras: ProjectExtra[];
  marginPercent: number;
  marketplaceFeePercent: number;
  marketplaceFixedFee: number;
  taxPercent: number;
  finalPriceOverride: string;
}

interface CalculatorTabProps {
  form: CalculatorFormState;
  editingProjectName: string | null;
  catalogFilaments: CatalogFilament[];
  inventoryEntries: FinancialEntry[];
  settings: PrinterSettings;
  slicerImport: SlicerImportState | null;
  onChangeForm: (updater: (prev: CalculatorFormState) => CalculatorFormState) => void;
  onSlicerImported: (fileName: string, result: SlicerParseResult) => void;
  onClearSlicer: () => void;
  onSaveProject: () => void;
  onResetForm: () => void;
  onNotify: (message: string, type: 'success' | 'error' | 'info') => void;
}

export const CalculatorTab: React.FC<CalculatorTabProps> = ({
  form,
  editingProjectName,
  catalogFilaments,
  inventoryEntries,
  settings,
  slicerImport,
  onChangeForm,
  onSlicerImported,
  onClearSlicer,
  onSaveProject,
  onResetForm,
  onNotify,
}) => {
  const thumbInputRef = useRef<HTMLInputElement>(null);

  const projectInput: ProjectInput = {
    name: form.name.trim(),
    category: form.category,
    qty: Math.max(1, Number(form.qty) || 1),
    status: form.status,
    notes: form.notes.trim(),
    thumbnailDataUrl: form.thumbnailDataUrl,
    filaments: form.filaments,
    purgeGrams: Math.max(0, Number(form.purgeGrams) || 0),
    printHours: Math.max(0, Number(form.printHours) || 0),
    printMinutes: Math.max(0, Number(form.printMinutes) || 0),
    failureRate: Math.max(0, Number(form.failureRate) || 0),
    laborMinutes: Math.max(0, Number(form.laborMinutes) || 0),
    extras: form.extras.filter((e) => e.name.trim() !== '' || e.value > 0),
    marginPercent: Math.max(0, Number(form.marginPercent) || 0),
    marketplaceFeePercent: Math.max(0, Math.min(90, Number(form.marketplaceFeePercent) || 0)),
    marketplaceFixedFee: Math.max(0, Number(form.marketplaceFixedFee) || 0),
    taxPercent: Math.max(0, Math.min(50, Number(form.taxPercent) || 0)),
    finalPriceOverride:
      form.finalPriceOverride !== '' && Number(form.finalPriceOverride) > 0
        ? Number(form.finalPriceOverride)
        : null,
    slicerMeta: slicerImport
      ? {
          fileName: slicerImport.fileName,
          slicer: slicerImport.result.slicer,
          printer: slicerImport.result.printer,
          isEstimate: slicerImport.result.isEstimate,
          volumeCm3: slicerImport.result.volumeCm3,
          layerHeight: slicerImport.result.layerHeight,
          nozzleDiameter: slicerImport.result.nozzleDiameter,
          wallLoops: slicerImport.result.wallLoops,
          infillDensity: slicerImport.result.infillDensity,
          plateCount: slicerImport.result.plateCount,
          modelTitle: slicerImport.result.modelTitle,
          designer: slicerImport.result.designer,
          description: slicerImport.result.description,
        }
      : null,
  };

  const metrics = calculateProjectMetrics(projectInput, settings);

  const handleAddFilament = () => {
    const defaultFil = catalogFilaments[0] || {
      id: 'custom',
      name: 'PLA',
      pricePerKg: 110,
      color: '#6366f1',
    };
    onChangeForm((prev) => ({
      ...prev,
      filaments: [
        ...prev.filaments,
        {
          filamentId: defaultFil.id,
          name: defaultFil.name,
          pricePerKg: defaultFil.pricePerKg,
          grams: 50,
          color: defaultFil.color,
        },
      ],
    }));
  };

  const handleRemoveFilament = (idx: number) => {
    if (form.filaments.length <= 1) {
      onNotify('Mantenha pelo menos um filamento no cálculo.', 'info');
      return;
    }
    onChangeForm((prev) => ({
      ...prev,
      filaments: prev.filaments.filter((_, i) => i !== idx),
    }));
  };

  const handleFilamentSelect = (idx: number, filamentId: string) => {
    const found = catalogFilaments.find((f) => f.id === filamentId);
    onChangeForm((prev) => ({
      ...prev,
      filaments: prev.filaments.map((row, i) => {
        if (i !== idx) return row;
        if (!found) {
          return { ...row, filamentId: 'custom', name: 'Personalizado' };
        }
        return {
          ...row,
          filamentId: found.id,
          name: found.name,
          pricePerKg: found.pricePerKg,
          color: found.color,
        };
      }),
    }));
  };

  const handleAddExtra = () => {
    onChangeForm((prev) => ({
      ...prev,
      extras: [...prev.extras, { name: '', value: 0 }],
    }));
  };

  const handleAddFromInventory = (entry: FinancialEntry) => {
    const unitCost = Number(getFinancialEntryUnitCost(entry).toFixed(2));
    onChangeForm((prev) => ({
      ...prev,
      extras: [...prev.extras, { name: entry.description, value: unitCost }],
    }));
    onNotify(
      `"${entry.description}" (${formatBRL(unitCost)}/un) adicionado ao projeto!`,
      'success'
    );
  };

  const handleMarginChange = (val: number) => {
    onChangeForm((prev) => ({
      ...prev,
      marginPercent: Math.max(0, val),
      finalPriceOverride: '',
    }));
  };

  const handleFinalPriceChange = (raw: string) => {
    const num = Number(raw);
    if (raw !== '' && num > 0 && metrics.totalCost > 0) {
      const computedMargin = getMarkupFromPrice(num, metrics);
      onChangeForm((prev) => ({
        ...prev,
        finalPriceOverride: raw,
        marginPercent: Number(Math.max(0, computedMargin).toFixed(1)),
      }));
    } else {
      onChangeForm((prev) => ({
        ...prev,
        finalPriceOverride: raw,
      }));
    }
  };

  const handleAddBomExtras = (extras: ProjectExtra[]) => {
    onChangeForm((prev) => ({
      ...prev,
      extras: [...prev.extras, ...extras],
    }));
    onNotify(`${extras.length} item(ns) adicionado(s) em Hardware & Extras!`, 'success');
  };

  const handleThumbUpload = async (file: File) => {
    const compressed = await compressThumbnailDataUrl(file, 220, 0.72);
    if (!compressed) {
      onNotify('Não foi possível processar esta imagem.', 'error');
      return;
    }
    onChangeForm((prev) => ({ ...prev, thumbnailDataUrl: compressed }));
    onNotify('Miniatura do projeto atualizada!', 'success');
  };

  const handleCopyQuote = async () => {
    const quote = buildWhatsAppQuote(projectInput, metrics, settings.printerName);
    try {
      await navigator.clipboard.writeText(quote);
      onNotify('Orçamento copiado para enviar no WhatsApp!', 'success');
    } catch {
      onNotify('Não foi possível acessar a área de transferência.', 'error');
    }
  };

  const breakdownParts = [
    { val: metrics.filamentCost, color: 'bg-indigo-500', label: 'Filamento' },
    { val: metrics.energyCost, color: 'bg-amber-500', label: 'Energia' },
    { val: metrics.wearCost, color: 'bg-purple-500', label: 'Desgaste' },
    { val: metrics.failureCost, color: 'bg-rose-500', label: 'Falhas' },
    { val: metrics.laborCost, color: 'bg-emerald-500', label: 'Mão de Obra' },
    { val: metrics.extrasCost, color: 'bg-cyan-500', label: 'Hardware/Extras' },
  ];

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition';

  return (
    <section
      id="panel-calculator"
      role="tabpanel"
      aria-labelledby="tab-btn-calculator"
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
    >
      {/* Coluna Esquerda: Formulário */}
      <div className="lg:col-span-7 space-y-5">
        {/* Banner de Modo Edição */}
        {editingProjectName && (
          <div className="bg-indigo-500/10 border border-indigo-500/30 rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div className="text-sm font-semibold text-indigo-700 dark:text-indigo-300">
              Editando projeto: <span className="underline">{editingProjectName}</span>
            </div>
            <button
              type="button"
              onClick={onResetForm}
              className="text-xs font-bold px-3 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition cursor-pointer"
            >
              Cancelar Edição
            </button>
          </div>
        )}

        {/* Importador de Fatiador (Apenas Leitor de Arquivo Local) */}
        <SlicerDropzone
          imported={slicerImport}
          inventoryEntries={inventoryEntries}
          onImported={onSlicerImported}
          onAddBomExtras={handleAddBomExtras}
          onClear={onClearSlicer}
          onNotify={onNotify}
        />

        {/* 1. Identificação do Projeto */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              1. Identificação do Projeto
            </h3>
            <div className="flex items-center gap-2">
              {form.thumbnailDataUrl ? (
                <div className="flex items-center gap-1.5">
                  <img
                    src={form.thumbnailDataUrl}
                    alt="Miniatura do projeto"
                    className="w-8 h-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => thumbInputRef.current?.click()}
                    className="text-[11px] font-bold text-indigo-500 hover:underline cursor-pointer"
                  >
                    Trocar
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeForm((prev) => ({ ...prev, thumbnailDataUrl: undefined }))
                    }
                    aria-label="Remover miniatura"
                    className="p-1 rounded-md text-slate-400 hover:text-rose-500 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => thumbInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Foto / Miniatura</span>
                </button>
              )}
              <input
                ref={thumbInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleThumbUpload(file);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="calc-name" className="block text-xs font-semibold mb-1.5">
                Nome do Projeto *
              </label>
              <input
                id="calc-name"
                type="text"
                value={form.name}
                onChange={(e) =>
                  onChangeForm((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="Ex: Case ESP32 com Insertos M3"
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="calc-category" className="block text-xs font-semibold mb-1.5">
                Categoria
              </label>
              <select
                id="calc-category"
                value={form.category}
                onChange={(e) =>
                  onChangeForm((prev) => ({ ...prev, category: e.target.value }))
                }
                className={inputClass}
              >
                {PROJECT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="calc-qty" className="block text-xs font-semibold mb-1.5">
                  Qtd. no Lote
                </label>
                <input
                  id="calc-qty"
                  type="number"
                  min={1}
                  step={1}
                  value={form.qty}
                  onChange={(e) =>
                    onChangeForm((prev) => ({
                      ...prev,
                      qty: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                  className={`${inputClass} tabular-nums`}
                />
              </div>

              <div>
                <label htmlFor="calc-status" className="block text-xs font-semibold mb-1.5">
                  Status Inicial
                </label>
                <select
                  id="calc-status"
                  value={form.status}
                  onChange={(e) =>
                    onChangeForm((prev) => ({
                      ...prev,
                      status: e.target.value as ProjectStatus,
                    }))
                  }
                  className={inputClass}
                >
                  {PROJECT_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Filamentos & Purga */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              2. Filamentos & Purga
            </h3>
            <button
              type="button"
              onClick={handleAddFilament}
              className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/25 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar Filamento
            </button>
          </div>

          <div className="space-y-2.5">
            {form.filaments.map((row, idx) => (
              <div
                key={idx}
                className="flex flex-wrap sm:flex-nowrap items-center gap-2"
              >
                <div className="flex items-center gap-2 flex-1 min-w-[160px]">
                  <span
                    className="w-3 h-3 rounded-full shrink-0 border border-slate-300 dark:border-slate-600"
                    style={{ backgroundColor: row.color || '#6366f1' }}
                    aria-hidden="true"
                  />
                  <select
                    aria-label={`Filamento #${idx + 1}`}
                    value={row.filamentId}
                    onChange={(e) => handleFilamentSelect(idx, e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {catalogFilaments.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({formatBRL(f.pricePerKg)}/kg)
                      </option>
                    ))}
                    <option value="custom">Personalizado</option>
                  </select>
                </div>

                <div className="relative w-28">
                  <input
                    type="number"
                    min={0}
                    step={1}
                    aria-label={`Preço por kg do filamento #${idx + 1}`}
                    value={row.pricePerKg}
                    onChange={(e) =>
                      onChangeForm((prev) => ({
                        ...prev,
                        filaments: prev.filaments.map((item, i) =>
                          i === idx
                            ? { ...item, pricePerKg: Math.max(0, Number(e.target.value) || 0) }
                            : item
                        ),
                      }))
                    }
                    className="w-full pl-2.5 pr-8 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    title="Preço por kg (R$)"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">
                    /kg
                  </span>
                </div>

                <div className="relative w-24">
                  <input
                    type="number"
                    min={0}
                    step={1}
                    aria-label={`Peso em gramas do filamento #${idx + 1}`}
                    value={row.grams}
                    onChange={(e) =>
                      onChangeForm((prev) => ({
                        ...prev,
                        filaments: prev.filaments.map((item, i) =>
                          i === idx
                            ? { ...item, grams: Math.max(0, Number(e.target.value) || 0) }
                            : item
                        ),
                      }))
                    }
                    className="w-full pl-2.5 pr-6 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    title="Peso em gramas"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                    g
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleRemoveFilament(idx)}
                  title="Remover filamento"
                  aria-label={`Remover filamento #${idx + 1}`}
                  className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label htmlFor="calc-purge" className="block text-xs font-semibold mb-1">
                Purga / Desperdício Extra (g)
              </label>
              <input
                id="calc-purge"
                type="number"
                min={0}
                step={1}
                value={form.purgeGrams}
                onChange={(e) =>
                  onChangeForm((prev) => ({
                    ...prev,
                    purgeGrams: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Considera torre de purga, troca de cores (AMS) e suportes descartados, calculados
              pelo preço do 1º filamento.
            </p>
          </div>
        </div>

        {/* 3. Tempo, Falhas e Mão de Obra */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            3. Tempo, Falhas e Mão de Obra
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="calc-hours" className="block text-xs font-semibold mb-1.5">
                Horas Impressão
              </label>
              <input
                id="calc-hours"
                type="number"
                min={0}
                step={1}
                value={form.printHours}
                onChange={(e) =>
                  onChangeForm((prev) => ({
                    ...prev,
                    printHours: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="calc-minutes" className="block text-xs font-semibold mb-1.5">
                Minutos Impr.
              </label>
              <input
                id="calc-minutes"
                type="number"
                min={0}
                max={59}
                step={1}
                value={form.printMinutes}
                onChange={(e) =>
                  onChangeForm((prev) => ({
                    ...prev,
                    printMinutes: Math.max(0, Math.min(59, Number(e.target.value) || 0)),
                  }))
                }
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="calc-failure" className="block text-xs font-semibold mb-1.5">
                Taxa Falha (%)
              </label>
              <input
                id="calc-failure"
                type="number"
                min={0}
                step={1}
                value={form.failureRate}
                onChange={(e) =>
                  onChangeForm((prev) => ({
                    ...prev,
                    failureRate: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="calc-labor-min" className="block text-xs font-semibold mb-1.5">
                Mão de Obra (min)
              </label>
              <input
                id="calc-labor-min"
                type="number"
                min={0}
                step={5}
                value={form.laborMinutes}
                onChange={(e) =>
                  onChangeForm((prev) => ({
                    ...prev,
                    laborMinutes: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className={`${inputClass} tabular-nums`}
              />
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Mão de obra inclui modelagem CAD, fatiamento, remoção de suportes, solda de insertos
            térmicos e montagem eletrônica ({formatBRL(settings.laborRate)}/h).
          </p>
        </div>

        {/* 4. Hardware, Acessórios & Embalagem */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              4. Hardware, Acessórios & Embalagem
            </h3>
            <button
              type="button"
              onClick={handleAddExtra}
              className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-xl bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 hover:bg-cyan-500/25 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar Item
            </button>
          </div>

          {inventoryEntries.length > 0 && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                <PackagePlus className="w-3.5 h-3.5" />
                <span>Puxar do Estoque / Compras (custo unitário)</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {inventoryEntries.map((item) => {
                  const unitPrice = getFinancialEntryUnitCost(item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleAddFromInventory(item)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-cyan-500 dark:hover:border-cyan-500 text-slate-700 dark:text-slate-200 transition cursor-pointer tabular-nums"
                    >
                      <Plus className="w-3 h-3 text-cyan-500" />
                      <span className="truncate max-w-[180px]">{item.description}</span>
                      <span className="text-cyan-600 dark:text-cyan-400 font-bold">
                        {formatBRL(unitPrice)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {form.extras.length > 0 && (
            <div className="space-y-2.5">
              {form.extras.map((extra, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    aria-label={`Descrição do item extra #${idx + 1}`}
                    placeholder="Ex: ESP32, Insertos M3, Embalagem..."
                    value={extra.name}
                    onChange={(e) =>
                      onChangeForm((prev) => ({
                        ...prev,
                        extras: prev.extras.map((it, i) =>
                          i === idx ? { ...it, name: e.target.value } : it
                        ),
                      }))
                    }
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <div className="relative w-32">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      R$
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      aria-label={`Valor do item extra #${idx + 1}`}
                      placeholder="0,00"
                      value={extra.value || ''}
                      onChange={(e) =>
                        onChangeForm((prev) => ({
                          ...prev,
                          extras: prev.extras.map((it, i) =>
                            i === idx
                              ? { ...it, value: Math.max(0, Number(e.target.value) || 0) }
                              : it
                          ),
                        }))
                      }
                      className="w-full pl-8 pr-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeForm((prev) => ({
                        ...prev,
                        extras: prev.extras.filter((_, i) => i !== idx),
                      }))
                    }
                    title="Remover item"
                    aria-label={`Remover item extra #${idx + 1}`}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ex: ESP32, Raspberry Pi, insertos metálicos M3, parafusos, LEDs, sensores, caixa de
            envio.
          </p>
        </div>

        {/* 5. Notas */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm">
          <label
            htmlFor="calc-notes"
            className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2"
          >
            5. Notas / Observações
          </label>
          <textarea
            id="calc-notes"
            rows={2}
            value={form.notes}
            onChange={(e) =>
              onChangeForm((prev) => ({ ...prev, notes: e.target.value }))
            }
            placeholder="Ex: Bico 0.4mm, altura de camada 0.20mm, 3 paredes, PETG preto..."
            className={inputClass}
          />
        </div>
      </div>

      {/* Coluna Direita: Painel Lateral Fixo (Resumo em Tempo Real) */}
      <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-md space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Resumo Financeiro
            </h3>
            <span className="text-xs font-semibold tabular-nums px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {formatDuration(form.printHours, form.printMinutes)} •{' '}
              {metrics.totalGrams.toFixed(0)}g
            </span>
          </div>

          {/* Barra Proporcional de Custos */}
          <div>
            <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
              {metrics.totalCost > 0 &&
                breakdownParts.map((part) => {
                  const width = (part.val / metrics.totalCost) * 100;
                  if (width <= 0) return null;
                  return (
                    <div
                      key={part.label}
                      className={`${part.color} h-full transition-all duration-300`}
                      style={{ width: `${width}%` }}
                      title={`${part.label}: ${formatBRL(part.val)} (${width.toFixed(1)}%)`}
                    />
                  );
                })}
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-2 mt-4 text-xs tabular-nums">
              {breakdownParts.map((part) => (
                <div key={part.label} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${part.color}`} />
                    {part.label}
                  </span>
                  <span className="font-bold text-slate-800 dark:text-slate-100">
                    {formatBRL(part.val)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Totais de Custo */}
          <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 tabular-nums">
            <div>
              <span className="block text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                Custo Total
              </span>
              <span className="text-xl font-extrabold text-slate-900 dark:text-white">
                {formatBRL(metrics.totalCost)}
              </span>
            </div>
            <div className="text-right">
              <span className="block text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                Custo Unitário
              </span>
              <span className="text-xl font-extrabold text-slate-700 dark:text-slate-200">
                {formatBRL(metrics.unitCost)}
              </span>
            </div>
          </div>

          {/* Canal de Venda, Taxas e Impostos */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Canal de Venda, Taxas &amp; Impostos
              </span>
              {(metrics.marketplaceFeeCost > 0 || metrics.taxCost > 0) && (
                <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 tabular-nums text-right">
                  {metrics.marketplaceFeeCost > 0 && `Taxas: ${formatBRL(metrics.marketplaceFeeCost)}`}
                  {metrics.marketplaceFeeCost > 0 && metrics.taxCost > 0 && ' • '}
                  {metrics.taxCost > 0 && `Imposto: ${formatBRL(metrics.taxCost)}`}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(settings.salesChannels ?? []).map((channel) => {
                const active =
                  Number(form.marketplaceFeePercent) === channel.feePercent &&
                  Number(form.marketplaceFixedFee) === channel.fixedFee;
                return (
                  <button
                    key={channel.id}
                    type="button"
                    onClick={() =>
                      onChangeForm((prev) => ({
                        ...prev,
                        marketplaceFeePercent: channel.feePercent,
                        marketplaceFixedFee: channel.fixedFee,
                      }))
                    }
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      active
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {channel.name} ({channel.feePercent}%
                    {channel.fixedFee > 0 ? ` + ${formatBRL(channel.fixedFee)}` : ''})
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label
                  htmlFor="calc-marketplace-fee"
                  className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
                >
                  Taxa do canal (%)
                </label>
                <input
                  id="calc-marketplace-fee"
                  type="number"
                  min={0}
                  max={90}
                  step={0.5}
                  value={form.marketplaceFeePercent}
                  onChange={(e) =>
                    onChangeForm((prev) => ({
                      ...prev,
                      marketplaceFeePercent: Math.max(
                        0,
                        Math.min(90, Number(e.target.value) || 0)
                      ),
                    }))
                  }
                  className="w-full px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label
                  htmlFor="calc-marketplace-fixed"
                  className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
                >
                  Tarifa fixa (R$/un)
                </label>
                <input
                  id="calc-marketplace-fixed"
                  type="number"
                  min={0}
                  step={0.5}
                  value={form.marketplaceFixedFee}
                  onChange={(e) =>
                    onChangeForm((prev) => ({
                      ...prev,
                      marketplaceFixedFee: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label
                  htmlFor="calc-tax"
                  className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
                >
                  Imposto (%)
                </label>
                <input
                  id="calc-tax"
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={form.taxPercent}
                  onChange={(e) =>
                    onChangeForm((prev) => ({
                      ...prev,
                      taxPercent: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                    }))
                  }
                  className="w-full px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* Precificação e Margem */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="calc-margin" className="block text-xs font-semibold mb-1">
                  Markup sobre Custo (%)
                </label>
                <input
                  id="calc-margin"
                  type="number"
                  min={0}
                  step={5}
                  value={form.marginPercent}
                  onChange={(e) => handleMarginChange(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <div className="flex gap-1 mt-1.5">
                  {MARGIN_PRESETS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleMarginChange(m)}
                      className="flex-1 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 hover:bg-indigo-100 dark:bg-slate-800 dark:hover:bg-indigo-950 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                    >
                      {m}%
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="calc-final-price" className="block text-xs font-semibold mb-1">
                  Preço Final (R$)
                </label>
                <input
                  id="calc-final-price"
                  type="number"
                  min={0}
                  step={0.5}
                  placeholder="Auto"
                  value={form.finalPriceOverride}
                  onChange={(e) => handleFinalPriceChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <p className="text-[10px] text-slate-400 mt-1.5">
                  Edição bidirecional com o markup
                </p>
              </div>
            </div>

            {/* Card de Destaque: Preço de Venda & Lucro */}
            <div className="p-4 rounded-xl bg-gradient-to-br from-indigo-600 to-cyan-600 text-white shadow-lg shadow-indigo-500/20 space-y-2 tabular-nums">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider opacity-90">
                  Preço de Venda
                </span>
                <span className="text-[11px] opacity-85 text-right">
                  {metrics.hasOverride
                    ? `Preço fechado (Sugerido: ${formatBRL(metrics.suggestedPrice)})`
                    : `Sugerido (markup +${form.marginPercent}%)`}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-3xl font-extrabold">
                  {formatBRL(metrics.salePrice)}
                </span>
                <span className="text-xs font-semibold opacity-90">
                  {formatBRL(metrics.unitSalePrice)} / un
                </span>
              </div>
              <div className="pt-2 border-t border-white/20 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="block opacity-80">Lucro Líquido Estimado</span>
                  <span className="text-sm font-extrabold">{formatBRL(metrics.profit)}</span>
                  <span className="block text-[10px] opacity-85">
                    Margem {metrics.priceMargin.toFixed(0)}% do preço • Markup{' '}
                    {metrics.realMargin.toFixed(0)}%
                  </span>
                </div>
                <div className="text-right">
                  <span className="block opacity-80">Lucro / Hora Impressora</span>
                  <span className="text-sm font-extrabold">
                    {formatBRL(metrics.profitPerHour)}/h
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Botões de Ação */}
          <div className="space-y-2">
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onSaveProject}
                className="flex-1 py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm shadow-md shadow-emerald-500/20 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4" strokeWidth={2.5} />
                <span>{editingProjectName ? 'Atualizar Projeto' : 'Salvar Projeto'}</span>
              </button>
              <button
                type="button"
                onClick={onResetForm}
                title="Limpar formulário"
                className="py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-sm transition flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Limpar</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopyQuote}
              className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-indigo-500" />
              <span>Copiar Orçamento para WhatsApp</span>
            </button>
          </div>
        </div>
      </aside>
    </section>
  );
};
