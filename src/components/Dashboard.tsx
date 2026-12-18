import React from 'react';
import {
  Clock,
  DollarSign,
  TrendingUp,
  Wallet,
  Wrench,
} from 'lucide-react';
import type { DashboardSummary, PrinterSettings } from '../types';
import { formatBRL } from '../lib/calculations';

interface DashboardProps {
  summary: DashboardSummary;
  settings: PrinterSettings;
}

export const Dashboard: React.FC<DashboardProps> = ({ summary, settings }) => {
  const paymentDesc =
    settings.paymentType === 'cash'
      ? `À vista: ${formatBRL(summary.printerTotal)}`
      : `${settings.installmentsCount}x de ${formatBRL(settings.installmentValue)} = ${formatBRL(summary.printerTotal)} (${settings.installmentsPaid || 0}/${settings.installmentsCount} pagas)`;

  const installmentPct =
    settings.paymentType === 'installments' && settings.installmentsCount > 0
      ? Math.min(100, ((settings.installmentsPaid || 0) / settings.installmentsCount) * 100)
      : null;

  return (
    <section aria-label="Dashboard Financeiro" className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI: Custo Realizado */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-slate-300 dark:hover:border-slate-700 transition">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5 text-orange-500" />
              Custo Realizado
            </span>
            <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-orange-500/15 text-orange-700 dark:text-orange-400">
              Andamento + Vendido
            </span>
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {formatBRL(summary.realizedCost)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {summary.realizedCount} registro(s)
            {summary.lossCount > 0
              ? ` • Perdas: ${formatBRL(summary.lossCost)}`
              : ' em andamento/vendido'}
          </p>
        </div>

        {/* KPI: Faturamento */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-slate-300 dark:hover:border-slate-700 transition">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <DollarSign className="w-3.5 h-3.5 text-emerald-500" />
              Faturamento
            </span>
            <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
              Apenas Vendido
            </span>
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatBRL(summary.revenue)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {summary.soldCount} venda(s) concluída(s)
            {summary.totalMarketplaceFees > 0
              ? ` • Taxas: ${formatBRL(summary.totalMarketplaceFees)}`
              : ''}
            {summary.totalTaxes > 0 ? ` • Impostos: ${formatBRL(summary.totalTaxes)}` : ''}
          </p>
        </div>

        {/* KPI: Lucro Líquido */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-slate-300 dark:hover:border-slate-700 transition">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-indigo-500" />
              Lucro Líquido
            </span>
            <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-400">
              Apenas Vendido
            </span>
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-indigo-600 dark:text-indigo-400">
            {formatBRL(summary.netProfit)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Margem real: {summary.avgMargin.toFixed(1)}%
            {summary.lossCount > 0
              ? ` (já desconta ${summary.lossCount} perda(s))`
              : ''}
          </p>
        </div>

        {/* KPI: Saldo de Caixa */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-slate-300 dark:hover:border-slate-700 transition">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-cyan-500" />
              Saldo de Caixa
            </span>
            <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-cyan-500/15 text-cyan-700 dark:text-cyan-400">
              Vendas − Custos
            </span>
          </div>
          <div
            className={`text-2xl font-extrabold tabular-nums ${
              summary.cashflow >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatBRL(summary.cashflow)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Capital empatado (Andamento): {formatBRL(summary.inProgressCost)}
          </p>
        </div>
      </div>

      {/* Barra de Payback da Impressora (ROI) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
              Payback da Impressora (ROI)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {settings.printerName} • {paymentDesc}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <span className="text-lg font-extrabold tabular-nums text-indigo-600 dark:text-indigo-400">
              {summary.paybackPercent.toFixed(1)}%
            </span>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {summary.paybackRemaining > 0
                ? `Faltam ${formatBRL(summary.paybackRemaining)} para se pagar`
                : 'Impressora 100% paga!'}
            </p>
          </div>
        </div>

        <div
          className="w-full h-3 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden"
          role="progressbar"
          aria-valuenow={Number(summary.paybackPercent.toFixed(1))}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progresso de payback da impressora"
        >
          <div
            className="h-full bg-gradient-to-r from-indigo-500 via-cyan-500 to-emerald-500 rounded-full transition-all duration-500"
            style={{ width: `${summary.paybackPercent}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 mt-2.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          <span>
            Recuperado (Lucro + Amortização de vendas):{' '}
            <strong className="text-slate-700 dark:text-slate-200">
              {formatBRL(summary.recovered)}
            </strong>
          </span>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {summary.estimatedHoursToPayback !== null && (
              <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-medium">
                <Clock className="w-3.5 h-3.5" />
                ~{Math.ceil(summary.estimatedHoursToPayback)}h de impressão p/ quitar no ritmo atual
              </span>
            )}
            {installmentPct !== null && (
              <span>
                Parcelas pagas: <strong>{installmentPct.toFixed(0)}%</strong>
              </span>
            )}
            <span>
              Desgaste: <strong>{formatBRL(summary.amortizationPerHour)}/h</strong>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
