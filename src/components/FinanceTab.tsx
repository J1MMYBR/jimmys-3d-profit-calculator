import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  CircleDashed,
  Edit3,
  PackageCheck,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import type {
  DashboardSummary,
  FinancialEntry,
  FinancialEntryStatus,
  FinancialEntryType,
} from '../types';
import {
  FINANCIAL_CATEGORIES,
  INVENTORY_DEFAULT_CATEGORIES,
} from '../lib/defaults';
import {
  calculateFinanceSummary,
  formatBRL,
  getFinancialEntryUnitCost,
  isFinancialEntryOverdue,
} from '../lib/calculations';

interface FinanceTabProps {
  entries: FinancialEntry[];
  dashboardSummary: DashboardSummary;
  onSaveEntry: (
    payload: Omit<FinancialEntry, 'id' | 'createdAt'>,
    editingId: string | null
  ) => void;
  onToggleStatus: (id: string) => void;
  onDeleteEntry: (id: string) => void;
  onUseInCalculator: (entry: FinancialEntry) => void;
  onNotify: (message: string, type: 'success' | 'error' | 'info') => void;
}

type FinanceFilter =
  | 'all'
  | 'payable'
  | 'receivable'
  | 'pending'
  | 'overdue'
  | 'settled';

interface EntryFormState {
  type: FinancialEntryType;
  description: string;
  category: string;
  quantity: number;
  totalAmount: string;
  dueDate: string;
  status: FinancialEntryStatus;
  notes: string;
  addToInventoryCatalog: boolean;
}

function getTodayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatDateBR(isoDate: string): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

function createEmptyEntryForm(type: FinancialEntryType = 'payable'): EntryFormState {
  const defaultCategory =
    type === 'payable' ? 'Estoque / Hardware' : 'Serviço / Venda Avulsa';
  return {
    type,
    description: '',
    category: defaultCategory,
    quantity: 1,
    totalAmount: '',
    dueDate: getTodayISO(),
    status: 'pending',
    notes: '',
    addToInventoryCatalog:
      type === 'payable' && INVENTORY_DEFAULT_CATEGORIES.includes(defaultCategory),
  };
}

