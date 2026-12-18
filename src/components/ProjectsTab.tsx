import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Box,
  Camera,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  Hammer,
  MessageSquareShare,
  Palette,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import type {
  PrinterSettings,
  Project,
  ProjectOrder,
  ProjectOrderStatus,
  ProjectStatus,
} from '../types';
import { PROJECT_STATUSES } from '../lib/defaults';
import {
  buildWhatsAppQuote,
  calculateOrderMetrics,
  calculateProjectMetrics,
  formatBRL,
  formatDuration,
} from '../lib/calculations';
import { compressThumbnailDataUrl } from '../lib/imageUtils';
import { ProjectOrderModal } from './ProjectOrderModal';

interface ProjectsTabProps {
  projects: Project[];
  settings: PrinterSettings;
  onChangeStatus: (id: string, status: ProjectStatus) => void;
  onEdit: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onSaveProjectOrder: (
    projectId: string,
    payload: Omit<ProjectOrder, 'id' | 'createdAt'>,
    convertingOrderId?: string
  ) => void;
  onDeleteProjectOrder: (projectId: string, orderId: string) => void;
  onUpdateProjectThumbnail: (projectId: string, thumbnailDataUrl: string) => void;
  onNotify: (message: string, type: 'success' | 'error' | 'info') => void;
}

type SortKey = 'newest' | 'profit' | 'profitPerHour' | 'cost';
type FilterOption = 'Todos' | ProjectStatus | 'Com Falhas';

const STATUS_STYLES: Record<ProjectStatus, string> = {
  Ideia: 'bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/30',
  'A Fazer': 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
  'Em Andamento': 'bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30',
  Vendido: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
};

