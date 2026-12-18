import { describe, expect, it } from 'vitest';
import {
  buildWhatsAppQuote,
  calculateDashboardSummary,
  calculateFinanceSummary,
  calculateOrderMetrics,
  calculateProjectMetrics,
  getAmortizationPerHour,
  getDepreciationPerHour,
  getFinancialEntryUnitCost,
  getFinancingCostPerHour,
  getMarkupFromPrice,
  getPrinterFinancingCost,
  getPrinterInvoiceValue,
  getPrinterTotalValue,
  getPrinterUsageInsights,
  isFinancialEntryOverdue,
} from '../calculations';
import { getDefaultState, normalizeState } from '../defaults';
import type { FinancialEntry, ProjectOrder } from '../../types';

describe('calculations', () => {
  it('computes printer total value for cash vs installments', () => {
    const state = getDefaultState();
    // Default is 12x R$ 349.90 = 4198.80
    expect(getPrinterTotalValue(state.settings)).toBeCloseTo(4198.8, 2);

    const cashSettings = { ...state.settings, paymentType: 'cash' as const, cashPrice: 3800 };
    expect(getPrinterTotalValue(cashSettings)).toBe(3800);
    expect(getAmortizationPerHour(cashSettings)).toBeCloseTo(3800 / 3000, 4);
  });

  it('computes project costs, margin, and profit accurately with 0% marketplace fee', () => {
    const state = getDefaultState();
    const proj = {
      name: 'Teste Peça',
      category: 'Utilidade',
      qty: 2,
      status: 'Ideia' as const,
      notes: '',
      filaments: [{ filamentId: 'fil_pla', name: 'PLA', pricePerKg: 100, grams: 100 }],
      purgeGrams: 10,
      printHours: 2,
      printMinutes: 0,
      failureRate: 10,
      laborMinutes: 30,
      extras: [{ name: 'Parafusos', value: 5 }],
      marginPercent: 100,
      marketplaceFeePercent: 0,
      finalPriceOverride: null,
    };

    const settings = {
      ...state.settings,
      paymentType: 'cash' as const,
      cashPrice: 3000,
      lifespanHours: 3000, // R$ 1.00/h amort
      maintenancePerHour: 0.5, // R$ 0.50/h maint -> total wear R$ 1.50/h
      watts: 200, // 0.2 kW
      energyPrice: 1.0, // R$ 0.20/h
      laborRate: 40, // 30 min = R$ 20
    };

    const m = calculateProjectMetrics(proj, settings);
    // Filament: (100 + 10)g * 100/1000 = R$ 11.00
    expect(m.filamentCost).toBeCloseTo(11, 4);
    // Energy: 0.2 * 2 * 1.0 = R$ 0.40
    expect(m.energyCost).toBeCloseTo(0.4, 4);
    // Wear: (1.0 + 0.5) * 2 = R$ 3.00
    expect(m.wearCost).toBeCloseTo(3.0, 4);
    // Failure: (11 + 0.4 + 3.0) * 10% = 1.44
    expect(m.failureCost).toBeCloseTo(1.44, 4);
    // Labor: 0.5h * 40 = 20
    expect(m.laborCost).toBeCloseTo(20, 4);
    // Extras: 5
    expect(m.extrasCost).toBe(5);
    // Total Cost = 11 + 0.4 + 3 + 1.44 + 20 + 5 = 40.84
    expect(m.totalCost).toBeCloseTo(40.84, 4);
    expect(m.unitCost).toBeCloseTo(20.42, 4);
    // Margin 100% -> suggestedPrice = 81.68
    expect(m.suggestedPrice).toBeCloseTo(81.68, 4);
    expect(m.profit).toBeCloseTo(40.84, 4);
    expect(m.realMargin).toBeCloseTo(100, 2);
  });

  it('grosses up suggested price to preserve desired margin after marketplace fee', () => {
    const state = getDefaultState();
    const proj = {
      name: 'Venda Shopee',
      category: 'Utilidade',
      qty: 1,
      status: 'Ideia' as const,
      notes: '',
      filaments: [{ filamentId: 'fil_pla', name: 'PLA', pricePerKg: 100, grams: 100 }],
      purgeGrams: 0,
      printHours: 1,
      printMinutes: 0,
      failureRate: 0,
      laborMinutes: 0,
      extras: [],
      marginPercent: 100,
      marketplaceFeePercent: 20,
      finalPriceOverride: null,
    };

    const m = calculateProjectMetrics(proj, state.settings);
    // After 20% fee, profit should still equal 100% of totalCost
    expect(m.marketplaceFeeCost).toBeCloseTo(m.salePrice * 0.2, 4);
    expect(m.profit).toBeCloseTo(m.totalCost, 4);
    expect(m.realMargin).toBeCloseTo(100, 2);
  });

  it('includes fixed per-unit channel fee and sales tax in suggested price and profit', () => {
    const state = getDefaultState();
    const proj = {
      name: 'Chaveiro Shopee',
      category: 'Utilidade',
      qty: 2,
      status: 'Ideia' as const,
      notes: '',
      filaments: [{ filamentId: 'fil_pla', name: 'PLA', pricePerKg: 100, grams: 100 }],
      purgeGrams: 0,
      printHours: 1,
      printMinutes: 0,
      failureRate: 0,
      laborMinutes: 0,
      extras: [],
      marginPercent: 50,
      marketplaceFeePercent: 20,
      marketplaceFixedFee: 4,
      taxPercent: 6,
      finalPriceOverride: null,
    };

    const m = calculateProjectMetrics(proj, state.settings);
    // Preço = (custo × 1,5 + 4 × 2) ÷ (1 − 0,20 − 0,06)
    expect(m.suggestedPrice).toBeCloseTo((m.totalCost * 1.5 + 8) / 0.74, 6);
    expect(m.marketplaceFeeCost).toBeCloseTo(m.salePrice * 0.2 + 8, 6);
    expect(m.taxCost).toBeCloseTo(m.salePrice * 0.06, 6);
    // Lucro preserva o markup de 50% sobre o custo depois de taxas e impostos
    expect(m.profit).toBeCloseTo(m.totalCost * 0.5, 6);
    expect(m.realMargin).toBeCloseTo(50, 4);
    expect(m.priceMargin).toBeCloseTo((m.profit / m.salePrice) * 100, 6);

    // Inverso: o preço sugerido volta ao markup de 50%
    expect(getMarkupFromPrice(m.suggestedPrice, m)).toBeCloseTo(50, 4);
  });

  it('subtracts fixed fees and taxes from sold orders and dashboard cashflow', () => {
    const order: ProjectOrder = {
      id: 'o_tax',
      status: 'Vendido',
      quantity: 2,
      date: '2026-12-10',
      extraCost: 0,
      salePrice: 100,
      marketplaceFeePercent: 10, // R$ 10
      marketplaceFixedFee: 3, // R$ 6
      taxPercent: 5, // R$ 5
      unitCostSnapshot: 20, // R$ 40
      unitWearSnapshot: 2,
      unitHoursSnapshot: 1,
      createdAt: '2026-12-10T00:00:00Z',
    };
    const om = calculateOrderMetrics(order);
    expect(om.marketplaceFeeCost).toBeCloseTo(16, 6);
    expect(om.taxCost).toBeCloseTo(5, 6);
    expect(om.profit).toBeCloseTo(100 - 16 - 5 - 40, 6);

    const state = getDefaultState();
    const summary = calculateDashboardSummary({
      ...state,
      projects: [{ ...state.projects[0], orders: [order] }],
    });
    expect(summary.totalTaxes).toBeCloseTo(5, 6);
    expect(summary.cashflow).toBeCloseTo(100 - 16 - 5 - 40, 6);
  });

  it('splits printer amortization into depreciation (minus residual) and installment interest', () => {
    const state = getDefaultState();
    const settings = {
      ...state.settings,
      paymentType: 'installments' as const,
      cashPrice: 3600,
      installmentsCount: 12,
      installmentValue: 350, // total 4200 -> juros 600
      residualValue: 600,
      lifespanHours: 3000,
      maintenancePerHour: 0,
      expectedHoursPerMonth: 100,
    };
    expect(getPrinterInvoiceValue(settings)).toBe(3600);
    expect(getPrinterFinancingCost(settings)).toBe(600);
    expect(getDepreciationPerHour(settings)).toBeCloseTo(3000 / 3000, 6);
    expect(getFinancingCostPerHour(settings)).toBeCloseTo(600 / 3000, 6);
    expect(getAmortizationPerHour(settings)).toBeCloseTo(1.2, 6);

    const usage = getPrinterUsageInsights(settings);
    expect(usage.lifespanMonths).toBeCloseTo(30, 6);
    expect(usage.monthlyWearRecovered).toBeCloseTo(120, 6);
    expect(usage.installmentPerHour).toBeCloseTo(3.5, 6);
    expect(usage.wearCoversInstallmentPercent).toBeCloseTo((120 / 350) * 100, 6);

    // Sem preço à vista informado, a base da depreciação é o total parcelado
    expect(getPrinterInvoiceValue({ ...settings, cashPrice: 0 })).toBe(4200);
    expect(getPrinterFinancingCost({ ...settings, cashPrice: 0 })).toBe(0);
  });

  it('migrates legacy settings to editable sales channels and tax', () => {
    const legacy = getDefaultState() as unknown as Record<string, unknown>;
    const legacySettings = { ...(legacy.settings as Record<string, unknown>) };
    delete legacySettings.salesChannels;
    delete legacySettings.defaultSalesChannelId;
    delete legacySettings.taxPercent;
    delete legacySettings.residualValue;
    delete legacySettings.expectedHoursPerMonth;
    legacySettings.defaultMarketplaceFee = 20;

    const normalized = normalizeState({ ...legacy, settings: legacySettings });
    expect(normalized.settings.salesChannels.length).toBeGreaterThan(0);
    expect(normalized.settings.defaultSalesChannelId).toBe('ch_shopee');
    expect(normalized.settings.taxPercent).toBe(0);
    expect(normalized.settings.residualValue).toBe(0);
    expect(normalized.settings.expectedHoursPerMonth).toBeGreaterThan(0);
    expect('defaultMarketplaceFee' in normalized.settings).toBe(false);
    expect(normalized.projects[0].taxPercent).toBe(0);
    expect(normalized.projects[0].marketplaceFixedFee).toBe(0);
  });

  it('applies dashboard status rules correctly (Ideia/A Fazer ignored, Em Andamento cost only, Vendido all)', () => {
    const state = getDefaultState();
    const summary = calculateDashboardSummary(state);

    // Default state has: 1 Em Andamento, 1 Vendido, 1 Ideia
    expect(summary.realizedCount).toBe(2);
    expect(summary.soldCount).toBe(1);
    expect(summary.inProgressCount).toBe(1);
    expect(summary.revenue).toBeCloseTo(129.8, 2);
    expect(summary.paybackPercent).toBeGreaterThan(0);
    expect(summary.paybackPercent).toBeLessThan(100);
  });

  it('builds a clean WhatsApp quote string', () => {
    const state = getDefaultState();
    const proj = state.projects[1];
    const m = calculateProjectMetrics(proj, state.settings);
    const quote = buildWhatsAppQuote(proj, m, state.settings.printerName);
    expect(quote).toContain(proj.name);
    expect(quote).toContain('Bambu Lab A1 Combo');
    expect(quote).toContain('Quantidade: 2 unidade(s)');
  });

  it('computes bulk purchase unit cost and financial payables/receivables summary', () => {
    const entries: FinancialEntry[] = [
      {
        id: 'f1',
        type: 'payable',
        description: '10x ESP-32',
        category: 'Estoque / Hardware',
        quantity: 10,
        totalAmount: 320,
        dueDate: '2026-12-01',
        status: 'settled',
        addToInventoryCatalog: true,
        createdAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 'f2',
        type: 'payable',
        description: 'Conta atrasada',
        category: 'Filamentos / Insumos',
        quantity: 1,
        totalAmount: 150,
        dueDate: '2026-12-10',
        status: 'pending',
        createdAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 'f3',
        type: 'receivable',
        description: 'Sinal cliente',
        category: 'Serviço / Venda Avulsa',
        quantity: 1,
        totalAmount: 200,
        dueDate: '2026-12-20',
        status: 'pending',
        createdAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 'f4',
        type: 'receivable',
        description: 'Serviço recebido',
        category: 'Serviço / Venda Avulsa',
        quantity: 1,
        totalAmount: 100,
        dueDate: '2026-12-05',
        status: 'settled',
        createdAt: '2026-12-01T00:00:00Z',
      },
    ];

    expect(getFinancialEntryUnitCost(entries[0])).toBeCloseTo(32, 2);
    expect(isFinancialEntryOverdue(entries[1], '2026-12-15')).toBe(true);
    expect(isFinancialEntryOverdue(entries[0], '2026-12-15')).toBe(false);

    const fin = calculateFinanceSummary(entries, '2026-12-15');
    expect(fin.pendingPayables).toBe(150);
    expect(fin.overduePayables).toBe(150);
    expect(fin.overduePayablesCount).toBe(1);
    expect(fin.pendingReceivables).toBe(200);
    expect(fin.settledPayables).toBe(320);
    expect(fin.settledReceivables).toBe(100);
    expect(fin.netGeneralBalance).toBe(-220);
    expect(fin.projectedPendingBalance).toBe(50);
  });

  it('computes multiple orders with customizations and failure losses in Dashboard summary', () => {
    const state = getDefaultState();
    const baseProj = { ...state.projects[0] };
    const orders: ProjectOrder[] = [
      {
        id: 'o1',
        status: 'Vendido',
        quantity: 2,
        date: '2026-12-10',
        customer: 'João',
        customization: 'Verde Oliva + Nome gravado',
        extraCost: 10,
        salePrice: 200,
        marketplaceFeePercent: 10, // R$ 20 fee
        unitCostSnapshot: 30, // 2 * 30 + 10 = 70 cost
        unitWearSnapshot: 4, // 2 * 4 = 8 wear
        unitHoursSnapshot: 2,
        createdAt: '2026-12-10T00:00:00Z',
      },
      {
        id: 'o2',
        status: 'Em Andamento',
        quantity: 1,
        date: '2026-12-12',
        extraCost: 0,
        salePrice: 100,
        marketplaceFeePercent: 0,
        unitCostSnapshot: 30,
        unitWearSnapshot: 4,
        unitHoursSnapshot: 2,
        createdAt: '2026-12-12T00:00:00Z',
      },
      {
        id: 'o3',
        status: 'Perda / Falha',
        quantity: 1,
        date: '2026-12-13',
        extraCost: 5,
        salePrice: 0,
        marketplaceFeePercent: 0,
        lossPercent: 50, // 30 * 50% + 5 = 20 lost
        notes: 'Spaghetti na metade',
        unitCostSnapshot: 30,
        unitWearSnapshot: 4,
        unitHoursSnapshot: 2,
        createdAt: '2026-12-13T00:00:00Z',
      },
    ];

    const mSold = calculateOrderMetrics(orders[0]);
    expect(mSold.cost).toBe(70);
    expect(mSold.marketplaceFeeCost).toBe(20);
    expect(mSold.profit).toBe(110); // 200 - 20 - 70

    const mLoss = calculateOrderMetrics(orders[2]);
    expect(mLoss.cost).toBe(20);
    expect(mLoss.profit).toBe(-20);

    const summary = calculateDashboardSummary({
      ...state,
      projects: [{ ...baseProj, orders }],
    });
    expect(summary.soldCount).toBe(2);
    expect(summary.inProgressCount).toBe(1);
    expect(summary.lossCount).toBe(1);
    expect(summary.lossCost).toBe(20);
    expect(summary.revenue).toBe(200);
    expect(summary.realizedCost).toBe(70 + 30 + 20); // 120
    expect(summary.netProfit).toBe(110 - 20); // 90 (já descontando a perda)
    expect(summary.cashflow).toBe(200 - 20 - 120); // 60
  });
});
