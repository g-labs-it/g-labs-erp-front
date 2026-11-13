// Shared types and constants for the raw material pages.
// Constants must match RawMaterialMovementConstant on the backend.

export const RAW_MATERIAL_MOVEMENT_STOCK_IN = 2;
export const RAW_MATERIAL_MOVEMENT_ADJUSTMENT = 3;

export interface RawMaterial {
  id: number;
  code: string;
  name: string;
  category: string | null;
  unit: string;
  stock_quantity: string;
  // Weighted average unit cost of the stock on hand
  average_cost: string;
  reorder_level: string | null;
  // Stock at or below the reorder level
  is_low_stock: boolean;
  remarks: string | null;
  is_active: number;
  created_at: string;
  deleted_at?: string | null;
}

export interface RawMaterialMovement {
  id: number;
  type: number;
  type_label: string;
  quantity: string;
  balance_after: string;
  // What one unit moved at: its cost for stock coming in, the average for the rest
  unit_cost: string | null;
  remarks: string | null;
  created_at: string;
  created_by?: { id: number; name: string } | null;
}
