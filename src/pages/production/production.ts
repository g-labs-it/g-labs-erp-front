// Shared types and constants for the production pages.
// Constants must match ProductionOrderConstant on the backend.

import { ProductVariant } from "@/pages/catalogue/catalogue";
import { RawMaterial } from "@/pages/raw-materials/rawMaterials";
import { CostType } from "@/pages/cost-types/costTypes";
import { SupplierSummary } from "@/pages/purchases/purchases";
import { COLLECTION_ALERT_DAYS, daysUntil } from "@/pages/orders/orders";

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

// For the list filter: made entirely in-house, or with at least one step done by a supplier
export const PRODUCTION_METHOD_IN_HOUSE = 1;
export const PRODUCTION_METHOD_OUTSOURCED = 2;

export const PRODUCTION_METHODS: Record<number, string> = {
  [PRODUCTION_METHOD_IN_HOUSE]: "In-house",
  [PRODUCTION_METHOD_OUTSOURCED]: "Outsourced",
};

// Statuses in which products can be received (receiving the last of them completes the order),
// steps marked done, and unused raw materials returned
export const PRODUCTION_RECEIVABLE_STATUSES = [PRODUCTION_STATUS_IN_PROGRESS];
export const PRODUCTION_STEP_STATUSES = [PRODUCTION_STATUS_IN_PROGRESS];
export const PRODUCTION_MATERIAL_RETURN_STATUSES = [PRODUCTION_STATUS_IN_PROGRESS, PRODUCTION_STATUS_COMPLETED];

// What a cost line costs the batch now: a supplier's step at what it is owed once done.
// Matches ProductionOrderCost::currentAmount
export const currentCostAmount = (cost: Pick<ProductionOrderCost, "supplier_id" | "done_date" | "owed_amount" | "amount">) =>
  cost.supplier_id && cost.done_date ? Number(cost.owed_amount ?? 0) : Number(cost.amount);

// The suppliers doing steps of a batch, by name (for the list)
export const stepSupplierNames = (productionOrder: Pick<ProductionOrder, "costs">) =>
  Array.from(new Set((productionOrder.costs || []).map((cost) => cost.supplier?.name).filter(Boolean))) as string[];

// A draft is edited freely; an order in progress keeps its product, linked order, issued raw materials (they
// can only go up) and its steps marked done or on a supplier bill
export const PRODUCTION_EDITABLE_STATUSES = [PRODUCTION_STATUS_DRAFT, PRODUCTION_STATUS_IN_PROGRESS];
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
  if (fromStatus === PRODUCTION_STATUS_COMPLETED || fromStatus === PRODUCTION_STATUS_IN_PROGRESS) {
    return "Any products received will be taken back out of stock and the raw materials not yet returned put back.";
  }
  return "Nothing has left stock yet.";
}

// A customer order a production order can be made for
export interface LinkedOrder {
  id: number;
  code: string;
  status: number;
  status_label?: string;
  delivery_method?: number;
  // When the customer collects it (store pickup) or it must be delivered
  delivery_date?: string | null;
  customer?: { id: number; code: string; name: string } | null;
  deleted_at?: string | null;
}

// Whether a production order is still being made and its order is collected (or delivered) within
// COLLECTION_ALERT_DAYS, or the date has passed
export function isCollectionDue(productionOrder: { status: number; order?: LinkedOrder | null }): boolean {
  const date = productionOrder.order?.delivery_date;
  if (!date) return false;
  if (![PRODUCTION_STATUS_DRAFT, PRODUCTION_STATUS_IN_PROGRESS].includes(productionOrder.status)) return false;
  return daysUntil(date) <= COLLECTION_ALERT_DAYS;
}

export interface ProductionOrderItem {
  id: number;
  raw_material_id: number;
  // Raw material for the whole batch
  quantity: string;
  // How much was given back unused
  returned_quantity: string;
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
  // Units a per-unit line covers: the batch, or part of it when the step is split between
  // suppliers; null for per-batch and salary lines
  quantity: string | null;
  // For the whole batch, as planned
  amount: string;
  // A production step done by a supplier; null when done in-house
  supplier_id: number | null;
  supplier?: (Pick<SupplierSummary, "id" | "code" | "name" | "phone"> & { is_active?: number; deleted_at?: string | null }) | null;
  // Set once the step is done: how many (per-unit steps), when, and what a supplier is owed
  done_quantity: string | null;
  done_date: string | null;
  owed_amount: string | null;
  // The supplier bill a supplier's done step is on
  supplier_bill_id: number | null;
  supplier_bill?: { id: number; code: string; status: number; payment_status: number } | null;
  position: number;
  cost_type?: CostType;
}

// One supplier's part of a batch: its steps' cost now, what it is owed for steps done, and how much
// of that is on a supplier bill
export interface ProductionSupplierSummary {
  supplier: { id: number; code: string; name: string } | null;
  steps_cost: number;
  owed: number;
  billed: number;
}

// Part of the batch finished (or delivered back by the last supplier)
export interface ProductionReceipt {
  id: number;
  quantity: string;
  // The cost each unit went into stock at
  unit_cost: string;
  total_cost: string;
  received_date: string;
  // A delivery note number, if any
  reference: string | null;
  remarks: string | null;
  created_at: string;
  created_by?: { id: number; name: string } | null;
}

// Unused raw material given back to stock
export interface ProductionMaterialReturn {
  id: number;
  production_order_item_id: number;
  raw_material_id: number;
  quantity: string;
  unit_cost: string;
  total_cost: string;
  returned_date: string;
  remarks: string | null;
  created_at: string;
  raw_material?: Pick<RawMaterial, "id" | "code" | "name" | "unit"> & { deleted_at?: string | null };
  created_by?: { id: number; name: string } | null;
}

export interface ProductionOrder {
  id: number;
  code: string;
  product_variant_id: number;
  order_id: number | null;
  status: number;
  status_label: string;
  quantity: string;
  received_quantity: string;
  planned_date: string | null;
  // Raw materials at their cost when production started, and those returned unused
  material_cost: string | null;
  returned_material_cost: string;
  // Cost lines and extra costs for the whole batch (final once completed)
  other_cost: string;
  // The cost of what has gone into stock so far
  received_cost: string;
  // Filled in when the batch is completed; the loss is the cost of what was never received
  total_cost: string | null;
  unit_cost: string | null;
  loss_cost: string | null;
  started_at: string | null;
  completed_at: string | null;
  remarks: string | null;
  items_count?: number;
  items?: ProductionOrderItem[];
  costs?: ProductionOrderCost[];
  receipts?: ProductionReceipt[];
  material_returns?: ProductionMaterialReturn[];
  supplier_summary?: ProductionSupplierSummary[];
  // One-off costs of the batch besides its steps (transport, a courier)
  extra_costs?: { id: number; description: string; amount: string; position: number }[];
  product_variant?: ProductVariant & { deleted_at?: string | null };
  order?: LinkedOrder | null;
  created_at: string;
  created_by?: { id: number; name: string } | null;
  updated_by?: { id: number; name: string } | null;
}
