export interface Farm {
  id: string;
  name: string;
  is_active: boolean;
  created_at?: string;
}

export interface StockDay {
  id: string;
  day_date: string; // YYYY-MM-DD
  is_closed: boolean;
  closed_at?: string | null;
  closed_by?: string | null;
  created_at?: string;
}

export type Product = 'Oranges' | 'Lemons' | 'Nartjies' | 'Other' | string;

export interface Load {
  id: string;
  stock_day_id: string;
  farm_id: string;
  label: string; // OS, L1, L2, ...
  product: Product;
  date_received: string; // YYYY-MM-DD
  opening_qty: number;
  current_qty: number;
  fruit_sizes?: string | null;
  is_os: boolean;
  is_depleted: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface SoftBin {
  id: string;
  load_id: string;
  stock_day_id: string;
  farm_id: string;
  qty: number;
  note?: string | null;
  created_at?: string;
}

export interface Rebin {
  id: string;
  load_id: string;
  stock_day_id: string;
  farm_id: string;
  qty: number;
  note?: string | null;
  created_at?: string;
}

export type TransactionAction =
  | 'ADD_LOAD'
  | 'DEDUCT'
  | 'SOFT_BIN'
  | 'REBIN'
  | 'CARRYOVER'
  | 'DEPLETED';

export interface Transaction {
  id: string;
  load_id: string;
  stock_day_id: string;
  farm_id?: string | null;
  action: TransactionAction;
  qty_change: number;
  note?: string | null;
  performed_by?: string | null;
  created_at?: string;
}

export interface Profile {
  id: string;
  role: 'admin' | 'staff';
  email?: string | null;
  created_at?: string;
}

export interface BalanceLoadRow {
  load: Load;
  softBins: SoftBin[];
  rebins: Rebin[];
}

export interface BalanceFarmGroup {
  farm: Farm;
  rows: BalanceLoadRow[];
  totalOpening: number;
  totalClosing: number;
}

export interface BalanceSnapshot {
  stockDay: StockDay;
  groups: BalanceFarmGroup[];
  grandTotalOpening: number;
  grandTotalClosing: number;
}

export type ViewMode = 'CLOSING' | 'FULL' | 'DETAIL';

export interface AiCommandResult {
  action:
    | 'ADD_LOAD'
    | 'DEDUCT'
    | 'SOFT_BIN'
    | 'REBIN'
    | 'GET_BALANCE'
    | 'END_DAY'
    | 'EXPORT_PDF'
    | 'QUERY'
    | 'UNKNOWN';
  farm: string | null;
  product: string | null;
  qty: number | null;
  date_received: string | null;
  fruit_sizes: string | null;
  parent_load_label: string | null;
  view_mode: ViewMode | null;
  note: string | null;
  message: string;
}
