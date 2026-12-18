import type {
  AppState,
  FinancialCategory,
  FinancialEntry,
  Project,
  ProjectCategory,
  ProjectOrder,
  ProjectOrderStatus,
  ProjectStatus,
  SalesChannel,
} from '../types';

export const PROJECT_STATUSES: ProjectStatus[] = [
  'Ideia',
  'A Fazer',
  'Em Andamento',
  'Vendido',
];

export const PROJECT_CATEGORIES: ProjectCategory[] = [
  'Impressão Pura / Decoração',
  'Utilidade',
  'Protótipo Hardware + Software',
];

export const FINANCIAL_CATEGORIES: FinancialCategory[] = [
  'Estoque / Hardware',
  'Filamentos / Insumos',
  'Equipamento / Parcela',
  'Ferramentas / Manutenção',
  'Frete / Embalagem',
  'Serviço / Venda Avulsa',
  'Outros',
];

export const INVENTORY_DEFAULT_CATEGORIES: string[] = [
  'Estoque / Hardware',
  'Frete / Embalagem',
];

function toISODateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

/**
 * Canais de venda padrão (valores de referência, editáveis em Configurações).
 * As tabelas de comissão e tarifa fixa dos marketplaces mudam com frequência: confira as atuais.
 */
export const DEFAULT_SALES_CHANNELS: SalesChannel[] = [
  { id: 'ch_direto', name: 'Direto / Pix', feePercent: 0, fixedFee: 0 },
  { id: 'ch_cartao', name: 'Cartão', feePercent: 4.5, fixedFee: 0 },
  { id: 'ch_mercadolivre', name: 'Mercado Livre', feePercent: 16, fixedFee: 6 },
  { id: 'ch_shopee', name: 'Shopee', feePercent: 20, fixedFee: 4 },
];

export function normalizeSalesChannels(raw: unknown): SalesChannel[] {
  if (!Array.isArray(raw)) return DEFAULT_SALES_CHANNELS.map((c) => ({ ...c }));
  return raw
    .filter((c): c is Partial<SalesChannel> => !!c && typeof c === 'object')
    .map((c, idx) => ({
      id: typeof c.id === 'string' && c.id ? c.id : `ch_${idx}_${Date.now()}`,
      name: typeof c.name === 'string' ? c.name : 'Canal',
      feePercent: Math.max(0, Math.min(90, Number(c.feePercent) || 0)),
      fixedFee: Math.max(0, Number(c.fixedFee) || 0),
    }));
}

export const MARGIN_PRESETS = [50, 100, 150, 200];

