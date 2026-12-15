export type PaymentType = 'cash' | 'installments';

export type ProjectStatus = 'Ideia' | 'A Fazer' | 'Em Andamento' | 'Vendido';

export type ProjectCategory =
  | 'Impressão Pura / Decoração'
  | 'Utilidade'
  | 'Protótipo Hardware + Software';

export type ActiveTab = 'calculator' | 'projects' | 'analytics' | 'settings';

export interface PrinterSettings {
  printerName: string;
  paymentType: PaymentType;
  cashPrice: number;
  installmentsCount: number;
  installmentValue: number;
  installmentsPaid: number;
  lifespanHours: number;
  watts: number;
  energyPrice: number;
  defaultFailureRate: number;
  laborRate: number;
  maintenancePerHour: number;
  defaultMarketplaceFee: number;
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
}

export interface Project {
  id: string;
  name: string;
  category: ProjectCategory | string;
  qty: number;
  status: ProjectStatus;
  notes: string;
  filaments: ProjectFilament[];
  purgeGrams: number;
  printHours: number;
  printMinutes: number;
  failureRate: number;
  laborMinutes: number;
  extras: ProjectExtra[];
  marginPercent: number;
  marketplaceFeePercent: number;
  finalPriceOverride: number | null;
  slicerMeta?: SlicerMetadata | null;
  createdAt: string;
}

export interface AppState {
  settings: PrinterSettings;
  filaments: CatalogFilament[];
  projects: Project[];
}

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
  marketplaceFeeCost: number;
  hasOverride: boolean;
  profit: number;
  realMargin: number;
  profitPerHour: number;
}

export interface DashboardSummary {
  realizedCost: number;
  realizedCount: number;
  inProgressCost: number;
  inProgressCount: number;
  revenue: number;
  soldCount: number;
  netProfit: number;
  soldCost: number;
  soldWearRecovered: number;
  totalMarketplaceFees: number;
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
}

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}
