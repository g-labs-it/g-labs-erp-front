// Shared types and helpers for cost types: the tenant's names for what it costs to make something
// besides raw materials (labour, cutting, packing...). Must match CostTypeConstant on the backend.
import { useCallback, useEffect, useState } from "react";
import api from "@/lib/api";

export const MAX_RECIPE_COSTS = 20;
export const MAX_PRODUCTION_COSTS = 30;

export interface CostType {
  id: number;
  name: string;
  is_active: number;
  deleted_at?: string | null;
}

// One cost line in a form: an amount (per unit, or for the batch) of a cost type
export interface CostLineRow {
  key: string;
  cost_type_id: number | null;
  description: string;
  amount: string;
}

let rowKey = 0;
export const newCostLineKey = () => `cost-${++rowKey}`;

// Loads the tenant's cost types while `enabled` (e.g. a dialog is open); `reload` after managing them
export function useCostTypes(enabled: boolean) {
  const [costTypes, setCostTypes] = useState<CostType[]>([]);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/cost-types");
      setCostTypes(res.data?.data || []);
    } catch (err) {
      console.error("Failed to load cost types", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (enabled) reload();
  }, [enabled, reload]);

  return { costTypes, loading, reload };
}
