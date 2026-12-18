export type PaymentType = 'cash' | 'installments';

export type ProjectStatus = 'Ideia' | 'A Fazer' | 'Em Andamento' | 'Vendido';

export type ProjectCategory =
  | 'Impressão Pura / Decoração'
  | 'Utilidade'
  | 'Protótipo Hardware + Software';

export type ActiveTab = 'calculator' | 'projects' | 'finance' | 'analytics' | 'settings';

export type FinancialEntryType = 'payable' | 'receivable';

export type FinancialEntryStatus = 'pending' | 'settled';

export type FinancialCategory =
  | 'Estoque / Hardware'
  | 'Filamentos / Insumos'
  | 'Equipamento / Parcela'
  | 'Ferramentas / Manutenção'
  | 'Frete / Embalagem'
  | 'Serviço / Venda Avulsa'
  | 'Outros';

export interface FinancialEntry {
  id: string;
  type: FinancialEntryType;
  description: string;
  category: FinancialCategory | string;
  quantity: number;
  totalAmount: number;
  dueDate: string; // YYYY-MM-DD
  status: FinancialEntryStatus;
  settledAt?: string | null;
  notes?: string;
  addToInventoryCatalog?: boolean;
  createdAt: string;
}

export interface FinanceSummary {
  pendingPayables: number;
  pendingPayablesCount: number;
  overduePayables: number;
  overduePayablesCount: number;
  pendingReceivables: number;
  pendingReceivablesCount: number;
  settledPayables: number;
  settledPayablesCount: number;
  settledReceivables: number;
  settledReceivablesCount: number;
  netGeneralBalance: number;
  projectedPendingBalance: number;
}

/** Canal de venda editável (Pix, maquininha, marketplaces) com taxa percentual + tarifa fixa por unidade. */
export interface SalesChannel {
  id: string;
  name: string;
  /** Comissão percentual sobre o preço de venda (%) */
  feePercent: number;
  /** Tarifa fixa cobrada por unidade vendida (R$) */
  fixedFee: number;
}

export interface PrinterSettings {
  printerName: string;
  paymentType: PaymentType;
  /** Preço à vista / valor de nota da impressora (base da depreciação, também no parcelado) */
  cashPrice: number;
  installmentsCount: number;
  installmentValue: number;
  installmentsPaid: number;
  /** Valor estimado de revenda ao fim da vida útil (R$), abatido da depreciação */
  residualValue: number;
  /** Horas de impressão esperadas por mês (para projeções de uso e de parcela) */
  expectedHoursPerMonth: number;
  lifespanHours: number;
  watts: number;
  energyPrice: number;
  defaultFailureRate: number;
  laborRate: number;
  maintenancePerHour: number;
  /** Imposto sobre a venda (%), ex.: alíquota do Simples Nacional. MEI = 0 (DAS é fixo mensal). */
  taxPercent: number;
  salesChannels: SalesChannel[];
  defaultSalesChannelId: string;
}

export interface CatalogFilament {
  id: string;
  name: string;
  type?: string;
  color?: string;
  pricePerKg: number;
}

export interface ProjectFilament {
  filamentId: string;
  name: string;
  pricePerKg: number;
  grams: number;
  color?: string;
}

export interface ProjectExtra {
  name: string;
  value: number;
}

export interface SlicerMetadata {
  fileName: string;
  slicer: string;
  printer?: string;
  isEstimate: boolean;
  volumeCm3?: number;
  layerHeight?: string;
  nozzleDiameter?: string;
  wallLoops?: number;
  infillDensity?: string;
  plateCount?: number;
  modelTitle?: string;
  designer?: string;
  description?: string;
}

export type ProjectOrderStatus = 'Em Andamento' | 'Vendido' | 'Perda / Falha';