function formatDateBR(iso: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

export const ProjectsTab: React.FC<ProjectsTabProps> = ({
  projects,
  settings,
  onChangeStatus,
  onEdit,
  onDuplicate,
  onDelete,
  onSaveProjectOrder,
  onDeleteProjectOrder,
  onUpdateProjectThumbnail,
  onNotify,
}) => {
  const [filterStatus, setFilterStatus] = useState<FilterOption>('Todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const [expandedOrders, setExpandedOrders] = useState<Record<string, boolean>>({});
  const [orderModal, setOrderModal] = useState<{
    open: boolean;
    project: Project | null;
    initialStatus: ProjectOrderStatus;
    convertingOrder: ProjectOrder | null;
  }>({
    open: false,
    project: null,
    initialStatus: 'Em Andamento',
    convertingOrder: null,
  });

  const thumbUploadProjectRef = useRef<string | null>(null);
  const thumbFileInputRef = useRef<HTMLInputElement>(null);

  const projectsWithMetrics = useMemo(
    () =>
      projects.map((project) => {
        const metrics = calculateProjectMetrics(project, settings);
        const orders = project.orders || [];
        let inProgressQty = 0;
        let soldQty = 0;
        let lossQty = 0;
        let ordersRevenue = 0;
        let ordersProfit = 0;

        for (const o of orders) {
          const om = calculateOrderMetrics(o);
          if (o.status === 'Em Andamento') inProgressQty += o.quantity;
          else if (o.status === 'Vendido') {
            soldQty += o.quantity;
            ordersRevenue += om.revenue;
            ordersProfit += om.profit;
          } else if (o.status === 'Perda / Falha') {
            lossQty += o.quantity;
            ordersProfit += om.profit; // negativo
          }
        }

        return {
          project,
          metrics,
          orderSummary: {
            count: orders.length,
            inProgressQty,
            soldQty,
            lossQty,
            ordersRevenue,
            ordersProfit,
          },
        };
      }),
    [projects, settings]
  );

  const hasAnyFailures = useMemo(
    () => projectsWithMetrics.some((item) => item.orderSummary.lossQty > 0),
    [projectsWithMetrics]
  );

  const matchesFilter = (
    item: (typeof projectsWithMetrics)[number],
    st: FilterOption
  ): boolean => {
    if (st === 'Todos') return true;
    if (st === 'Com Falhas') return item.orderSummary.lossQty > 0;
    if (item.orderSummary.count > 0) {
      if (st === 'Em Andamento') return item.orderSummary.inProgressQty > 0;
      if (st === 'Vendido') return item.orderSummary.soldQty > 0;
      return item.project.status === st;
    }
    return item.project.status === st;
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = projectsWithMetrics.filter((item) => {
      if (!matchesFilter(item, filterStatus)) return false;
      if (!q) return true;
      const p = item.project;
      const matchOrderText = (p.orders || []).some(
        (o) =>
          (o.customer || '').toLowerCase().includes(q) ||
          (o.customization || '').toLowerCase().includes(q)
      );
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.notes || '').toLowerCase().includes(q) ||
        matchOrderText
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'profit') return b.metrics.profit - a.metrics.profit;
      if (sortBy === 'profitPerHour')
        return b.metrics.profitPerHour - a.metrics.profitPerHour;
      if (sortBy === 'cost') return b.metrics.totalCost - a.metrics.totalCost;
      return (
        new Date(b.project.createdAt).getTime() - new Date(a.project.createdAt).getTime()
      );
    });
  }, [projectsWithMetrics, filterStatus, searchQuery, sortBy]);

  const handleCopyQuote = async (project: Project) => {
    const metrics = calculateProjectMetrics(project, settings);
    const text = buildWhatsAppQuote(project, metrics, settings.printerName);
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`Orçamento de "${project.name}" copiado!`, 'success');
    } catch {
      onNotify('Não foi possível copiar para a área de transferência.', 'error');
    }
  };

  const handleTriggerThumbUpload = (projectId: string) => {
    thumbUploadProjectRef.current = projectId;
    thumbFileInputRef.current?.click();
  };

  const handleThumbFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = thumbUploadProjectRef.current;
    e.target.value = '';
    if (!file || !targetId) return;
    const compressed = await compressThumbnailDataUrl(file, 220, 0.72);
    if (!compressed) {
      onNotify('Não foi possível processar esta imagem.', 'error');
      return;
    }
    onUpdateProjectThumbnail(targetId, compressed);
  };

  const openOrderModal = (
    project: Project,
    initialStatus: ProjectOrderStatus,
    convertingOrder: ProjectOrder | null = null
  ) => {
    setOrderModal({ open: true, project, initialStatus, convertingOrder });
  };

  const filterOptions: FilterOption[] = hasAnyFailures
    ? ['Todos', ...PROJECT_STATUSES, 'Com Falhas']
    : ['Todos', ...PROJECT_STATUSES];

  return (
    <section
      id="panel-projects"
      role="tabpanel"
      aria-labelledby="tab-btn-projects"
      className="space-y-4"
    >
      <input
        ref={thumbFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleThumbFileChange(e)}
      />

      {/* Barra de Filtros, Busca e Ordenação */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {filterOptions.map((st) => {
            const count = projectsWithMetrics.filter((it) => matchesFilter(it, st)).length;
            const active = filterStatus === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                  active
                    ? st === 'Com Falhas'
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <span>{st}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
                    active ? 'bg-white/20' : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar projeto, cliente ou personalização..."
              aria-label="Buscar projetos"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="relative flex items-center">
            <ArrowUpDown className="w-3.5 h-3.5 absolute left-3 text-slate-400 pointer-events-none" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="Ordenar projetos"
              className="pl-8 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="newest">Mais recentes</option>
              <option value="profit">Maior lucro</option>
              <option value="profitPerHour">Maior lucro/hora</option>
              <option value="cost">Maior custo</option>
            </select>
          </div>
        </div>
      </div>

      {/* Legenda de Regras Financeiras */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 px-1">
        <span className="font-semibold">Regra financeira:</span>
        <span>
          Use <strong className="text-orange-500">+ Produzir</strong>,{' '}
          <strong className="text-emerald-500">+ Vender</strong> e{' '}
          <strong className="text-rose-500">+ Falha</strong> no card para registrar múltiplos
          lotes, personalizações e perdas sem duplicar o produto.
        </span>
      </div>

      {/* Lista de Projetos */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
          <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
            Nenhum projeto encontrado neste filtro.
          </p>
          <p className="text-xs text-slate-400">
            Use a Calculadora para simular e salvar um novo projeto.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map(({ project: p, metrics: m, orderSummary }) => {
            const badgeClass = STATUS_STYLES[p.status] || STATUS_STYLES.Ideia;
            const hasHardware = p.extras && p.extras.length > 0;
            const orders = p.orders || [];
            const isExpanded = Boolean(expandedOrders[p.id]);

            return (
              <article
                key={p.id}
                className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-slate-300 dark:hover:border-slate-700 transition flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  {/* Cabeçalho do Card com Mini Imagem */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {/* Miniatura clicável para adicionar/trocar foto */}
                      <button
                        type="button"
                        onClick={() => handleTriggerThumbUpload(p.id)}
                        title={
                          p.thumbnailDataUrl
                            ? 'Trocar miniatura do projeto'
                            : 'Adicionar foto / miniatura'
                        }
                        className="group relative w-16 h-16 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        {p.thumbnailDataUrl ? (
                          <img
                            src={p.thumbnailDataUrl}
                            alt={p.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Box className="w-6 h-6 text-slate-400 dark:text-slate-500" />
                        )}
                        <span className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                          <Camera className="w-4 h-4" />
                        </span>
                      </button>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {p.category}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                            {p.qty}x • {formatDuration(p.printHours, p.printMinutes)} •{' '}
                            {m.totalGrams.toFixed(0)}g
                          </span>
                          {(p.marketplaceFeePercent > 0 || (p.marketplaceFixedFee ?? 0) > 0) && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400">
                              Taxa {p.marketplaceFeePercent}%
                              {(p.marketplaceFixedFee ?? 0) > 0
                                ? ` + ${formatBRL(p.marketplaceFixedFee ?? 0)}`
                                : ''}
                            </span>
                          )}
                          {(p.taxPercent ?? 0) > 0 && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-500/15 text-slate-600 dark:text-slate-300">
                              Imposto {p.taxPercent}%
                            </span>
                          )}
                        </div>
                        <h4 className="text-base font-extrabold leading-snug text-slate-900 dark:text-white line-clamp-2">
                          {p.name}
                        </h4>
                      </div>
                    </div>

                    {orderSummary.count === 0 ? (
                      <select
                        value={p.status}
                        onChange={(e) =>
                          onChangeStatus(p.id, e.target.value as ProjectStatus)
                        }
                        aria-label={`Status do projeto ${p.name}`}
                        className={`text-xs font-bold px-2.5 py-1.5 rounded-xl border cursor-pointer focus:outline-none shrink-0 ${badgeClass}`}
                      >
                        {PROJECT_STATUSES.map((st) => (
                          <option
                            key={st}
                            value={st}
                            className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                          >
                            {st}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30 shrink-0">
                        Catálogo Ativo
                      </span>
                    )}
                  </div>

                  {p.notes && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {p.notes}
                    </p>
                  )}

                  {hasHardware && (
                    <div className="flex flex-wrap gap-1.5">
                      {p.extras.map((e, idx) => (
                        <span
                          key={idx}
                          className="text-[11px] px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 font-medium tabular-nums"
                        >
                          {e.name || 'Item extra'}: {formatBRL(e.value)}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Grid financeiro da receita base */}
                  <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs tabular-nums">
                    <div>
                      <span className="block text-[10px] uppercase font-semibold text-slate-400">
                        Custo Receita
                      </span>
                      <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                        {formatBRL(m.totalCost)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase font-semibold text-slate-400">
                        Preço Padrão
                      </span>
                      <span className="font-extrabold text-sm text-indigo-600 dark:text-indigo-400">
                        {formatBRL(m.salePrice)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[10px] uppercase font-semibold text-slate-400">
                        Lucro ({m.priceMargin.toFixed(0)}% do preço)
                      </span>
                      <span
                        className={`font-extrabold text-sm ${
                          m.profit >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-500'
                        }`}
                      >
                        {formatBRL(m.profit)}
                      </span>
                    </div>
                  </div>

                  {/* Barra de Múltiplas Execuções / Personalizações / Falhas */}
                  <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold tabular-nums">
                        {orderSummary.count === 0 ? (
                          <span className="text-slate-400 font-medium">
                            Múltiplos lotes / personalizações:
                          </span>
                        ) : (
                          <>
                            {orderSummary.inProgressQty > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400">
                                {orderSummary.inProgressQty} em andamento
                              </span>
                            )}
                            {orderSummary.soldQty > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                {orderSummary.soldQty} vendido(s) •{' '}
                                {formatBRL(orderSummary.ordersRevenue)}
                              </span>
                            )}
                            {orderSummary.lossQty > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">
                                {orderSummary.lossQty} falha(s)
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openOrderModal(p, 'Em Andamento')}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-orange-500/15 text-orange-600 dark:text-orange-400 hover:bg-orange-500/25 transition cursor-pointer"
                        >
                          <Hammer className="w-3 h-3" />
                          + Produzir
                        </button>
                        <button
                          type="button"
                          onClick={() => openOrderModal(p, 'Vendido')}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25 transition cursor-pointer"
                        >
                          <ShoppingBag className="w-3 h-3" />
                          + Vender
                        </button>
                        <button
                          type="button"
                          onClick={() => openOrderModal(p, 'Perda / Falha')}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-500/25 transition cursor-pointer"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          + Falha
                        </button>
                      </div>
                    </div>

                    {/* Histórico Expansível de Pedidos / Personalizações / Falhas */}
                    {orderSummary.count > 0 && (
                      <div className="pt-1 border-t border-slate-200/70 dark:border-slate-800/80">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedOrders((prev) => ({
                              ...prev,
                              [p.id]: !prev[p.id],
                            }))
                          }
                          className="w-full flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-indigo-500 transition cursor-pointer py-0.5"
                        >
                          <span>
                            Histórico de lotes e personalizações ({orderSummary.count})
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {isExpanded && (
                          <div className="mt-2 space-y-2">
                            {orders.map((ord) => {
                              const om = calculateOrderMetrics(ord);
                              const ordBadge =
                                ord.status === 'Vendido'
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : ord.status === 'Perda / Falha'
                                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                    : 'bg-orange-500/15 text-orange-600 dark:text-orange-400';

                              return (
                                <div
                                  key={ord.id}
                                  className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] space-y-1.5"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="space-y-0.5 min-w-0">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span
                                          className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${ordBadge}`}
                                        >
                                          {ord.status}
                                          {ord.status === 'Perda / Falha' && ord.lossPercent
                                            ? ` (${ord.lossPercent}%)`
                                            : ''}
                                        </span>
                                        <span className="font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                                          {ord.quantity}x
                                        </span>
                                        <span className="text-slate-400 tabular-nums">
                                          {formatDateBR(ord.date)}
                                        </span>
                                        {ord.customer && (
                                          <span className="font-semibold text-slate-600 dark:text-slate-300">
                                            • {ord.customer}
                                          </span>
                                        )}
                                      </div>

                                      {ord.customization && (
                                        <div className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-semibold">
                                          <Palette className="w-3 h-3 shrink-0" />
                                          <span>{ord.customization}</span>
                                        </div>
                                      )}

                                      {ord.notes && (
                                        <p className="text-slate-400">{ord.notes}</p>
                                      )}
                                    </div>

                                    <div className="text-right shrink-0 tabular-nums">
                                      {ord.status === 'Vendido' && (
                                        <>
                                          <div className="font-extrabold text-emerald-600 dark:text-emerald-400">
                                            Lucro {formatBRL(om.profit)}
                                          </div>
                                          <div className="text-[10px] text-slate-400">
                                            Venda {formatBRL(om.revenue)}
                                          </div>
                                        </>
                                      )}
                                      {ord.status === 'Em Andamento' && (
                                        <div className="font-bold text-orange-500">
                                          Custo {formatBRL(om.cost)}
                                        </div>
                                      )}
                                      {ord.status === 'Perda / Falha' && (
                                        <div className="font-extrabold text-rose-500">
                                          − {formatBRL(om.cost)}
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                                    {ord.status === 'Em Andamento' && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => openOrderModal(p, 'Vendido', ord)}
                                          className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold hover:bg-emerald-500/25 cursor-pointer"
                                        >
                                          Marcar Vendido
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            openOrderModal(p, 'Perda / Falha', ord)
                                          }
                                          className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 font-bold hover:bg-rose-500/25 cursor-pointer"
                                        >
                                          Falhou
                                        </button>
                                      </>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => onDeleteProjectOrder(p.id, ord.id)}
                                      className="px-2 py-0.5 rounded text-slate-400 hover:text-rose-500 font-semibold cursor-pointer"
                                    >
                                      Remover
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Rodapé de ações */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] text-slate-400 font-medium tabular-nums">
                    {formatBRL(m.profitPerHour)}/h de impressora
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyQuote(p)}
                      title="Copiar orçamento para WhatsApp"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 transition cursor-pointer"
                    >
                      <MessageSquareShare className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Orçamento</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(p.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 transition cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicate(p.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Duplicar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(p.id)}
                      aria-label={`Excluir projeto ${p.name}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Excluir</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal de Registro de Produção / Venda / Personalização / Falha */}
      <ProjectOrderModal
        open={orderModal.open}
        project={orderModal.project}
        initialStatus={orderModal.initialStatus}
        convertingOrder={orderModal.convertingOrder}
        settings={settings}
        onSave={onSaveProjectOrder}
        onClose={() =>
          setOrderModal({
            open: false,
            project: null,
            initialStatus: 'Em Andamento',
            convertingOrder: null,
          })
        }
      />
    </section>
  );
};
