import { DISCOUNT_TYPE_AMOUNT, DISCOUNT_TYPE_PERCENTAGE } from "./orders";

// Pricing helpers shared by the order and quotation forms

export const toNumber = (value: string) => (value === "" || isNaN(Number(value)) ? 0 : Number(value));
export const round2 = (value: number) => Math.round(value * 100) / 100;

// What a discount comes to, as the backend works it out: a fixed amount or a percentage of the base
export const discountAmount = (discountType: number, discountValue: string, baseAmount: number) => {
  const value = toNumber(discountValue);
  return discountType === DISCOUNT_TYPE_PERCENTAGE ? round2((baseAmount * value) / 100) : round2(value);
};

// Checks a discount against its base; returns the error message, if any
export const discountError = (discountType: number, discountValue: string, baseAmount: number, limitMessage: string) => {
  const value = toNumber(discountValue);
  if (value < 0) return "The discount can't be negative.";
  if (discountType === DISCOUNT_TYPE_PERCENTAGE) return value > 100 ? "The discount can't be more than 100%." : null;
  return value > baseAmount ? limitMessage : null;
};

export type ItemPickMode = "search" | "browse";

export const ITEM_PICK_MODES: { value: ItemPickMode; label: string; title: string }[] = [
  { value: "search", label: "Search", title: "Search any item by name, code or SKU" },
  { value: "browse", label: "By Product", title: "Pick a product, then its options" },
];

export const ITEM_PICK_MODE_KEY = "orders.itemPickMode";

// The last way of adding items the user chose, remembered in this browser only
export const savedItemPickMode = (): ItemPickMode => {
  try {
    return localStorage.getItem(ITEM_PICK_MODE_KEY) === "browse" ? "browse" : "search";
  } catch {
    return "search";
  }
};

