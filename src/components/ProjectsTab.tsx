import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Copy,
  Edit3,
  ExternalLink,
  MessageSquareShare,
  Search,
  Trash2,
} from 'lucide-react';
import type { PrinterSettings, Project, ProjectStatus } from '../types';
import { PROJECT_STATUSES } from '../lib/defaults';
import {
  buildWhatsAppQuote,
  calculateProjectMetrics,
  formatBRL,
  formatDuration,
} from '../lib/calculations';
import { getSourceSiteLabel } from '../lib/bomParser';

interface ProjectsTabProps {
  projects: Project[];
  settings: PrinterSettings;
  onChangeStatus: (id: string, status: ProjectStatus) => void;
  onEdit: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onNotify: (message: string, type: 'success' | 'error' | 'info') => void;
}

type SortKey = 'newest' | 'profit' | 'profitPerHour' | 'cost';

const STATUS_STYLES: Record<ProjectStatus, string> = {
  Ideia: 'bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/30',
  'A Fazer': 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
  'Em Andamento': 'bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30',
  Vendido: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
};

export const ProjectsTab: React.FC<ProjectsTabProps> = ({
  projects,
  settings,
  onChangeStatus,
  onEdit,
  onDuplicate,
  onDelete,
  onNotify,
}) => {
  const [filterStatus, setFilterStatus] = useState<'Todos' | ProjectStatus>('Todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('newest');

  const projectsWithMetrics = useMemo(
    () =>
      projects.map((project) => ({
        project,
        metrics: calculateProjectMetrics(project, settings),
      })),
    [projects, settings]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = projectsWithMetrics.filter(({ project }) => {
      const matchStatus = filterStatus === 'Todos' || project.status === filterStatus;
      const matchQuery =
        !q ||
        project.name.toLowerCase().includes(q) ||
        project.category.toLowerCase().includes(q) ||
        (project.notes || '').toLowerCase().includes(q);
      return matchStatus && matchQuery;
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

  const filterOptions: Array<'Todos' | ProjectStatus> = ['Todos', ...PROJECT_STATUSES];

  return (
    <section
      id="panel-projects"
      role="tabpanel"
      aria-labelledby="tab-btn-projects"
      className="space-y-4"
    >
      {/* Barra de Filtros, Busca e Ordenação */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {filterOptions.map((st) => {
            const count =
              st === 'Todos'
                ? projects.length
                : projects.filter((p) => p.status === st).length;
            const active = filterStatus === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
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
              placeholder="Buscar projeto ou categoria..."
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
          <strong className="text-purple-600 dark:text-purple-400">Ideia</strong> &amp;{' '}
          <strong className="text-amber-600 dark:text-amber-400">A Fazer</strong> = apenas
          planejamento
        </span>
        <span aria-hidden="true">•</span>
        <span>
          <strong className="text-orange-600 dark:text-orange-400">Em Andamento</strong> = soma
          no Custo Realizado
        </span>
        <span aria-hidden="true">•</span>
        <span>
          <strong className="text-emerald-600 dark:text-emerald-400">Vendido</strong> = soma em
          Custo, Faturamento, Lucro e Payback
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
          {filtered.map(({ project: p, metrics: m }) => {
            const badgeClass = STATUS_STYLES[p.status] || STATUS_STYLES.Ideia;
            const hasHardware = p.extras && p.extras.length > 0;

            return (
              <article
                key={p.id}
                className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-slate-300 dark:hover:border-slate-700 transition flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {p.category}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                          {p.qty}x • {formatDuration(p.printHours, p.printMinutes)} •{' '}
                          {m.totalGrams.toFixed(0)}g
                        </span>
                        {p.marketplaceFeePercent > 0 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400">
                            Taxa {p.marketplaceFeePercent}%
                          </span>
                        )}
                        {p.sourceUrl && /^https?:\/\//i.test(p.sourceUrl) && (
                          <a
                            href={p.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/25 transition"
                          >
                            <span>{getSourceSiteLabel(p.sourceUrl)}</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </div>
                      <h4 className="text-base font-extrabold leading-snug text-slate-900 dark:text-white truncate">
                        {p.name}
                      </h4>
                    </div>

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

                  {/* Grid financeiro */}
                  <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs tabular-nums">
                    <div>
                      <span className="block text-[10px] uppercase font-semibold text-slate-400">
                        Custo Total
                      </span>
                      <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                        {formatBRL(m.totalCost)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase font-semibold text-slate-400">
                        Preço Venda
                      </span>
                      <span className="font-extrabold text-sm text-indigo-600 dark:text-indigo-400">
                        {formatBRL(m.salePrice)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[10px] uppercase font-semibold text-slate-400">
                        Lucro ({m.realMargin.toFixed(0)}%)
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
    </section>
  );
};
