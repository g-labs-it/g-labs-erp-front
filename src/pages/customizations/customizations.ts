// Shared types and helpers for customizations: what a tenant adds to a product for a customer,
// such as branding (screen print, DTF, embossing, UV print) or extras (an extra loop).
// Constants must match CustomizationConstant on the backend.
import { useCallback, useEffect, useState } from "react";
import api from "@/lib/api";
import { round2, toNumber } from "@/pages/orders/formHelpers";

// Charged for every unit of the line, or once for the line whatever the quantity (a setup fee)
export const CHARGE_PER_UNIT = 1;
export const CHARGE_ONCE = 2;

export const CHARGE_TYPES: Record<number, string> = {
  [CHARGE_PER_UNIT]: "Per Unit",
  [CHARGE_ONCE]: "Once (Setup)",
};

export const CUSTOMIZATIONS_MAX_PER_ITEM = 10;

export interface Customization {
  id: number;
  name: string;
  charge_type: number;
  charge_type_label: string;
  // The default price and cost copied onto a line when it is added. No price: known only per
  // order (e.g. a printer's quote), so the line's price starts empty for staff to type
  price: string | null;
  cost: string | null;
  remarks: string | null;
  is_active: number;
  created_at: string;
  created_by?: { id: number; name: string } | null;
  updated_by?: { id: number; name: string } | null;
}

// A customization saved on a quotation or order line (name and charge type are a snapshot)
export interface ItemCustomization {
  id: number;
  customization_id: number;
  name: string;
  charge_type: number;
  charge_type_label: string;
  details: string | null;
  // The line's quantity for a per-unit charge, 1 for a one-time charge
  quantity: string;
  unit_price: string;
  unit_cost: string | null;
  amount: string;
  position: number;
}

// A customization line in the order or quotation form
export interface CustomizationRow {
  key: string;
  // The saved line's ID, sent back so it keeps its name, charge type and cost
  id: number | null;
  customization_id: number | null;
  name: string;
  charge_type: number;
  details: string;
  unit_price: string;
}

let rowKey = 0;
export const newCustomizationKey = () => `customization-${++rowKey}`;

// A new customization line, filled from the chosen customization's defaults
export function customizationRowFor(customization: Customization): CustomizationRow {
  return {
    key: newCustomizationKey(),
    id: null,
    customization_id: customization.id,
    name: customization.name,
    charge_type: customization.charge_type,
    details: "",
    unit_price: customization.price !== null ? String(Number(customization.price)) : "",
  };
}

// Form rows from saved lines. `keepIds` is false when the lines are copied to a new document
// (a quotation converted to an order), so they are added as new lines
export function customizationRowsFrom(lines: ItemCustomization[] | undefined, keepIds: boolean): CustomizationRow[] {
  return (lines || []).map((line) => ({
    key: newCustomizationKey(),
    id: keepIds ? line.id : null,
    customization_id: line.customization_id,
    name: line.name,
    charge_type: line.charge_type,
    details: line.details || "",
    unit_price: String(Number(line.unit_price)),
  }));
}

// How many a customization line is charged for: the line's quantity, or 1 for a setup fee
export const customizationQuantity = (row: Pick<CustomizationRow, "charge_type">, itemQuantity: number) =>
  row.charge_type === CHARGE_PER_UNIT ? itemQuantity : 1;

export const customizationAmount = (row: CustomizationRow, itemQuantity: number) =>
  round2(toNumber(row.unit_price) * customizationQuantity(row, itemQuantity));

// What a line's customizations add to it, as the backend works it out
export const customizationsTotal = (rows: CustomizationRow[], itemQuantity: number) =>
  round2(rows.reduce((sum, row) => sum + customizationAmount(row, itemQuantity), 0));

// The customizations as the order and quotation endpoints take them
export function customizationPayload(rows: CustomizationRow[]) {
  return rows.map((row) => ({
    ...(row.id ? { id: row.id } : {}),
    customization_id: row.customization_id,
    details: row.details.trim() || null,
    unit_price: toNumber(row.unit_price),
  }));
}

// Loads all the tenant's customizations (inactive ones too, so saved lines can show theirs)
export function useCustomizations(enabled: boolean) {
  const [customizations, setCustomizations] = useState<Customization[]>([]);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/customizations");
      setCustomizations(res.data?.data || []);
    } catch (err) {
      console.error("Failed to load customizations", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (enabled) reload();
  }, [enabled, reload]);

  return { customizations, loading, reload };
}

// Whether invoice and quotation PDFs fold the per-unit customizations into the product's price,
// remembered in this browser. Setup fees always stay as their own rows
const COMBINE_KEY = "pdf.combineCustomizations";
const COMBINE_EVENT = "pdf-combine-customizations";

export const savedCombine = () => {
  try {
    return localStorage.getItem(COMBINE_KEY) === "1";
  } catch {
    return false;
  }
};

export function useCombineCustomizations(): [boolean, (combine: boolean) => void] {
  const [combine, setCombineState] = useState(savedCombine);

  useEffect(() => {
    const sync = () => setCombineState(savedCombine());
    window.addEventListener(COMBINE_EVENT, sync);
    return () => window.removeEventListener(COMBINE_EVENT, sync);
  }, []);

  const setCombine = (value: boolean) => {
    try {
      localStorage.setItem(COMBINE_KEY, value ? "1" : "0");
    } catch {
      // Not remembered when storage is unavailable
    }
    setCombineState(value);
    window.dispatchEvent(new Event(COMBINE_EVENT));
  };

  return [combine, setCombine];
}

// The PDF path with the layout chosen in this browser
export const pdfPath = (path: string) => (savedCombine() ? `${path}?combine=1` : path);
