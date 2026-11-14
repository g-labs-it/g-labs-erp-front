// Shared types and constants for the production pages.
// Constants must match ProductionOrderConstant on the backend.

import { ProductVariant } from "@/pages/catalogue/catalogue";
import { RawMaterial } from "@/pages/raw-materials/rawMaterials";
import { CostType } from "@/pages/cost-types/costTypes";

export const PRODUCTION_MAX_ITEMS = 50;

// A cost line is an amount per unit (from the recipe, times the quantity); an extra cost is one
// amount for this batch only (ProductionOrderConstant::COST_PER_UNIT / COST_EXTRA)
export const PRODUCTION_COST_PER_UNIT = 1;
export const PRODUCTION_COST_EXTRA = 2;

// Numbered in the order a production order moves through them
export const PRODUCTION_STATUS_DRAFT = 1;
export const PRODUCTION_STATUS_IN_PROGRESS = 2;
export const PRODUCTION_STATUS_COMPLETED = 3;
export const PRODUCTION_STATUS_CANCELLED = 4;

export const PRODUCTION_STATUSES: Record<number, string> = {
  [PRODUCTION_STATUS_DRAFT]: "Draft",
  [PRODUCTION_STATUS_IN_PROGRESS]: "In Progress",
  [PRODUCTION_STATUS_COMPLETED]: "Completed",
  [PRODUCTION_STATUS_CANCELLED]: "Cancelled",
};

export const PRODUCTION_STATUS_STYLES: Record<number, string> = {
  [PRODUCTION_STATUS_DRAFT]: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  [PRODUCTION_STATUS_IN_PROGRESS]: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
  [PRODUCTION_STATUS_COMPLETED]: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  [PRODUCTION_STATUS_CANCELLED]: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
};

// Where each status may move next (ProductionOrderConstant::TRANSITIONS)
export const PRODUCTION_TRANSITIONS: Record<number, number[]> = {
  [PRODUCTION_STATUS_DRAFT]: [PRODUCTION_STATUS_IN_PROGRESS, PRODUCTION_STATUS_COMPLETED, PRODUCTION_STATUS_CANCELLED],
  [PRODUCTION_STATUS_IN_PROGRESS]: [PRODUCTION_STATUS_COMPLETED, PRODUCTION_STATUS_CANCELLED],
  [PRODUCTION_STATUS_COMPLETED]: [PRODUCTION_STATUS_CANCELLED],
  [PRODUCTION_STATUS_CANCELLED]: [],
};

// The button for moving a production order to each status
export const PRODUCTION_TRANSITION_LABELS: Record<number, string> = {
  [PRODUCTION_STATUS_IN_PROGRESS]: "Start Production",
  [PRODUCTION_STATUS_COMPLETED]: "Complete",
  [PRODUCTION_STATUS_CANCELLED]: "Cancel Production",
};

export const PRODUCTION_EDITABLE_STATUSES = [PRODUCTION_STATUS_DRAFT];
export const PRODUCTION_DELETABLE_STATUSES = [PRODUCTION_STATUS_DRAFT, PRODUCTION_STATUS_CANCELLED];
// Statuses in which the raw materials have left stock
export const PRODUCTION_MATERIALS_ISSUED_STATUSES = [PRODUCTION_STATUS_IN_PROGRESS, PRODUCTION_STATUS_COMPLETED];

// What a move to the target status does to stock, shown before the user confirms
export function productionStockNote(fromStatus: number, toStatus: number): string {
  if (toStatus === PRODUCTION_STATUS_IN_PROGRESS) return "The raw materials will be taken out of stock.";
  if (toStatus === PRODUCTION_STATUS_COMPLETED) {
    return fromStatus === PRODUCTION_STATUS_DRAFT
      ? "The raw materials will be taken out of stock and the finished products added."
      : "The finished products will be added to stock.";
  }
  if (fromStatus === PRODUCTION_STATUS_COMPLETED) {
    return "The finished products will be taken back out of stock and the raw materials put back.";
  }
  if (fromStatus === PRODUCTION_STATUS_IN_PROGRESS) return "The raw materials will be put back into stock.";
  return "Nothing has left stock yet.";
}

// A customer order a production order can be made for
export interface LinkedOrder {
  id: number;
  code: string;
  status: number;
  status_label?: string;
  customer?: { id: number; code: string; name: string } | null;
  deleted_at?: string | null;
}

export interface ProductionOrderItem {
  id: number;
  raw_material_id: number;
  // Raw material for the whole batch
  quantity: string;
  // The raw material's average cost when it was issued
  unit_cost: string | null;
  total_cost: string | null;
  position: number;
  raw_material?: Pick<RawMaterial, "id" | "code" | "name" | "unit" | "stock_quantity" | "average_cost" | "is_active"> & {
    deleted_at?: string | null;
  };
}

export interface ProductionOrderCost {
  id: number;
  cost_type_id: number;
  type: number;
  type_label: string;
  description: string | null;
  // Per unit for a cost line, null for an extra cost
  unit_amount: string | null;
  // For the whole batch
  amount: string;
  position: number;
  cost_type?: CostType;
}

export interface ProductionOrder {
  id: number;
  code: string;
  product_variant_id: number;
  order_id: number | null;
  status: number;
  status_label: string;
  quantity: string;
  planned_date: string | null;
  // Raw materials at their cost when production started
  material_cost: string | null;
  // Cost lines and extra costs for the whole batch
  other_cost: string;
  // Filled in when the batch is completed
  total_cost: string | null;
  unit_cost: string | null;
  started_at: string | null;
  completed_at: string | null;
  remarks: string | null;
  items_count?: number;
  items?: ProductionOrderItem[];
  costs?: ProductionOrderCost[];
  product_variant?: ProductVariant & { deleted_at?: string | null };
  order?: LinkedOrder | null;
  created_at: string;
  created_by?: { id: number; name: string } | null;
  updated_by?: { id: number; name: string } | null;
}
