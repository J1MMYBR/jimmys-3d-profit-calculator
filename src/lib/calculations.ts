import type {
  AppState,
  DashboardSummary,
  FinanceSummary,
  FinancialEntry,
  PrinterSettings,
  Project,
  ProjectMetrics,
} from '../types';

export function formatBRL(val: number): string {
  const num = Number.isFinite(val) ? val : 0;
  return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatDuration(hours: number, minutes: number): string {
  const h = Math.max(0, Math.floor(hours));
  const m = Math.max(0, Math.round(minutes));
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function getPrinterTotalValue(settings: PrinterSettings): number {
  if (settings.paymentType === 'cash') {
    return Math.max(0, Number(settings.cashPrice) || 0);
  }
  return Math.max(
    0,
    (Number(settings.installmentsCount) || 0) * (Number(settings.installmentValue) || 0)
  );
}

export function getAmortizationPerHour(settings: PrinterSettings): number {
  const total = getPrinterTotalValue(settings);
  const life = Math.max(1, Number(settings.lifespanHours) || 3000);
  return total / life;
}

export type ProjectInput = Omit<Project, 'id' | 'createdAt'>;

/**
 * Calcula todos os custos, preço sugerido, taxa de venda, preço final e lucro de um projeto.
 */
export function calculateProjectMetrics(
  proj: ProjectInput,
  settings: PrinterSettings
): ProjectMetrics {
  const qty = Math.max(1, Number(proj.qty) || 1);
  const totalHours = Math.max(
    0,
    (Number(proj.printHours) || 0) + (Number(proj.printMinutes) || 0) / 60
  );

  // 1. Filamentos + Purga
  let filamentCost = 0;
  let totalGrams = 0;
  const filList = Array.isArray(proj.filaments) ? proj.filaments : [];
  for (const f of filList) {
    const g = Math.max(0, Number(f.grams) || 0);
    const p = Math.max(0, Number(f.pricePerKg) || 0);
    filamentCost += (g * p) / 1000;
    totalGrams += g;
  }

  const purgeGrams = Math.max(0, Number(proj.purgeGrams) || 0);
  const basePricePerKg = filList.length > 0 ? Number(filList[0].pricePerKg) || 0 : 110;
  filamentCost += (purgeGrams * basePricePerKg) / 1000;
  totalGrams += purgeGrams;

  // 2. Energia e Desgaste (Amortização + Manutenção fixa/h)
  const energyCost =
    ((Number(settings.watts) || 0) / 1000) * totalHours * (Number(settings.energyPrice) || 0);
  const amortizationCost = getAmortizationPerHour(settings) * totalHours;
  const maintenanceCost = Math.max(0, Number(settings.maintenancePerHour) || 0) * totalHours;
  const wearCost = amortizationCost + maintenanceCost;

  // 3. Taxa de Falhas (incide sobre impressão: filamento + energia + desgaste)
  const failureRate = Math.max(0, Number(proj.failureRate) || 0);
  const failureCost = (filamentCost + energyCost + wearCost) * (failureRate / 100);

  // 4. Mão de Obra
  const laborHours = Math.max(0, Number(proj.laborMinutes) || 0) / 60;
  const laborCost = laborHours * (Number(settings.laborRate) || 0);

  // 5. Hardware / Acessórios / Embalagem
  const extrasCost = (Array.isArray(proj.extras) ? proj.extras : []).reduce(
    (acc, item) => acc + Math.max(0, Number(item.value) || 0),
    0
  );

  const totalCost =
    filamentCost + energyCost + wearCost + failureCost + laborCost + extrasCost;
  const unitCost = totalCost / qty;

  // 6. Precificação com margem desejada + eventual taxa de marketplace/cartão
  const marginPercent = Math.max(0, Number(proj.marginPercent) || 0);
  const marketplaceFeePercent = Math.max(
    0,
    Math.min(90, Number(proj.marketplaceFeePercent) || 0)
  );
  const feeFactor = 1 - marketplaceFeePercent / 100;
  const targetNetPrice = totalCost * (1 + marginPercent / 100);
  const suggestedPrice = feeFactor > 0 ? targetNetPrice / feeFactor : targetNetPrice;

  const hasOverride =
    proj.finalPriceOverride !== null &&
    proj.finalPriceOverride !== undefined &&
    Number(proj.finalPriceOverride) > 0;

  const salePrice = hasOverride ? Number(proj.finalPriceOverride) : suggestedPrice;
  const unitSalePrice = salePrice / qty;

  const marketplaceFeeCost = salePrice * (marketplaceFeePercent / 100);
  const profit = salePrice - marketplaceFeeCost - totalCost;
  const realMargin = totalCost > 0 ? (profit / totalCost) * 100 : 0;
  const profitPerHour = totalHours > 0 ? profit / totalHours : 0;

  return {
    qty,
    totalHours,
    totalGrams,
    filamentCost,
    energyCost,
    amortizationCost,
    maintenanceCost,
    wearCost,
    failureCost,
    laborCost,
    extrasCost,
    totalCost,
    unitCost,
    suggestedPrice,
    salePrice,
    unitSalePrice,
    marketplaceFeePercent,
    marketplaceFeeCost,
    hasOverride,
    profit,
    realMargin,
    profitPerHour,
  };
}

/**
 * Calcula todos os indicadores do Dashboard Financeiro e Payback (ROI).
 * Regras:
 * - 'Ideia' e 'A Fazer': planejamento (não somam nos indicadores financeiros)
 * - 'Em Andamento': soma em Custo Realizado e Capital Empatado
 * - 'Vendido': soma em Custo Realizado, Faturamento, Lucro Líquido e Payback
 */
export function calculateDashboardSummary(state: AppState): DashboardSummary {
  const { settings, projects } = state;

  let realizedCost = 0;
  let realizedCount = 0;
  let inProgressCost = 0;
  let inProgressCount = 0;
  let revenue = 0;
  let soldCount = 0;
  let netProfit = 0;
  let soldCost = 0;
  let soldWearRecovered = 0;
  let totalMarketplaceFees = 0;
  let totalPrintHoursSold = 0;

  for (const p of projects) {
    const m = calculateProjectMetrics(p, settings);
    if (p.status === 'Em Andamento') {
      realizedCost += m.totalCost;
      inProgressCost += m.totalCost;
      realizedCount++;
      inProgressCount++;
    } else if (p.status === 'Vendido') {
      realizedCost += m.totalCost;
      realizedCount++;
      revenue += m.salePrice;
      netProfit += m.profit;
      soldCost += m.totalCost;
      soldWearRecovered += m.wearCost;
      totalMarketplaceFees += m.marketplaceFeeCost;
      totalPrintHoursSold += m.totalHours;
      soldCount++;
    }
  }

  const cashflow = revenue - totalMarketplaceFees - realizedCost;
  const avgMargin = soldCost > 0 ? (netProfit / soldCost) * 100 : 0;
  const printerTotal = getPrinterTotalValue(settings);
  const recovered = Math.max(0, netProfit + soldWearRecovered);
  const paybackPercent =
    printerTotal > 0 ? Math.min(100, (recovered / printerTotal) * 100) : 0;
  const paybackRemaining = Math.max(0, printerTotal - recovered);
  const amortizationPerHour = getAmortizationPerHour(settings);

  const avgProfitPerHour =
    totalPrintHoursSold > 0 ? (netProfit + soldWearRecovered) / totalPrintHoursSold : 0;
  const estimatedHoursToPayback =
    paybackRemaining > 0 && avgProfitPerHour > 0
      ? paybackRemaining / avgProfitPerHour
      : null;

  return {
    realizedCost,
    realizedCount,
    inProgressCost,
    inProgressCount,
    revenue,
    soldCount,
    netProfit,
    soldCost,
    soldWearRecovered,
    totalMarketplaceFees,
    cashflow,
    avgMargin,
    printerTotal,
    recovered,
    paybackPercent,
    paybackRemaining,
    amortizationPerHour,
    totalPrintHoursSold,
    avgProfitPerHour,
    estimatedHoursToPayback,
  };
}

/**
 * Calcula o custo unitário de uma compra/lançamento financeiro (ex: 10x ESP-32 = R$ 320 -> R$ 32/un).
 */
export function getFinancialEntryUnitCost(entry: Pick<FinancialEntry, 'totalAmount' | 'quantity'>): number {
  const qty = Math.max(1, Number(entry.quantity) || 1);
  const total = Math.max(0, Number(entry.totalAmount) || 0);
  return total / qty;
}

/**
 * Verifica se um lançamento pendente está vencido em relação à data de referência (YYYY-MM-DD).
 */
export function isFinancialEntryOverdue(
  entry: Pick<FinancialEntry, 'status' | 'dueDate'>,
  todayISO: string = new Date().toISOString().slice(0, 10)
): boolean {
  if (entry.status !== 'pending' || !entry.dueDate) return false;
  return entry.dueDate < todayISO;
}

/**
 * Consolida os indicadores da seção de Gestão Financeira (Contas a Pagar e a Receber).
 */
export function calculateFinanceSummary(
  entries: FinancialEntry[],
  todayISO: string = new Date().toISOString().slice(0, 10)
): FinanceSummary {
  let pendingPayables = 0;
  let pendingPayablesCount = 0;
  let overduePayables = 0;
  let overduePayablesCount = 0;
  let pendingReceivables = 0;
  let pendingReceivablesCount = 0;
  let settledPayables = 0;
  let settledPayablesCount = 0;
  let settledReceivables = 0;
  let settledReceivablesCount = 0;

  for (const entry of entries) {
    const amount = Math.max(0, Number(entry.totalAmount) || 0);
    if (entry.type === 'payable') {
      if (entry.status === 'pending') {
        pendingPayables += amount;
        pendingPayablesCount++;
        if (isFinancialEntryOverdue(entry, todayISO)) {
          overduePayables += amount;
          overduePayablesCount++;
        }
      } else {
        settledPayables += amount;
        settledPayablesCount++;
      }
    } else {
      if (entry.status === 'pending') {
        pendingReceivables += amount;
        pendingReceivablesCount++;
      } else {
        settledReceivables += amount;
        settledReceivablesCount++;
      }
    }
  }

  const netGeneralBalance = settledReceivables - settledPayables;
  const projectedPendingBalance = pendingReceivables - pendingPayables;

  return {
    pendingPayables,
    pendingPayablesCount,
    overduePayables,
    overduePayablesCount,
    pendingReceivables,
    pendingReceivablesCount,
    settledPayables,
    settledPayablesCount,
    settledReceivables,
    settledReceivablesCount,
    netGeneralBalance,
    projectedPendingBalance,
  };
}

/**
 * Gera um texto pronto para enviar orçamento no WhatsApp/Telegram para o cliente.
 */
export function buildWhatsAppQuote(
  proj: ProjectInput,
  metrics: ProjectMetrics,
  printerName: string
): string {
  const materials = proj.filaments
    .filter((f) => f.grams > 0)
    .map((f) => `${f.name} (${f.grams}g)`)
    .join(', ');

  const lines = [
    `*Orçamento — Impressão 3D*`,
    `Projeto: *${proj.name || 'Peça Personalizada'}*`,
    `Quantidade: ${metrics.qty} unidade(s)`,
    materials ? `Material: ${materials}` : '',
    `Tempo estimado de produção: ${formatDuration(proj.printHours, proj.printMinutes)}`,
    ``,
    `Valor unitário: *${formatBRL(metrics.unitSalePrice)}*`,
    metrics.qty > 1 ? `Valor total do lote: *${formatBRL(metrics.salePrice)}*` : '',
    ``,
    `_Produzido em ${printerName}_`,
  ].filter((line, idx, arr) => {
    if (line !== '') return true;
    return idx > 0 && arr[idx - 1] !== '';
  });

  return lines.join('\n');
}
