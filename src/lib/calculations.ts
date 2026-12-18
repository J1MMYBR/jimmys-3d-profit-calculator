import type {
  AppState,
  DashboardSummary,
  FinanceSummary,
  FinancialEntry,
  PrinterSettings,
  Project,
  ProjectMetrics,
  ProjectOrder,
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

/**
 * Valor de nota (preço à vista) da impressora: base da depreciação.
 * No parcelado, se o preço à vista não for informado (ou for maior que o total parcelado),
 * usa o total parcelado.
 */
export function getPrinterInvoiceValue(settings: PrinterSettings): number {
  const total = getPrinterTotalValue(settings);
  if (settings.paymentType === 'cash') return total;
  const cash = Math.max(0, Number(settings.cashPrice) || 0);
  return cash > 0 ? Math.min(cash, total) : total;
}

/** Juros do parcelamento (total parcelado − preço à vista): custo financeiro, não desgaste. */
export function getPrinterFinancingCost(settings: PrinterSettings): number {
  if (settings.paymentType === 'cash') return 0;
  return Math.max(0, getPrinterTotalValue(settings) - getPrinterInvoiceValue(settings));
}

function getLifespanHours(settings: PrinterSettings): number {
  return Math.max(1, Number(settings.lifespanHours) || 3000);
}

/** Depreciação por hora: (valor de nota − valor residual) ÷ vida útil. */
export function getDepreciationPerHour(settings: PrinterSettings): number {
  const residual = Math.max(0, Number(settings.residualValue) || 0);
  const base = Math.max(0, getPrinterInvoiceValue(settings) - residual);
  return base / getLifespanHours(settings);
}

/** Juros do parcelamento diluídos na vida útil (R$/h). */
export function getFinancingCostPerHour(settings: PrinterSettings): number {
  return getPrinterFinancingCost(settings) / getLifespanHours(settings);
}

/** Amortização total da máquina por hora = depreciação + juros do parcelamento. */
export function getAmortizationPerHour(settings: PrinterSettings): number {
  return getDepreciationPerHour(settings) + getFinancingCostPerHour(settings);
}

export interface PrinterUsageInsights {
  expectedHoursPerMonth: number;
  /** Meses até consumir a vida útil no ritmo esperado */
  lifespanMonths: number | null;
  /** Desgaste (amortização + manutenção) recuperado por mês no ritmo esperado */
  monthlyWearRecovered: number;
  /** Valor da parcela mensal (0 se à vista) */
  installmentValue: number;
  /** Quanto cada hora impressa precisa gerar de caixa para pagar a parcela */
  installmentPerHour: number | null;
  /** % da parcela coberta apenas pelo desgaste recuperado */
  wearCoversInstallmentPercent: number | null;
}

/** Projeções de uso da impressora com base nas horas esperadas por mês. */
export function getPrinterUsageInsights(settings: PrinterSettings): PrinterUsageInsights {
  const hours = Math.max(0, Number(settings.expectedHoursPerMonth) || 0);
  const maintenance = Math.max(0, Number(settings.maintenancePerHour) || 0);
  const monthlyWearRecovered = (getAmortizationPerHour(settings) + maintenance) * hours;
  const installmentValue =
    settings.paymentType === 'installments'
      ? Math.max(0, Number(settings.installmentValue) || 0)
      : 0;
  return {
    expectedHoursPerMonth: hours,
    lifespanMonths: hours > 0 ? getLifespanHours(settings) / hours : null,
    monthlyWearRecovered,
    installmentValue,
    installmentPerHour: installmentValue > 0 && hours > 0 ? installmentValue / hours : null,
    wearCoversInstallmentPercent:
      installmentValue > 0 ? (monthlyWearRecovered / installmentValue) * 100 : null,
  };
}

/** Limita taxas percentuais (canal + imposto) para manter o denominador do preço positivo. */
function getPricingDenominator(feePercent: number, taxPercent: number): number {
  return Math.max(0.05, 1 - (feePercent + taxPercent) / 100);
}

function clampFeePercent(value: unknown): number {
  return Math.max(0, Math.min(90, Number(value) || 0));
}

function clampTaxPercent(value: unknown): number {
  return Math.max(0, Math.min(50, Number(value) || 0));
}

function clampMoney(value: unknown): number {
  return Math.max(0, Number(value) || 0);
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

  // 6. Precificação: markup desejado + taxas do canal (% e fixa/un) + imposto (%)
  //    Preço = (Custo × (1 + markup) + Tarifas Fixas) ÷ (1 − Taxa% − Imposto%)
  const marginPercent = Math.max(0, Number(proj.marginPercent) || 0);
  const marketplaceFeePercent = clampFeePercent(proj.marketplaceFeePercent);
  const marketplaceFixedFee = clampMoney(proj.marketplaceFixedFee);
  const taxPercent = clampTaxPercent(proj.taxPercent);
  const fixedFeesTotal = marketplaceFixedFee * qty;
  const targetNetPrice = totalCost * (1 + marginPercent / 100);
  const suggestedPrice =
    (targetNetPrice + fixedFeesTotal) /
    getPricingDenominator(marketplaceFeePercent, taxPercent);

  const hasOverride =
    proj.finalPriceOverride !== null &&
    proj.finalPriceOverride !== undefined &&
    Number(proj.finalPriceOverride) > 0;

  const salePrice = hasOverride ? Number(proj.finalPriceOverride) : suggestedPrice;
  const unitSalePrice = salePrice / qty;

  const marketplaceFeeCost = salePrice * (marketplaceFeePercent / 100) + fixedFeesTotal;
  const taxCost = salePrice * (taxPercent / 100);
  const profit = salePrice - marketplaceFeeCost - taxCost - totalCost;
  const realMargin = totalCost > 0 ? (profit / totalCost) * 100 : 0;
  const priceMargin = salePrice > 0 ? (profit / salePrice) * 100 : 0;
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
    marketplaceFixedFee,
    marketplaceFeeCost,
    taxPercent,
    taxCost,
    hasOverride,
    profit,
    realMargin,
    priceMargin,
    profitPerHour,
  };
}