export const FinanceTab: React.FC<FinanceTabProps> = ({
  entries,
  dashboardSummary,
  onSaveEntry,
  onToggleStatus,
  onDeleteEntry,
  onUseInCalculator,
  onNotify,
}) => {
  const [form, setForm] = useState<EntryFormState>(() => createEmptyEntryForm('payable'));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<FinanceFilter>('all');
  const [search, setSearch] = useState('');

  const todayISO = getTodayISO();

  const summary = useMemo(
    () => calculateFinanceSummary(entries, todayISO),
    [entries, todayISO]
  );

  const consolidatedCash = dashboardSummary.cashflow + summary.netGeneralBalance;

  const liveUnitCost = useMemo(() => {
    const qty = Math.max(1, Number(form.quantity) || 1);
    const total = Math.max(0, Number(form.totalAmount) || 0);
    return total / qty;
  }, [form.quantity, form.totalAmount]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries
      .filter((entry) => {
        if (filter === 'payable' && entry.type !== 'payable') return false;
        if (filter === 'receivable' && entry.type !== 'receivable') return false;
        if (filter === 'pending' && entry.status !== 'pending') return false;
        if (filter === 'settled' && entry.status !== 'settled') return false;
        if (filter === 'overdue' && !isFinancialEntryOverdue(entry, todayISO)) return false;

        if (!q) return true;
        return (
          entry.description.toLowerCase().includes(q) ||
          entry.category.toLowerCase().includes(q) ||
          (entry.notes || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        // Pendentes primeiro, depois por data de vencimento
        if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
        return (a.dueDate || '').localeCompare(b.dueDate || '');
      });
  }, [entries, filter, search, todayISO]);

  const handleTypeSwitch = (nextType: FinancialEntryType) => {
    setForm((prev) => {
      const nextCat =
        nextType === 'payable'
          ? prev.category === 'Serviço / Venda Avulsa'
            ? 'Estoque / Hardware'
            : prev.category
          : 'Serviço / Venda Avulsa';
      return {
        ...prev,
        type: nextType,
        category: nextCat,
        addToInventoryCatalog:
          nextType === 'payable' && INVENTORY_DEFAULT_CATEGORIES.includes(nextCat),
      };
    });
  };

  const handleCategoryChange = (nextCat: string) => {
    setForm((prev) => ({
      ...prev,
      category: nextCat,
      addToInventoryCatalog:
        prev.type === 'payable'
          ? INVENTORY_DEFAULT_CATEGORIES.includes(nextCat)
          : false,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const desc = form.description.trim();
    const total = Number(form.totalAmount);
    if (!desc) {
      onNotify('Informe a descrição do lançamento.', 'error');
      return;
    }
    if (!(total > 0)) {
      onNotify('Informe um valor total maior que zero.', 'error');
      return;
    }

    onSaveEntry(
      {
        type: form.type,
        description: desc,
        category: form.category,
        quantity: Math.max(1, Number(form.quantity) || 1),
        totalAmount: total,
        dueDate: form.dueDate || todayISO,
        status: form.status,
        settledAt: form.status === 'settled' ? todayISO : null,
        notes: form.notes.trim(),
        addToInventoryCatalog: form.type === 'payable' && form.addToInventoryCatalog,
      },
      editingId
    );
    setEditingId(null);
    setForm(createEmptyEntryForm(form.type));
  };

  const handleEdit = (entry: FinancialEntry) => {
    setEditingId(entry.id);
    setForm({
      type: entry.type,
      description: entry.description,
      category: entry.category,
      quantity: entry.quantity || 1,
      totalAmount: String(entry.totalAmount),
      dueDate: entry.dueDate || todayISO,
      status: entry.status,
      notes: entry.notes || '',
      addToInventoryCatalog: Boolean(entry.addToInventoryCatalog),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setForm(createEmptyEntryForm('payable'));
  };

  const filterButtons: Array<{ id: FinanceFilter; label: string; count: number }> = [
    { id: 'all', label: 'Todos', count: entries.length },
    {
      id: 'payable',
      label: 'A Pagar',
      count: entries.filter((e) => e.type === 'payable').length,
    },
    {
      id: 'receivable',
      label: 'A Receber',
      count: entries.filter((e) => e.type === 'receivable').length,
    },
    {
      id: 'pending',
      label: 'Pendentes',
      count: entries.filter((e) => e.status === 'pending').length,
    },
    {
      id: 'overdue',
      label: 'Vencidos',
      count: entries.filter((e) => isFinancialEntryOverdue(e, todayISO)).length,
    },
    {
      id: 'settled',
      label: 'Quitados',
      count: entries.filter((e) => e.status === 'settled').length,
    },
  ];

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition';

  return (
    <section
      id="panel-finance"
      role="tabpanel"
      aria-labelledby="tab-btn-finance"
      className="space-y-6"
    >
      {/* 1. KPIs de Gestão Financeira */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <ArrowUpRight className="w-3.5 h-3.5 text-rose-500" />
              A Pagar (Pendente)
            </span>
            {summary.overduePayablesCount > 0 ? (
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-rose-500/20 text-rose-600 dark:text-rose-400">
                {summary.overduePayablesCount} vencida(s)
              </span>
            ) : (
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400">
                {summary.pendingPayablesCount} conta(s)
              </span>
            )}
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-rose-600 dark:text-rose-400">
            {formatBRL(summary.pendingPayables)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {summary.overduePayablesCount > 0
              ? `Em atraso: ${formatBRL(summary.overduePayables)}`
              : 'Nenhuma conta em atraso'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-500" />
              A Receber (Pendente)
            </span>
            <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
              {summary.pendingReceivablesCount} previsto(s)
            </span>
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatBRL(summary.pendingReceivables)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Previsão líquida: {formatBRL(summary.projectedPendingBalance)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Saídas Pagas (Geral)
            </span>
            <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {summary.settledPayablesCount} pago(s)
            </span>
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {formatBRL(summary.settledPayables)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Estoque, parcelas, insumos e despesas avulsas
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-indigo-500" />
              Caixa Consolidado
            </span>
            <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-400">
              Projetos + Geral
            </span>
          </div>
          <div
            className={`text-2xl font-extrabold tabular-nums ${
              consolidatedCash >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatBRL(consolidatedCash)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Projetos: {formatBRL(dashboardSummary.cashflow)} • Avulsos:{' '}
            {formatBRL(summary.netGeneralBalance)}
          </p>
        </div>
      </div>

      {/* 2. Formulário + Lista de Contas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Formulário (Esquerda) */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 lg:sticky lg:top-24 bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              {editingId ? 'Editar Lançamento' : 'Novo Lançamento Financeiro'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="text-xs font-bold text-indigo-500 hover:underline cursor-pointer"
              >
                Cancelar
              </button>
            )}
          </div>

          {/* Tipo: Pagar vs Receber */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => handleTypeSwitch('payable')}
              className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                form.type === 'payable'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ArrowUpRight className="w-4 h-4" />
              Conta a Pagar
            </button>
            <button
              type="button"
              onClick={() => handleTypeSwitch('receivable')}
              className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                form.type === 'receivable'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ArrowDownLeft className="w-4 h-4" />
              Conta a Receber
            </button>
          </div>

          <div>
            <label htmlFor="fin-desc" className="block text-xs font-semibold mb-1.5">
              Descrição *
            </label>
            <input
              id="fin-desc"
              type="text"
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder={
                form.type === 'payable'
                  ? 'Ex: ESP-32 DevKit (compra lote)'
                  : 'Ex: Sinal cliente / Serviço modelagem'
              }
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="fin-cat" className="block text-xs font-semibold mb-1.5">
              Categoria
            </label>
            <select
              id="fin-cat"
              value={form.category}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className={inputClass}
            >
              {FINANCIAL_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Quantidade e Valor Total -> Custo Unitário Automático */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="fin-qty" className="block text-xs font-semibold mb-1.5">
                Quantidade (un)
              </label>
              <input
                id="fin-qty"
                type="number"
                min={1}
                step={1}
                value={form.quantity}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    quantity: Math.max(1, Number(e.target.value) || 1),
                  }))
                }
                className={`${inputClass} tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="fin-total" className="block text-xs font-semibold mb-1.5">
                Valor Total (R$) *
              </label>
              <input
                id="fin-total"
                type="number"
                min={0}
                step={0.01}
                value={form.totalAmount}
                onChange={(e) => setForm((p) => ({ ...p, totalAmount: e.target.value }))}
                placeholder="320,00"
                className={`${inputClass} font-bold tabular-nums`}
              />
            </div>
          </div>

          {Number(form.totalAmount) > 0 && (
            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/25 text-xs tabular-nums">
              <span className="text-indigo-700 dark:text-indigo-300 font-semibold">
                Custo / Valor Unitário ({form.quantity}x)
              </span>
              <span className="text-sm font-extrabold text-indigo-700 dark:text-indigo-300">
                {formatBRL(liveUnitCost)} / un
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="fin-date" className="block text-xs font-semibold mb-1.5">
                Vencimento / Data
              </label>
              <input
                id="fin-date"
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm((p) => ({ ...p, dueDate: e.target.value }))}
                className={`${inputClass} tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="fin-status" className="block text-xs font-semibold mb-1.5">
                Situação
              </label>
              <select
                id="fin-status"
                value={form.status}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    status: e.target.value as FinancialEntryStatus,
                  }))
                }
                className={inputClass}
              >
                <option value="pending">
                  {form.type === 'payable' ? 'Pendente (A Pagar)' : 'Pendente (A Receber)'}
                </option>
                <option value="settled">
                  {form.type === 'payable' ? 'Pago' : 'Recebido'}
                </option>
              </select>
            </div>
          </div>

          {form.type === 'payable' && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.addToInventoryCatalog}
                onChange={(e) =>
                  setForm((p) => ({ ...p, addToInventoryCatalog: e.target.checked }))
                }
                className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <strong className="text-slate-800 dark:text-slate-100 block">
                  Disponibilizar no estoque da Calculadora
                </strong>
                Permite puxar este item com o custo unitário ({formatBRL(liveUnitCost)}/un)
                direto nos projetos da aba Calculadora.
              </span>
            </label>
          )}

          <div>
            <label htmlFor="fin-notes" className="block text-xs font-semibold mb-1.5">
              Observações
            </label>
            <textarea
              id="fin-notes"
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Ex: Fornecedor AliExpress / Mercado Livre, nota fiscal, forma de pagamento..."
              className={inputClass}
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              className={`flex-1 py-2.5 px-4 rounded-xl text-white font-bold text-sm shadow-md transition flex items-center justify-center gap-2 cursor-pointer ${
                form.type === 'payable'
                  ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/20'
                  : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>
                {editingId
                  ? 'Atualizar Lançamento'
                  : form.type === 'payable'
                    ? 'Adicionar Conta a Pagar'
                    : 'Adicionar Conta a Receber'}
              </span>
            </button>

            {editingId && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="py-2.5 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </form>

        {/* Lista / Extrato (Direita) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Barra de Filtros e Busca */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {filterButtons.map((btn) => {
                const active = filter === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => setFilter(btn.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                      active
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span>{btn.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
                        active ? 'bg-white/20' : 'bg-slate-200 dark:bg-slate-700'
                      }`}
                    >
                      {btn.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar lançamento, fornecedor ou categoria..."
                aria-label="Buscar lançamentos financeiros"
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Lista de Lançamentos */}
          {filteredEntries.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
              <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                Nenhum lançamento encontrado neste filtro.
              </p>
              <p className="text-xs text-slate-400">
                Adicione compras de estoque em lote (ex: 10x ESP-32), parcelas ou contas a
                receber ao lado.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredEntries.map((entry) => {
                const isPayable = entry.type === 'payable';
                const isSettled = entry.status === 'settled';
                const overdue = isFinancialEntryOverdue(entry, todayISO);
                const unitCost = getFinancialEntryUnitCost(entry);

                return (
                  <article
                    key={entry.id}
                    className={`bg-white dark:bg-slate-900 rounded-2xl p-4 border shadow-sm transition space-y-3 ${
                      overdue
                        ? 'border-rose-500/50 dark:border-rose-500/40'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                            isPayable
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {isPayable ? (
                            <ArrowUpRight className="w-4 h-4" />
                          ) : (
                            <ArrowDownLeft className="w-4 h-4" />
                          )}
                        </div>

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                isPayable
                                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                  : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {isPayable ? 'A Pagar' : 'A Receber'}
                            </span>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {entry.category}
                            </span>
                            {isSettled ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-3 h-3" />
                                {isPayable ? 'Pago' : 'Recebido'}
                              </span>
                            ) : overdue ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-600 dark:text-rose-400">
                                <AlertCircle className="w-3 h-3" />
                                Vencido
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400">
                                <CircleDashed className="w-3 h-3" />
                                Pendente
                              </span>
                            )}
                          </div>

                          <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                            {entry.description}
                          </h4>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5" />
                              {formatDateBR(entry.dueDate)}
                            </span>
                            {entry.quantity > 1 && (
                              <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                                {entry.quantity}x • {formatBRL(unitCost)}/un
                              </span>
                            )}
                            {entry.addToInventoryCatalog && isPayable && (
                              <span className="inline-flex items-center gap-1 text-cyan-600 dark:text-cyan-400 font-semibold">
                                <PackageCheck className="w-3.5 h-3.5" />
                                No estoque ({formatBRL(unitCost)}/un)
                              </span>
                            )}
                          </div>

                          {entry.notes && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                              {entry.notes}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0 tabular-nums">
                        <div
                          className={`text-lg font-extrabold ${
                            isPayable
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {isPayable ? '−' : '+'} {formatBRL(entry.totalAmount)}
                        </div>
                        {entry.quantity > 1 && (
                          <div className="text-[11px] text-slate-400">
                            {formatBRL(unitCost)} / un
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Ações do Lançamento */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => onToggleStatus(entry.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                          isSettled
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/25'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isSettled
                          ? 'Marcar como Pendente'
                          : isPayable
                            ? 'Marcar como Pago'
                            : 'Marcar como Recebido'}
                      </button>

                      <div className="flex items-center gap-1.5">
                        {isPayable && entry.addToInventoryCatalog && (
                          <button
                            type="button"
                            onClick={() => onUseInCalculator(entry)}
                            title="Adicionar este item (custo unitário) ao projeto atual na Calculadora"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 hover:bg-cyan-500/25 transition cursor-pointer"
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                            <span>Usar no Projeto</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleEdit(entry)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 transition cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(entry.id)}
                          aria-label={`Excluir lançamento ${entry.description}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Excluir</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
