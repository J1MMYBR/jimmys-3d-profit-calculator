import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Hammer,
  Package,
  Palette,
  ShoppingBag,
  X,
} from 'lucide-react';
import type {
  PrinterSettings,
  Project,
  ProjectOrder,
  ProjectOrderStatus,
} from '../types';
import { calculateProjectMetrics, formatBRL } from '../lib/calculations';

interface ProjectOrderModalProps {
  open: boolean;
  project: Project | null;
  initialStatus: ProjectOrderStatus;
  convertingOrder?: ProjectOrder | null;
  settings: PrinterSettings;
  onSave: (
    projectId: string,
    orderPayload: Omit<ProjectOrder, 'id' | 'createdAt'>,
    convertingOrderId?: string
  ) => void;
  onClose: () => void;
}

const LOSS_PRESETS = [
  { label: '25% (Início)', value: 25 },
  { label: '50% (Metade)', value: 50 },
  { label: '75% (Quase fim)', value: 75 },
  { label: '100% (Total)', value: 100 },
];

const FAILURE_REASONS = [
  'Descolou da mesa',
  'Spaghetti / Emaranhado',
  'Entupimento de bico',
  'Falta de energia',
  'Erro de medida / tolerância',
  'Peça quebrou no pós-proc.',
];

export const ProjectOrderModal: React.FC<ProjectOrderModalProps> = ({
  open,
  project,
  initialStatus,
  convertingOrder,
  settings,
  onSave,
  onClose,
}) => {
  const [status, setStatus] = useState<ProjectOrderStatus>(initialStatus);
  const [quantity, setQuantity] = useState(1);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [customer, setCustomer] = useState('');
  const [customization, setCustomization] = useState('');
  const [extraCost, setExtraCost] = useState('0');
  const [marketplaceFeePercent, setMarketplaceFeePercent] = useState(0);
  const [marketplaceFixedFee, setMarketplaceFixedFee] = useState(0);
  const [taxPercent, setTaxPercent] = useState(0);
  const [salePrice, setSalePrice] = useState('');
  const [lossPercent, setLossPercent] = useState(100);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open || !project) return;
    const m = calculateProjectMetrics(project, settings);
    setStatus(initialStatus);

    if (convertingOrder) {
      setQuantity(convertingOrder.quantity);
      setDate(new Date().toISOString().slice(0, 10));
      setCustomer(convertingOrder.customer || '');
      setCustomization(convertingOrder.customization || '');
      setExtraCost(String(convertingOrder.extraCost || 0));
      setMarketplaceFeePercent(
        convertingOrder.marketplaceFeePercent ?? project.marketplaceFeePercent ?? 0
      );
      setMarketplaceFixedFee(
        convertingOrder.marketplaceFixedFee ?? project.marketplaceFixedFee ?? 0
      );
      setTaxPercent(convertingOrder.taxPercent ?? project.taxPercent ?? 0);
      setSalePrice(
        convertingOrder.salePrice > 0
          ? convertingOrder.salePrice.toFixed(2)
          : (m.unitSalePrice * convertingOrder.quantity).toFixed(2)
      );
      setLossPercent(convertingOrder.lossPercent ?? 100);
      setNotes(convertingOrder.notes || '');
    } else {
      setQuantity(1);
      setDate(new Date().toISOString().slice(0, 10));
      setCustomer('');
      setCustomization('');
      setExtraCost('0');
      setMarketplaceFeePercent(project.marketplaceFeePercent ?? 0);
      setMarketplaceFixedFee(project.marketplaceFixedFee ?? 0);
      setTaxPercent(project.taxPercent ?? 0);
      setSalePrice(m.unitSalePrice.toFixed(2));
      setLossPercent(100);
      setNotes('');
    }
  }, [open, project, initialStatus, convertingOrder, settings]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !project) return null;

  const baseMetrics = calculateProjectMetrics(project, settings);
  const unitCost = convertingOrder ? convertingOrder.unitCostSnapshot : baseMetrics.unitCost;
  const unitWear = convertingOrder
    ? convertingOrder.unitWearSnapshot
    : baseMetrics.wearCost / Math.max(1, baseMetrics.qty);
  const unitHours = convertingOrder
    ? convertingOrder.unitHoursSnapshot
    : baseMetrics.totalHours / Math.max(1, baseMetrics.qty);

  const safeQty = Math.max(1, Number(quantity) || 1);
  const safeExtraCost = Math.max(0, Number(extraCost) || 0);
  const safeSalePrice = Math.max(0, Number(salePrice) || 0);
  const safeFeePct = Math.max(0, Math.min(90, Number(marketplaceFeePercent) || 0));
  const safeFixedFee = Math.max(0, Number(marketplaceFixedFee) || 0);
  const safeTaxPct = Math.max(0, Math.min(50, Number(taxPercent) || 0));

  const isLoss = status === 'Perda / Falha';
  const totalCost = isLoss
    ? unitCost * safeQty * (lossPercent / 100) + safeExtraCost
    : unitCost * safeQty + safeExtraCost;
  const feeValue = isLoss
    ? 0
    : safeSalePrice * (safeFeePct / 100) + safeFixedFee * safeQty +
      safeSalePrice * (safeTaxPct / 100);
  const estimatedProfit = isLoss ? -totalCost : safeSalePrice - feeValue - totalCost;

  const handleQtyChange = (nextQty: number) => {
    const q = Math.max(1, nextQty);
    setQuantity(q);
    if (!convertingOrder) {
      setSalePrice((baseMetrics.unitSalePrice * q).toFixed(2));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(
      project.id,
      {
        status,
        quantity: safeQty,
        date: date || new Date().toISOString().slice(0, 10),
        customer: customer.trim(),
        customization: customization.trim(),
        extraCost: safeExtraCost,
        salePrice: isLoss ? 0 : safeSalePrice,
        marketplaceFeePercent: isLoss ? 0 : safeFeePct,
        marketplaceFixedFee: isLoss ? 0 : safeFixedFee,
        taxPercent: isLoss ? 0 : safeTaxPct,
        lossPercent: isLoss ? lossPercent : undefined,
        notes: notes.trim(),
        unitCostSnapshot: unitCost,
        unitWearSnapshot: unitWear,
        unitHoursSnapshot: unitHours,
      },
      convertingOrder?.id
    );
    onClose();
  };

  const inputClass =
    'w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 my-auto"
      >
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-3 min-w-0">
            {project.thumbnailDataUrl ? (
              <img
                src={project.thumbnailDataUrl}
                alt={project.name}
                className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center shrink-0">
                <Package className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h3
                id="order-modal-title"
                className="text-base font-extrabold text-slate-900 dark:text-white truncate"
              >
                {convertingOrder ? 'Atualizar Execução' : 'Registrar Execução / Pedido'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                {project.name} • Custo base: {formatBRL(unitCost)}/un
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Seletor de Tipo */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setStatus('Em Andamento')}
            className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              status === 'Em Andamento'
                ? 'bg-orange-500 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Hammer className="w-3.5 h-3.5" />
            Produzir
          </button>
          <button
            type="button"
            onClick={() => setStatus('Vendido')}
            className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              status === 'Vendido'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            Vender
          </button>
          <button
            type="button"
            onClick={() => setStatus('Perda / Falha')}
            className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              status === 'Perda / Falha'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Falha / Perda
          </button>
        </div>

        {/* Quantidade, Data e Cliente */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="ord-qty" className="block text-xs font-semibold mb-1">
              Quantidade (un)
            </label>
            <input
              id="ord-qty"
              type="number"
              min={1}
              step={1}
              value={quantity}
              onChange={(e) => handleQtyChange(Number(e.target.value) || 1)}
              className={`${inputClass} tabular-nums font-bold`}
            />
          </div>
          <div>
            <label htmlFor="ord-date" className="block text-xs font-semibold mb-1">
              Data
            </label>
            <input
              id="ord-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </div>
          {!isLoss && (
            <div className="col-span-2 sm:col-span-1">
              <label htmlFor="ord-customer" className="block text-xs font-semibold mb-1">
                Cliente (opcional)
              </label>
              <input
                id="ord-customer"
                type="text"
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                placeholder="Ex: João / Shopee"
                className={inputClass}
              />
            </div>
          )}
        </div>

        {/* Personalização (Cores, Nomes, Símbolos) */}
        <div className="p-3.5 rounded-xl bg-indigo-500/5 dark:bg-indigo-950/25 border border-indigo-500/20 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
            <Palette className="w-3.5 h-3.5" />
            <span>Personalização deste pedido (opcional)</span>
          </div>
          <input
            type="text"
            value={customization}
            onChange={(e) => setCustomization(e.target.value)}
            placeholder="Ex: Cor Verde Oliva + nome 'KAIQUE' gravado + símbolo caveira"
            className={inputClass}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ord-extra-cost" className="block text-[11px] font-semibold mb-1 text-slate-600 dark:text-slate-300">
                {isLoss
                  ? 'Custo extra perdido (ex.: hardware/inserto R$)'
                  : 'Custo extra de personalização (R$)'}
              </label>
              <input
                id="ord-extra-cost"
                type="number"
                min={0}
                step={0.5}
                value={extraCost}
                onChange={(e) => setExtraCost(e.target.value)}
                placeholder="0,00"
                className={`${inputClass} tabular-nums`}
              />
            </div>

            {!isLoss && (
              <div>
                <label htmlFor="ord-sale-price" className="block text-[11px] font-semibold mb-1 text-slate-600 dark:text-slate-300">
                  Preço final do pedido (R$)
                </label>
                <input
                  id="ord-sale-price"
                  type="number"
                  min={0}
                  step={0.5}
                  value={salePrice}
                  onChange={(e) => setSalePrice(e.target.value)}
                  className={`${inputClass} tabular-nums font-bold`}
                />
              </div>
            )}
          </div>
        </div>

        {/* Campos específicos: Canal de venda OU Percentual/Motivo da Falha */}
        {!isLoss ? (
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Canal, taxas &amp; imposto desta venda
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(settings.salesChannels ?? []).map((channel) => {
                const active =
                  marketplaceFeePercent === channel.feePercent &&
                  marketplaceFixedFee === channel.fixedFee;
                return (
                  <button
                    key={channel.id}
                    type="button"
                    onClick={() => {
                      setMarketplaceFeePercent(channel.feePercent);
                      setMarketplaceFixedFee(channel.fixedFee);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      active
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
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
                <label htmlFor="ord-fee" className="block text-[10px] font-semibold text-slate-500 mb-1">
                  Taxa (%)
                </label>
                <input
                  id="ord-fee"
                  type="number"
                  min={0}
                  max={90}
                  step={0.5}
                  value={marketplaceFeePercent}
                  onChange={(e) =>
                    setMarketplaceFeePercent(
                      Math.max(0, Math.min(90, Number(e.target.value) || 0))
                    )
                  }
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="ord-fixed-fee" className="block text-[10px] font-semibold text-slate-500 mb-1">
                  Tarifa fixa (R$/un)
                </label>
                <input
                  id="ord-fixed-fee"
                  type="number"
                  min={0}
                  step={0.5}
                  value={marketplaceFixedFee}
                  onChange={(e) =>
                    setMarketplaceFixedFee(Math.max(0, Number(e.target.value) || 0))
                  }
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="ord-tax" className="block text-[10px] font-semibold text-slate-500 mb-1">
                  Imposto (%)
                </label>
                <input
                  id="ord-tax"
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={taxPercent}
                  onChange={(e) =>
                    setTaxPercent(Math.max(0, Math.min(50, Number(e.target.value) || 0)))
                  }
                  className={`${inputClass} tabular-nums`}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-rose-600 dark:text-rose-400">
                <span>Quanto da impressão foi perdido?</span>
                <span className="tabular-nums">{lossPercent}%</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {LOSS_PRESETS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setLossPercent(p.value)}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      lossPercent === p.value
                        ? 'bg-rose-600 text-white'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Motivo da falha
              </span>
              <div className="flex flex-wrap gap-1.5">
                {FAILURE_REASONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setNotes(reason)}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                      notes === reason
                        ? 'bg-rose-600 text-white'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {reason}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Observação */}
        <div>
          <label htmlFor="ord-notes" className="block text-xs font-semibold mb-1">
            Observações
          </label>
          <input
            id="ord-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              isLoss
                ? 'Detalhes do ocorrido para evitar na próxima impressão...'
                : 'Ex: Entregar sexta-feira, embalagem para presente...'
            }
            className={inputClass}
          />
        </div>

        {/* Resumo Financeiro da Execução */}
        <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs tabular-nums">
          <div>
            <span className="block text-[10px] uppercase font-semibold text-slate-400">
              {isLoss ? 'Custo Perdido' : 'Custo Total'}
            </span>
            <span className="font-extrabold text-sm text-slate-900 dark:text-white">
              {formatBRL(totalCost)}
            </span>
          </div>
          <div>
            <span className="block text-[10px] uppercase font-semibold text-slate-400">
              {isLoss ? 'Faturamento' : 'Venda Líq.'}
            </span>
            <span className="font-extrabold text-sm text-indigo-600 dark:text-indigo-400">
              {formatBRL(Math.max(0, safeSalePrice - feeValue))}
            </span>
          </div>
          <div className="text-right">
            <span className="block text-[10px] uppercase font-semibold text-slate-400">
              {isLoss ? 'Prejuízo' : 'Lucro Est.'}
            </span>
            <span
              className={`font-extrabold text-sm ${
                estimatedProfit >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-500'
              }`}
            >
              {formatBRL(estimatedProfit)}
            </span>
          </div>
        </div>

        {/* Ações */}
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className={`px-4 py-2 rounded-xl text-xs font-bold text-white transition flex items-center gap-1.5 cursor-pointer ${
              status === 'Vendido'
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : status === 'Perda / Falha'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-orange-500 hover:bg-orange-600'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {status === 'Vendido'
                ? 'Registrar Venda'
                : status === 'Perda / Falha'
                  ? 'Registrar Falha / Perda'
                  : 'Iniciar Produção'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};
