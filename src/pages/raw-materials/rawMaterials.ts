// Shared types and constants for the raw material pages.
// Constants must match RawMaterialMovementConstant on the backend.

import { useCallback, useEffect, useState } from "react";
import api from "@/lib/api";

export const RAW_MATERIAL_MOVEMENT_STOCK_IN = 2;
export const RAW_MATERIAL_MOVEMENT_ADJUSTMENT = 3;

// A group of raw materials (fabric, thread, packaging...), from the tenant's own list
export interface RawMaterialCategory {
  id: number;
  name: string;
  is_active: number;
  raw_materials_count?: number;
  deleted_at?: string | null;
}

// Loads the tenant's raw material categories, by name
export function useRawMaterialCategories(enabled: boolean) {
  const [categories, setCategories] = useState<RawMaterialCategory[]>([]);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/raw-material-categories");
      setCategories(res.data?.data || []);
    } catch (err) {
      console.error("Failed to load raw material categories", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (enabled) reload();
  }, [enabled, reload]);

  return { categories, loading, reload };
}

export interface RawMaterial {
  id: number;
  code: string;
  name: string;
  raw_material_category_id: number | null;
  raw_material_category?: RawMaterialCategory | null;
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
