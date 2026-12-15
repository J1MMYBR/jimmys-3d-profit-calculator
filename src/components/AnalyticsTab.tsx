import React, { useMemo } from 'react';
import { Award, BarChart3, Clock, Layers } from 'lucide-react';
import type { PrinterSettings, Project } from '../types';
import { calculateProjectMetrics, formatBRL } from '../lib/calculations';

interface AnalyticsTabProps {
  projects: Project[];
  settings: PrinterSettings;
}

export const AnalyticsTab: React.FC<AnalyticsTabProps> = ({ projects, settings }) => {
  const analytics = useMemo(() => {
    const items = projects.map((p) => ({
      project: p,
      metrics: calculateProjectMetrics(p, settings),
    }));

    // Por categoria
    const byCategoryMap = new Map<
      string,
      { category: string; count: number; cost: number; revenue: number; profit: number }
    >();

    // Consumo por material
    const byMaterialMap = new Map<string, { name: string; grams: number; cost: number }>();

    let totalHoursAll = 0;
    let totalGramsAll = 0;

    for (const { project, metrics } of items) {
      totalHoursAll += metrics.totalHours;
      totalGramsAll += metrics.totalGrams;

      const catEntry = byCategoryMap.get(project.category) || {
        category: project.category,
        count: 0,
        cost: 0,
        revenue: 0,
        profit: 0,
      };
      catEntry.count += 1;
      catEntry.cost += metrics.totalCost;
      catEntry.revenue += metrics.salePrice;
      catEntry.profit += metrics.profit;
      byCategoryMap.set(project.category, catEntry);

      for (const f of project.filaments) {
        const key = f.name || 'PLA';
        const mat = byMaterialMap.get(key) || { name: key, grams: 0, cost: 0 };
        mat.grams += Number(f.grams) || 0;
        mat.cost += ((Number(f.grams) || 0) * (Number(f.pricePerKg) || 0)) / 1000;
        byMaterialMap.set(key, mat);
      }
    }

    const byCategory = Array.from(byCategoryMap.values()).sort(
      (a, b) => b.profit - a.profit
    );
    const byMaterial = Array.from(byMaterialMap.values()).sort(
      (a, b) => b.grams - a.grams
    );
    const topByProfitHour = [...items]
      .filter((x) => x.metrics.totalHours > 0)
      .sort((a, b) => b.metrics.profitPerHour - a.metrics.profitPerHour)
      .slice(0, 6);

    const maxCategoryRev = Math.max(1, ...byCategory.map((c) => c.revenue));
    const maxMaterialGrams = Math.max(1, ...byMaterial.map((m) => m.grams));

    return {
      byCategory,
      byMaterial,
      topByProfitHour,
      maxCategoryRev,
      maxMaterialGrams,
      totalHoursAll,
      totalGramsAll,
    };
  }, [projects, settings]);

  return (
    <section
      id="panel-analytics"
      role="tabpanel"
      aria-labelledby="tab-btn-analytics"
      className="space-y-6"
    >
      {/* Resumo de Produção */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
            <Clock className="w-4 h-4 text-indigo-500" />
            Horas Totais Projetadas
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {analytics.totalHoursAll.toFixed(1)}h
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Soma de todos os {projects.length} projetos cadastrados
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
            <Layers className="w-4 h-4 text-cyan-500" />
            Filamento Total Mapeado
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {(analytics.totalGramsAll / 1000).toFixed(2)} kg
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {analytics.totalGramsAll.toFixed(0)}g incluindo purga/suportes
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
            <Award className="w-4 h-4 text-emerald-500" />
            Melhor Lucro / Hora
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
            {analytics.topByProfitHour[0]
              ? `${formatBRL(analytics.topByProfitHour[0].metrics.profitPerHour)}/h`
              : 'R$ 0,00/h'}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
            {analytics.topByProfitHour[0]?.project.name || 'Nenhum projeto cadastrado'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Ranking de Rentabilidade por Hora */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <Award className="w-4 h-4 text-emerald-500" />
              Ranking de Rentabilidade (Lucro / Hora de Impressora)
            </h3>
            <span className="text-xs text-slate-400">Top projetos</span>
          </div>

          {analytics.topByProfitHour.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              Cadastre projetos com tempo de impressão para visualizar o ranking.
            </p>
          ) : (
            <div className="space-y-3">
              {analytics.topByProfitHour.map(({ project, metrics }, idx) => {
                const maxVal = Math.max(
                  1,
                  analytics.topByProfitHour[0].metrics.profitPerHour
                );
                const pct = Math.max(
                  4,
                  Math.min(100, (metrics.profitPerHour / maxVal) * 100)
                );
                return (
                  <div key={project.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold flex items-center justify-center shrink-0 tabular-nums">
                          {idx + 1}
                        </span>
                        <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                          {project.name}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                          {project.status}
                        </span>
                      </div>
                      <span className="font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                        {formatBRL(metrics.profitPerHour)}/h
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Consumo por Material + Desempenho por Categoria */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <h3 className="text-base font-extrabold flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <BarChart3 className="w-4 h-4 text-indigo-500" />
              Potencial por Categoria
            </h3>

            {analytics.byCategory.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">Sem dados ainda.</p>
            ) : (
              <div className="space-y-3.5">
                {analytics.byCategory.map((cat) => {
                  const revPct = (cat.revenue / analytics.maxCategoryRev) * 100;
                  const costPct = (cat.cost / analytics.maxCategoryRev) * 100;
                  return (
                    <div key={cat.category} className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-700 dark:text-slate-200 truncate">
                          {cat.category} ({cat.count})
                        </span>
                        <span className="font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                          Lucro {formatBRL(cat.profit)}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-indigo-500 rounded-full"
                            style={{ width: `${Math.max(3, revPct)}%` }}
                            title={`Venda: ${formatBRL(cat.revenue)}`}
                          />
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-orange-400 rounded-full"
                            style={{ width: `${Math.max(2, costPct)}%` }}
                            title={`Custo: ${formatBRL(cat.cost)}`}
                          />
                        </div>
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                        <span>Custo: {formatBRL(cat.cost)}</span>
                        <span>Venda: {formatBRL(cat.revenue)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <h3 className="text-base font-extrabold flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <Layers className="w-4 h-4 text-cyan-500" />
              Consumo por Filamento
            </h3>

            {analytics.byMaterial.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">Sem dados ainda.</p>
            ) : (
              <div className="space-y-2.5">
                {analytics.byMaterial.map((mat) => {
                  const pct = (mat.grams / analytics.maxMaterialGrams) * 100;
                  return (
                    <div key={mat.name} className="space-y-1 text-xs tabular-nums">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-700 dark:text-slate-200">
                          {mat.name}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          <strong>{mat.grams.toFixed(0)}g</strong> ({formatBRL(mat.cost)})
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-cyan-500 rounded-full"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
