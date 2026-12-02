// Shared types and helpers for cost types, shown as "step types": the tenant's production steps
// (cutting, sewing, printing, packing, labour...). Must match CostTypeConstant on the backend.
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
  // The supplier doing this step; null when done in-house
  supplier_id?: number | null;
  // Charged per unit (times the quantity) or once for the batch; per unit when not set
  type?: number;
  // Production only: how many units a per-unit line covers when the step is split between suppliers
  // (150 to one, 150 to another); empty means the whole batch
  quantity?: string;
  // Production in progress: the saved line's id, and why it can't change any more (marked done, or on
  // a supplier bill); a locked line keeps its values and can only be moved
  id?: number;
  locked?: string;
}

// How a step is charged (ProductionOrderConstant::COST_PER_UNIT / COST_EXTRA / COST_SALARY): per
// unit (piece rate or a supplier's rate), once per batch, or by salaried in-house staff (no product
// cost: the salary is a monthly business expense)
export const CHARGE_PER_UNIT = 1;
export const CHARGE_PER_BATCH = 2;
export const CHARGE_SALARY = 3;

export const CHARGE_TYPES: Record<number, string> = {
  [CHARGE_PER_UNIT]: "Per unit",
  [CHARGE_PER_BATCH]: "Per batch",
  [CHARGE_SALARY]: "Salary",
};

// The units a per-unit row covers: its own quantity when the step is split, otherwise the batch
export const lineUnits = (row: Pick<CostLineRow, "quantity">, batchQuantity: number) =>
  row.quantity !== undefined && row.quantity !== "" ? Number(row.quantity) || 0 : batchQuantity;

// A row's amount for the batch: per unit times the units it covers, a batch amount as it is, a
// salaried step nothing
export const lineTotal = (row: Pick<CostLineRow, "amount" | "type" | "quantity">, quantity: number) => {
  const type = row.type ?? CHARGE_PER_UNIT;
  if (type === CHARGE_SALARY) return 0;
  return (Number(row.amount) || 0) * (type === CHARGE_PER_BATCH ? 1 : lineUnits(row, quantity));
};

// A one-off cost of a production order besides its steps (transport to a supplier, a courier)
export interface ExtraCostRow {
  key: string;
  description: string;
  amount: string;
}

export const MAX_EXTRA_COSTS = 20;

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

// A supplier a production step can be given to (a manufacturing supplier)
export interface StepSupplier {
  id: number;
  name: string;
  is_active?: number;
}

// Loads the tenant's active manufacturing suppliers while `enabled`, plus `current` (suppliers already
// on the recipe or order), so a deactivated one stays listed where it is used
export function useStepSuppliers(enabled: boolean, current: StepSupplier[]) {
  const [active, setActive] = useState<StepSupplier[]>([]);

  useEffect(() => {
    if (!enabled) return;
    // Must match SupplierConstant::TYPE_MANUFACTURING
    api.get("/suppliers", { params: { type: 2, is_active: 1 } })
      .then((res) => setActive((res.data?.data || []).map((s: StepSupplier) => ({ id: s.id, name: s.name, is_active: 1 }))))
      .catch((err) => console.error("Failed to load suppliers", err));
  }, [enabled]);

  return [...active, ...current.filter((supplier) => !active.some((a) => a.id === supplier.id))];
}