/**
 * Inverso do preço: dado um preço final, calcula o markup sobre o custo que ele representa
 * depois de descontar taxas do canal (% e fixas) e imposto.
 */
export function getMarkupFromPrice(
  price: number,
  metrics: Pick<
    ProjectMetrics,
    'totalCost' | 'qty' | 'marketplaceFeePercent' | 'marketplaceFixedFee' | 'taxPercent'
  >
): number {
  if (!(price > 0) || !(metrics.totalCost > 0)) return 0;
  const net =
    price * (1 - (metrics.marketplaceFeePercent + metrics.taxPercent) / 100) -
    metrics.marketplaceFixedFee * metrics.qty;
  return ((net - metrics.totalCost) / metrics.totalCost) * 100;
}

export interface ProjectOrderMetrics {
  cost: number;
  revenue: number;
  marketplaceFeeCost: number;
  taxCost: number;
  profit: number;
  wearRecovered: number;
  hours: number;
}

/**
 * Calcula custo, receita, lucro/prejuízo e amortização de uma execução/pedido individual do projeto.
 */
export function calculateOrderMetrics(order: ProjectOrder): ProjectOrderMetrics {
  const qty = Math.max(1, Number(order.quantity) || 1);
  const unitCost = Math.max(0, Number(order.unitCostSnapshot) || 0);
  const unitWear = Math.max(0, Number(order.unitWearSnapshot) || 0);
  const unitHours = Math.max(0, Number(order.unitHoursSnapshot) || 0);
  const extraCost = Math.max(0, Number(order.extraCost) || 0);

  if (order.status === 'Perda / Falha') {
    const lossFactor = Math.max(1, Math.min(100, Number(order.lossPercent ?? 100))) / 100;
    const lostCost = unitCost * qty * lossFactor + extraCost;
    return {
      cost: lostCost,
      revenue: 0,
      marketplaceFeeCost: 0,
      taxCost: 0,
      profit: -lostCost,
      wearRecovered: 0,
      hours: unitHours * qty * lossFactor,
    };
  }

  const totalCost = unitCost * qty + extraCost;

  if (order.status === 'Em Andamento') {
    return {
      cost: totalCost,
      revenue: 0,
      marketplaceFeeCost: 0,
      taxCost: 0,
      profit: 0,
      wearRecovered: 0,
      hours: unitHours * qty,
    };
  }

  // 'Vendido'
  const revenue = clampMoney(order.salePrice);
  const feePct = clampFeePercent(order.marketplaceFeePercent);
  const marketplaceFeeCost =
    revenue * (feePct / 100) + clampMoney(order.marketplaceFixedFee) * qty;
  const taxCost = revenue * (clampTaxPercent(order.taxPercent) / 100);
  const profit = revenue - marketplaceFeeCost - taxCost - totalCost;

  return {
    cost: totalCost,
    revenue,
    marketplaceFeeCost,
    taxCost,
    profit,
    wearRecovered: unitWear * qty,
    hours: unitHours * qty,
  };
}

