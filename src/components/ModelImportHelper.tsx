import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Link2,
  ListChecks,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { FinancialEntry, ProjectExtra } from '../types';
import {
  buildBookmarkletCode,
  extractModelNameFromUrl,
  getSourceSiteLabel,
  parseDescriptionAndBom,
  type DetectedBomItem,
  type DetectedPrintSpecs,
} from '../lib/bomParser';
import { formatBRL } from '../lib/calculations';

interface ModelImportHelperProps {
  sourceUrl: string;
  inventoryEntries: FinancialEntry[];
  externalDescriptionText?: string | null;
  onChangeSourceUrl: (url: string, suggestedTitle?: string) => void;
  onApplyParsedDescription: (payload: {
    suggestedTitle?: string;
    specs: DetectedPrintSpecs;
    specsSummary: string;
    rawDescription: string;
  }) => void;
  onAddBomExtras: (extras: ProjectExtra[]) => void;
  onNotify: (message: string, type: 'success' | 'error' | 'info') => void;
}

export const ModelImportHelper: React.FC<ModelImportHelperProps> = ({
  sourceUrl,
  inventoryEntries,
  externalDescriptionText,
  onChangeSourceUrl,
  onApplyParsedDescription,
  onAddBomExtras,
  onNotify,
}) => {
  const [showBomPanel, setShowBomPanel] = useState(false);
  const [showBookmarklet, setShowBookmarklet] = useState(false);
  const [rawDescription, setRawDescription] = useState('');
  const [detectedItems, setDetectedItems] = useState<DetectedBomItem[]>([]);
  const [detectedSpecsSummary, setDetectedSpecsSummary] = useState('');
  const bookmarkletLinkRef = useRef<HTMLAnchorElement>(null);

  const appBaseUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}${window.location.pathname}`;
  }, []);

  const bookmarkletCode = useMemo(
    () => buildBookmarkletCode(appBaseUrl),
    [appBaseUrl]
  );

  // Definir href via DOM ref evita aviso do React 19 sobre URLs javascript: em JSX
  useEffect(() => {
    if (bookmarkletLinkRef.current) {
      bookmarkletLinkRef.current.setAttribute('href', bookmarkletCode);
    }
  }, [bookmarkletCode, showBookmarklet]);

  // Quando o Bookmarklet ou um .3mf trouxer descrição externa, analisa automaticamente
  useEffect(() => {
    if (!externalDescriptionText || !externalDescriptionText.trim()) return;
    setRawDescription(externalDescriptionText);
    const parsed = parseDescriptionAndBom(externalDescriptionText, inventoryEntries);
    setDetectedItems(parsed.bomItems);
    setDetectedSpecsSummary(parsed.specsSummary);
    if (parsed.bomItems.length > 0) {
      setShowBomPanel(true);
    }
  }, [externalDescriptionText, inventoryEntries]);

  const handleUrlChange = (val: string) => {
    const trimmed = val.trim();
    const suggested = /^https?:\/\//i.test(trimmed)
      ? extractModelNameFromUrl(trimmed)
      : '';
    onChangeSourceUrl(val, suggested || undefined);
  };

  const handleAnalyzeDescription = () => {
    if (!rawDescription.trim()) {
      onNotify('Cole a descrição do MakerWorld ou Printables para analisar.', 'info');
      return;
    }
    const parsed = parseDescriptionAndBom(rawDescription, inventoryEntries);
    setDetectedItems(parsed.bomItems);
    setDetectedSpecsSummary(parsed.specsSummary);

    onApplyParsedDescription({
      suggestedTitle: parsed.suggestedTitle,
      specs: parsed.specs,
      specsSummary: parsed.specsSummary,
      rawDescription: rawDescription.trim(),
    });

    if (parsed.bomItems.length > 0) {
      onNotify(
        `${parsed.bomItems.length} item(ns) de hardware detectado(s)! Revise os valores abaixo.`,
        'success'
      );
    } else if (parsed.specsSummary || parsed.suggestedTitle) {
      onNotify('Informações técnicas extraídas e aplicadas nas notas!', 'success');
    } else {
      onNotify('Descrição adicionada às notas do projeto.', 'info');
    }
  };

  const handleAddSelectedBom = () => {
    const selected = detectedItems.filter((item) => item.selected);
    if (selected.length === 0) {
      onNotify('Selecione pelo menos um item para adicionar.', 'info');
      return;
    }
    const extras: ProjectExtra[] = selected.map((item) => ({
      name: item.name,
      value: Number((item.unitPrice * item.quantity).toFixed(2)),
    }));
    onAddBomExtras(extras);
    setDetectedItems([]);
  };

  const handleCopyBookmarklet = async () => {
    try {
      await navigator.clipboard.writeText(bookmarkletCode);
      onNotify('Código do Bookmarklet copiado! Crie um favorito e cole no campo URL.', 'success');
    } catch {
      onNotify('Não foi possível copiar para a área de transferência.', 'error');
    }
  };

  const isValidUrl = /^https?:\/\/.+/i.test(sourceUrl.trim());
  const siteLabel = isValidUrl ? getSourceSiteLabel(sourceUrl) : '';

  return (
    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
      {/* Campo: Link do Modelo (MakerWorld, Printables, Thingiverse...) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="calc-source-url"
            className="text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5"
          >
            <Link2 className="w-3.5 h-3.5 text-indigo-500" />
            Link do Modelo (MakerWorld, Printables, Thingiverse)
          </label>
          {isValidUrl && (
            <a
              href={sourceUrl.trim()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              <span>Abrir no {siteLabel}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
        <input
          id="calc-source-url"
          type="url"
          value={sourceUrl}
          onChange={(e) => handleUrlChange(e.target.value)}
          placeholder="https://makerworld.com/en/models/573679-airsoft-speedloader-m4-ar15..."
          className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
        />
      </div>

      {/* Botões de expansão: Colar Descrição/BOM e Bookmarklet 1-Clique */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setShowBomPanel((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
            showBomPanel
              ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-700 dark:text-cyan-300'
              : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-cyan-500/50'
          }`}
        >
          <ListChecks className="w-3.5 h-3.5 text-cyan-500" />
          <span>Colar Descrição / Lista de Peças (BOM)</span>
          {detectedItems.length > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-cyan-500 text-white tabular-nums">
              {detectedItems.length}
            </span>
          )}
          {showBomPanel ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setShowBookmarklet((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
            showBookmarklet
              ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
              : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-500/50'
          }`}
        >
          <Bookmark className="w-3.5 h-3.5 text-indigo-500" />
          <span>Bookmarklet 1-Clique (MakerWorld)</span>
          {showBookmarklet ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Painel A: Colar Descrição / Extrator de BOM */}
      {showBomPanel && (
        <div className="rounded-xl border border-cyan-200 dark:border-cyan-900/60 bg-cyan-50/40 dark:bg-slate-800/50 p-3.5 space-y-3">
          <div className="space-y-1.5">
            <label
              htmlFor="bom-description-input"
              className="block text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              Cole a descrição do modelo (ex.: seção "You need" e "Printed with" do MakerWorld)
            </label>
            <textarea
              id="bom-description-input"
              rows={4}
              value={rawDescription}
              onChange={(e) => setRawDescription(e.target.value)}
              placeholder={`You need:\n1 m3x30mm\n6 m3x10mm\n1 m6 nut\n1 half pen spring\n\nPrinted with: 0.4mm nozzle, 3 Walls, 15% infill, 0.16 layer height.`}
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Detecta parafusos M3/M6, porcas, insertos, molas, ESP32, specs de impressão e
                cruza com seu estoque.
              </span>
              <button
                type="button"
                onClick={handleAnalyzeDescription}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold transition cursor-pointer shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Analisar Descrição &amp; Peças
              </button>
            </div>
          </div>

          {detectedSpecsSummary && (
            <div className="text-xs px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
              <strong className="text-indigo-600 dark:text-indigo-400">Specs detectadas:</strong>{' '}
              {detectedSpecsSummary}
            </div>
          )}

          {detectedItems.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-cyan-500" />
                  Peças / Hardware detectadas ({detectedItems.length})
                </span>
                <button
                  type="button"
                  onClick={handleAddSelectedBom}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  Adicionar em Hardware &amp; Extras
                </button>
              </div>

              <div className="space-y-1.5">
                {detectedItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2 px-2.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={item.selected}
                      onChange={(e) =>
                        setDetectedItems((prev) =>
                          prev.map((it) =>
                            it.id === item.id ? { ...it, selected: e.target.checked } : it
                          )
                        )
                      }
                      aria-label={`Selecionar ${item.name}`}
                      className="rounded border-slate-300 dark:border-slate-600 text-cyan-600"
                    />
                    <div className="flex-1 min-w-[140px]">
                      <span className="font-bold text-slate-800 dark:text-slate-100">
                        {item.name}
                      </span>
                      {item.matchedStockName && (
                        <span className="block text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                          Preço do estoque: {item.matchedStockName} ({formatBRL(item.unitPrice)}/un)
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 tabular-nums">
                      <span className="text-[11px] text-slate-400">R$/un:</span>
                      <input
                        type="number"
                        min={0}
                        step={0.1}
                        value={item.unitPrice || ''}
                        placeholder="0,00"
                        onChange={(e) =>
                          setDetectedItems((prev) =>
                            prev.map((it) =>
                              it.id === item.id
                                ? {
                                    ...it,
                                    unitPrice: Math.max(0, Number(e.target.value) || 0),
                                  }
                                : it
                            )
                          )
                        }
                        className="w-20 px-2 py-1 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                      />
                      <span className="text-[11px] font-bold text-cyan-600 dark:text-cyan-400 min-w-[66px] text-right">
                        = {formatBRL(item.unitPrice * item.quantity)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Painel B: Bookmarklet 1-Clique */}
      {showBookmarklet && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                Puxar título, descrição, tempo e link direto da página aberta
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Funciona no MakerWorld, Printables e Thingiverse sem bloqueio de CORS ou login.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <a
                ref={bookmarkletLinkRef}
                onClick={(e) => {
                  e.preventDefault();
                  onNotify(
                    'Arraste este botão para a barra de favoritos do navegador (não precisa clicar aqui).',
                    'info'
                  );
                }}
                draggable
                title="Arraste para a barra de favoritos do seu navegador"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm cursor-grab active:cursor-grabbing select-none"
              >
                <Bookmark className="w-3.5 h-3.5" />
                Enviar p/ Calc 3D
              </a>
              <button
                type="button"
                onClick={() => void handleCopyBookmarklet()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-500 transition cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-indigo-500" />
                Copiar código
              </button>
            </div>
          </div>
          <ol className="text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5 list-decimal list-inside">
            <li>
              Arraste o botão <strong>Enviar p/ Calc 3D</strong> acima para a barra de favoritos
              do Chrome/Edge (ou clique em <em>Copiar código</em> e cole na URL de um novo favorito).
            </li>
            <li>
              Abra qualquer modelo no <strong>MakerWorld</strong> ou <strong>Printables</strong>.
            </li>
            <li>
              Clique no favorito: a Calculadora abrirá já preenchida com título, link, tempo,
              notas e lista de peças (BOM) detectadas!
            </li>
          </ol>
        </div>
      )}
    </div>
  );
};