export interface ProjectOrder {
  id: string;
  status: ProjectOrderStatus;
  quantity: number;
  date: string; // YYYY-MM-DD
  customer?: string;
  /** Detalhes de personalização: cor diferente, nome gravado, símbolo, etc. */
  customization?: string;
  /** Custo extra desta execução (ex.: troca de cor, modelagem de nome, embalagem especial) */
  extraCost: number;
  /** Preço final fechado do pedido (para Em Andamento / Vendido) */
  salePrice: number;
  /** Taxa de marketplace/cartão específica desta venda (%) */
  marketplaceFeePercent: number;
  /** Tarifa fixa do canal por unidade vendida (R$) */
  marketplaceFixedFee?: number;
  /** Imposto sobre esta venda (%) */
  taxPercent?: number;
  /** Percentual perdido na falha (ex.: 100 = perda total, 50 = falhou na metade) */
  lossPercent?: number;
  /** Motivo da falha/perda ou observação do pedido */
  notes?: string;
  /** Snapshots unitários congelados no momento da produção/venda */
  unitCostSnapshot: number;
  unitWearSnapshot: number;
  unitHoursSnapshot: number;
  createdAt: string;
}

export interface Project {
  id: string;
  name: string;
  category: ProjectCategory | string;
  qty: number;
  status: ProjectStatus;
  notes: string;
  thumbnailDataUrl?: string;
  filaments: ProjectFilament[];
  purgeGrams: number;
  printHours: number;
  printMinutes: number;
  failureRate: number;
  laborMinutes: number;
  extras: ProjectExtra[];
  marginPercent: number;
  marketplaceFeePercent: number;
  /** Tarifa fixa do canal por unidade (R$) */
  marketplaceFixedFee?: number;
  /** Imposto sobre a venda (%) */
  taxPercent?: number;
  finalPriceOverride: number | null;
  slicerMeta?: SlicerMetadata | null;
  orders?: ProjectOrder[];
  createdAt: string;
}

export interface AppState {
  settings: PrinterSettings;
  filaments: CatalogFilament[];
  projects: Project[];
  financialEntries: FinancialEntry[];
  updatedAt?: string;
}

export interface GistSyncConfig {
  token: string;
  gistId: string;
  autoSync: boolean;
  lastSyncedAt?: string;
  lastRemoteUpdatedAt?: string;
  gistUrl?: string;
}

export type SyncStatus = 'disconnected' | 'idle' | 'syncing' | 'synced' | 'conflict' | 'error';

export interface ProjectMetrics {
  qty: number;
  totalHours: number;
  totalGrams: number;
  filamentCost: number;
  energyCost: number;
  amortizationCost: number;
  maintenanceCost: number;
  wearCost: number;
  failureCost: number;
  laborCost: number;
  extrasCost: number;
  totalCost: number;
  unitCost: number;
  suggestedPrice: number;
  salePrice: number;
  unitSalePrice: number;
  marketplaceFeePercent: number;
  /** Tarifa fixa por unidade (R$) */
  marketplaceFixedFee: number;
  /** Total de taxas do canal (percentual + fixas) */
  marketplaceFeeCost: number;
  taxPercent: number;
  taxCost: number;
  hasOverride: boolean;
  profit: number;
  /** Markup realizado: lucro ÷ custo (%) */
  realMargin: number;
  /** Margem líquida sobre o preço: lucro ÷ preço de venda (%) */
  priceMargin: number;
  profitPerHour: number;
}

export interface DashboardSummary {
  realizedCost: number;
  realizedCount: number;
  inProgressCost: number;
  inProgressCount: number;
  lossCost: number;
  lossCount: number;
  revenue: number;
  soldCount: number;
  netProfit: number;
  soldCost: number;
  soldWearRecovered: number;
  totalMarketplaceFees: number;
  totalTaxes: number;
  cashflow: number;
  avgMargin: number;
  printerTotal: number;
  recovered: number;
  paybackPercent: number;
  paybackRemaining: number;
  amortizationPerHour: number;
  totalPrintHoursSold: number;
  avgProfitPerHour: number;
  estimatedHoursToPayback: number | null;
}

export interface ParsedSlicerFilament {
  type: string;
  color: string;
  grams: number;
}

export interface SlicerParseResult {
  slicer: string;
  printer: string;
  totalSeconds: number;
  totalGrams: number;
  purgeGrams: number;
  filaments: ParsedSlicerFilament[];
  isEstimate: boolean;
  volumeCm3?: number;
  layerHeight?: string;
  nozzleDiameter?: string;
  wallLoops?: number;
  infillDensity?: string;
  plateCount?: number;
  modelTitle?: string;
  designer?: string;
  description?: string;
  thumbnailDataUrl?: string;
}

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}