export function getDefaultState(): AppState {
  return {
    settings: {
      printerName: 'Bambu Lab A1 Combo',
      paymentType: 'installments',
      cashPrice: 3800,
      installmentsCount: 12,
      installmentValue: 349.9,
      installmentsPaid: 2,
      residualValue: 0,
      expectedHoursPerMonth: 60,
      lifespanHours: 3000,
      watts: 150,
      energyPrice: 0.95,
      defaultFailureRate: 10,
      laborRate: 30.0,
      maintenancePerHour: 0.5,
      taxPercent: 0,
      salesChannels: DEFAULT_SALES_CHANNELS.map((c) => ({ ...c })),
      defaultSalesChannelId: 'ch_direto',
    },
    filaments: [
      { id: 'fil_pla', name: 'PLA', type: 'PLA', color: '#6366f1', pricePerKg: 110 },
      { id: 'fil_petg', name: 'PETG', type: 'PETG', color: '#0ea5e9', pricePerKg: 120 },
      { id: 'fil_abs', name: 'ABS', type: 'ABS', color: '#f59e0b', pricePerKg: 115 },
      { id: 'fil_asa', name: 'ASA', type: 'ASA', color: '#ef4444', pricePerKg: 160 },
      { id: 'fil_tpu', name: 'TPU', type: 'TPU', color: '#10b981', pricePerKg: 150 },
    ],
    projects: [
      {
        id: 'proj_demo_1',
        name: 'Case ESP32-S3 com Insertos M3',
        category: 'Protótipo Hardware + Software',
        qty: 1,
        status: 'Em Andamento',
        notes: 'PETG Preto, 3 paredes, 4x insertos térmicos M3 e abertura USB-C.',
        filaments: [{ filamentId: 'fil_petg', name: 'PETG', pricePerKg: 120, grams: 68, color: '#0ea5e9' }],
        purgeGrams: 5,
        printHours: 3,
        printMinutes: 15,
        failureRate: 10,
        laborMinutes: 45,
        extras: [
          { name: 'Placa ESP32-S3 DevKit', value: 42.0 },
          { name: '4x Insertos M3 + Parafusos', value: 6.5 },
        ],
        marginPercent: 80,
        marketplaceFeePercent: 0,
        finalPriceOverride: 159.9,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'proj_demo_2',
        name: 'Suporte de Headset Minimalista',
        category: 'Utilidade',
        qty: 2,
        status: 'Vendido',
        notes: 'Lote com 2 unidades em PLA Fosco na mesma mesa para otimizar tempo.',
        filaments: [{ filamentId: 'fil_pla', name: 'PLA', pricePerKg: 110, grams: 240, color: '#6366f1' }],
        purgeGrams: 10,
        printHours: 5,
        printMinutes: 40,
        failureRate: 10,
        laborMinutes: 15,
        extras: [{ name: 'Embalagem + Pés de Silicone', value: 8.0 }],
        marginPercent: 120,
        marketplaceFeePercent: 0,
        finalPriceOverride: 129.8,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'proj_demo_3',
        name: 'Luminária Geométrica com Fita LED',
        category: 'Impressão Pura / Decoração',
        qty: 1,
        status: 'Ideia',
        notes: 'Usar PLA Branco na cúpula (parede fina difusora) e base em PLA Preto.',
        filaments: [
          { filamentId: 'fil_pla', name: 'PLA', pricePerKg: 110, grams: 180, color: '#e2e8f0' },
          { filamentId: 'fil_pla', name: 'PLA', pricePerKg: 110, grams: 60, color: '#1e293b' },
        ],
        purgeGrams: 18,
        printHours: 7,
        printMinutes: 0,
        failureRate: 10,
        laborMinutes: 30,
        extras: [{ name: 'Fita LED 5V USB + Interruptor', value: 18.0 }],
        marginPercent: 100,
        marketplaceFeePercent: 0,
        finalPriceOverride: null,
        createdAt: new Date().toISOString(),
      },
    ],
    financialEntries: [
      {
        id: 'fin_demo_1',
        type: 'payable',
        description: 'ESP-32 DevKit (Lote Estoque)',
        category: 'Estoque / Hardware',
        quantity: 10,
        totalAmount: 320.0,
        dueDate: toISODateOffset(-3),
        status: 'settled',
        settledAt: toISODateOffset(-3),
        notes: 'Compra em lote — custo unitário de R$ 32,00 para uso nos projetos.',
        addToInventoryCatalog: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'fin_demo_2',
        type: 'payable',
        description: 'Insertos Térmicos M3 (Pacote 100un)',
        category: 'Estoque / Hardware',
        quantity: 100,
        totalAmount: 45.0,
        dueDate: toISODateOffset(-1),
        status: 'settled',
        settledAt: toISODateOffset(-1),
        notes: 'R$ 0,45 por inserto M3.',
        addToInventoryCatalog: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'fin_demo_3',
        type: 'payable',
        description: 'Parcela 3/12 — Bambu Lab A1 Combo',
        category: 'Equipamento / Parcela',
        quantity: 1,
        totalAmount: 349.9,
        dueDate: toISODateOffset(7),
        status: 'pending',
        settledAt: null,
        notes: 'Fatura do cartão de crédito.',
        addToInventoryCatalog: false,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'fin_demo_4',
        type: 'receivable',
        description: 'Sinal 50% — Protótipo Case Sensor IoT',
        category: 'Serviço / Venda Avulsa',
        quantity: 1,
        totalAmount: 180.0,
        dueDate: toISODateOffset(3),
        status: 'pending',
        settledAt: null,
        notes: 'Cliente combinou pagamento via Pix na aprovação da 1ª peça.',
        addToInventoryCatalog: false,
        createdAt: new Date().toISOString(),
      },
    ],
  };
}