/**
 * Calcula todos os indicadores do Dashboard Financeiro e Payback (ROI).
 * Regras:
 * - Quando o projeto possui execuções/pedidos (`orders[]`), agrega cada execução individualmente
 *   (suportando múltiplas produções, personalizações, vendas e perdas/falhas ao mesmo tempo).
 * - Quando o projeto NÃO possui `orders[]` (modo clássico/legado), usa o `status` direto do projeto:
 *   - 'Ideia' e 'A Fazer': planejamento (não somam)
 *   - 'Em Andamento': soma em Custo Realizado e Capital Empatado
 *   - 'Vendido': soma em Custo Realizado, Faturamento, Lucro Líquido e Payback
 */
export function calculateDashboardSummary(state: AppState): DashboardSummary {
  const { settings, projects } = state;

  let realizedCost = 0;
  let realizedCount = 0;
  let inProgressCost = 0;
  let inProgressCount = 0;
  let lossCost = 0;
  let lossCount = 0;
  let revenue = 0;
  let soldCount = 0;
  let netProfit = 0;
  let soldCost = 0;
  let soldWearRecovered = 0;
  let totalMarketplaceFees = 0;
  let totalTaxes = 0;
  let totalPrintHoursSold = 0;

  for (const p of projects) {
    if (Array.isArray(p.orders) && p.orders.length > 0) {
      for (const order of p.orders) {
        const om = calculateOrderMetrics(order);
        if (order.status === 'Em Andamento') {
          realizedCost += om.cost;
          inProgressCost += om.cost;
          inProgressCount += order.quantity;
          realizedCount++;
        } else if (order.status === 'Vendido') {
          realizedCost += om.cost;
          realizedCount++;
          revenue += om.revenue;
          netProfit += om.profit;
          soldCost += om.cost;
          soldWearRecovered += om.wearRecovered;
          totalMarketplaceFees += om.marketplaceFeeCost;
          totalTaxes += om.taxCost;
          totalPrintHoursSold += om.hours;
          soldCount += order.quantity;
        } else if (order.status === 'Perda / Falha') {
          realizedCost += om.cost;
          lossCost += om.cost;
          lossCount += order.quantity;
          netProfit -= om.cost;
          realizedCount++;
        }
      }
      continue;
    }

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
      totalTaxes += m.taxCost;
      totalPrintHoursSold += m.totalHours;
      soldCount++;
    }
  }

  const cashflow = revenue - totalMarketplaceFees - totalTaxes - realizedCost;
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
    lossCost,
    lossCount,
    revenue,
    soldCount,
    netProfit,
    soldCost,
    soldWearRecovered,
    totalMarketplaceFees,
    totalTaxes,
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