/**
 * Normaliza um estado carregado (de localStorage ou JSON importado),
 * mantendo 100% de compatibilidade com a versão v1 HTML.
 */
export function normalizeState(raw: unknown): AppState {
  const defaults = getDefaultState();
  if (!raw || typeof raw !== 'object') return defaults;

  const candidate = raw as Partial<AppState>;
  if (!candidate.settings || !Array.isArray(candidate.filaments) || !Array.isArray(candidate.projects)) {
    return defaults;
  }

  // `defaultMarketplaceFee` é o campo legado (v1/v2) substituído pelo canal de venda padrão
  const { defaultMarketplaceFee: legacyDefaultFee, ...rawSettings } =
    candidate.settings as Partial<AppState['settings']> & { defaultMarketplaceFee?: number };
  const salesChannels = normalizeSalesChannels(rawSettings.salesChannels);
  const legacyChannel = salesChannels.find(
    (c) => c.feePercent === (Number(legacyDefaultFee) || 0)
  );
  const defaultSalesChannelId =
    typeof rawSettings.defaultSalesChannelId === 'string' &&
    salesChannels.some((c) => c.id === rawSettings.defaultSalesChannelId)
      ? rawSettings.defaultSalesChannelId
      : (legacyChannel ?? salesChannels[0])?.id ?? '';

  const settings = {
    ...defaults.settings,
    ...rawSettings,
    maintenancePerHour: Number(rawSettings.maintenancePerHour ?? 0.5),
    residualValue: Math.max(0, Number(rawSettings.residualValue ?? 0) || 0),
    expectedHoursPerMonth: Math.max(
      0,
      Number(rawSettings.expectedHoursPerMonth ?? defaults.settings.expectedHoursPerMonth) || 0
    ),
    taxPercent: Math.max(0, Math.min(50, Number(rawSettings.taxPercent ?? 0) || 0)),
    salesChannels,
    defaultSalesChannelId,
  };

  const filaments =
    candidate.filaments.length > 0
      ? candidate.filaments.map((f, idx) => ({
          id: f.id || `fil_${idx}_${Date.now()}`,
          name: f.name || 'Filamento',
          type: f.type || f.name?.split(/\s+/)[0] || 'PLA',
          color: f.color || defaults.filaments[idx % defaults.filaments.length]?.color || '#6366f1',
          pricePerKg: Math.max(0, Number(f.pricePerKg) || 0),
        }))
      : defaults.filaments;

  const projects: Project[] = candidate.projects.map((p, idx) => ({
    id: p.id || `proj_${idx}_${Date.now()}`,
    name: p.name || 'Projeto sem nome',
    category: p.category || 'Utilidade',
    qty: Math.max(1, Number(p.qty) || 1),
    status: PROJECT_STATUSES.includes(p.status as ProjectStatus) ? (p.status as ProjectStatus) : 'Ideia',
    notes: p.notes || '',
    thumbnailDataUrl: typeof p.thumbnailDataUrl === 'string' ? p.thumbnailDataUrl : undefined,
    filaments: Array.isArray(p.filaments) && p.filaments.length > 0
      ? p.filaments.map((pf) => ({
          filamentId: pf.filamentId || filaments[0].id,
          name: pf.name || 'PLA',
          pricePerKg: Math.max(0, Number(pf.pricePerKg) || 0),
          grams: Math.max(0, Number(pf.grams) || 0),
          color: pf.color,
        }))
      : [{ filamentId: filaments[0].id, name: filaments[0].name, pricePerKg: filaments[0].pricePerKg, grams: 50 }],
    purgeGrams: Math.max(0, Number(p.purgeGrams) || 0),
    printHours: Math.max(0, Number(p.printHours) || 0),
    printMinutes: Math.max(0, Number(p.printMinutes) || 0),
    failureRate: Math.max(0, Number(p.failureRate ?? settings.defaultFailureRate) || 0),
    laborMinutes: Math.max(0, Number(p.laborMinutes) || 0),
    extras: Array.isArray(p.extras)
      ? p.extras.map((e) => ({
          name: e.name || '',
          value: Math.max(0, Number(e.value) || 0),
        }))
      : [],
    marginPercent: Math.max(0, Number(p.marginPercent ?? 100) || 0),
    marketplaceFeePercent: Math.max(0, Math.min(90, Number(p.marketplaceFeePercent ?? 0) || 0)),
    marketplaceFixedFee: Math.max(0, Number(p.marketplaceFixedFee ?? 0) || 0),
    taxPercent: Math.max(0, Math.min(50, Number(p.taxPercent ?? 0) || 0)),
    finalPriceOverride:
      p.finalPriceOverride !== null && p.finalPriceOverride !== undefined && Number(p.finalPriceOverride) > 0
        ? Number(p.finalPriceOverride)
        : null,
    slicerMeta: p.slicerMeta || null,
    orders: Array.isArray(p.orders)
      ? p.orders.map((o, oIdx): ProjectOrder => {
          const validStatuses: ProjectOrderStatus[] = [
            'Em Andamento',
            'Vendido',
            'Perda / Falha',
          ];
          return {
            id: o.id || `ord_${idx}_${oIdx}_${Date.now()}`,
            status: validStatuses.includes(o.status as ProjectOrderStatus)
              ? (o.status as ProjectOrderStatus)
              : 'Em Andamento',
            quantity: Math.max(1, Number(o.quantity) || 1),
            date: o.date || new Date().toISOString().slice(0, 10),
            customer: o.customer || '',
            customization: o.customization || '',
            extraCost: Math.max(0, Number(o.extraCost) || 0),
            salePrice: Math.max(0, Number(o.salePrice) || 0),
            marketplaceFeePercent: Math.max(
              0,
              Math.min(90, Number(o.marketplaceFeePercent) || 0)
            ),
            marketplaceFixedFee: Math.max(0, Number(o.marketplaceFixedFee ?? 0) || 0),
            taxPercent: Math.max(0, Math.min(50, Number(o.taxPercent ?? 0) || 0)),
            lossPercent:
              o.lossPercent !== undefined
                ? Math.max(1, Math.min(100, Number(o.lossPercent) || 100))
                : 100,
            notes: o.notes || '',
            unitCostSnapshot: Math.max(0, Number(o.unitCostSnapshot) || 0),
            unitWearSnapshot: Math.max(0, Number(o.unitWearSnapshot) || 0),
            unitHoursSnapshot: Math.max(0, Number(o.unitHoursSnapshot) || 0),
            createdAt: o.createdAt || new Date().toISOString(),
          };
        })
      : [],
    createdAt: p.createdAt || new Date().toISOString(),
  }));

  const financialEntries: FinancialEntry[] = Array.isArray(candidate.financialEntries)
    ? candidate.financialEntries.map((entry, idx) => ({
        id: entry.id || `fin_${idx}_${Date.now()}`,
        type: entry.type === 'receivable' ? 'receivable' : 'payable',
        description: entry.description || 'Lançamento financeiro',
        category: entry.category || 'Outros',
        quantity: Math.max(1, Number(entry.quantity) || 1),
        totalAmount: Math.max(0, Number(entry.totalAmount) || 0),
        dueDate: entry.dueDate || new Date().toISOString().slice(0, 10),
        status: entry.status === 'settled' ? 'settled' : 'pending',
        settledAt: entry.settledAt ?? null,
        notes: entry.notes || '',
        addToInventoryCatalog: Boolean(entry.addToInventoryCatalog),
        createdAt: entry.createdAt || new Date().toISOString(),
      }))
    : [];

  return {
    settings,
    filaments,
    projects,
    financialEntries,
    updatedAt:
      typeof candidate.updatedAt === 'string' && candidate.updatedAt
        ? candidate.updatedAt
        : undefined,
  };
}
