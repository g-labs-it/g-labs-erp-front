// Shared types and constants for the recipes page.
// Constants must match RecipeConstant on the backend.

import { ProductVariant } from "@/pages/catalogue/catalogue";
import { RawMaterial } from "@/pages/raw-materials/rawMaterials";
import { CostType } from "@/pages/cost-types/costTypes";

export const RECIPE_MAX_ITEMS = 50;

export interface RecipeItem {
  id: number;
  raw_material_id: number;
  // Raw material needed for one unit of the product
  quantity: string;
  position: number;
  raw_material?: Pick<RawMaterial, "id" | "code" | "name" | "unit" | "average_cost"> & {
    stock_quantity?: string;
    is_active?: number;
    deleted_at?: string | null;
  };
}

// A step (cutting, sewing, printing...) or other cost of the product: per unit, or one amount for a
// batch (ProductionOrderConstant::COST_*), and who usually does a step (none: in-house)
export interface RecipeCost {
  id: number;
  cost_type_id: number;
  type: number;
  type_label: string;
  supplier_id: number | null;
  supplier?: { id: number; code: string; name: string; is_active?: number; deleted_at?: string | null } | null;
  amount: string;
  position: number;
  cost_type?: CostType;
}

export interface Recipe {
  id: number;
  product_variant_id: number;
  remarks: string | null;
  is_active: number;
  // Raw materials for one unit at their average costs, the per-unit steps and costs, and both
  // together; batch charges are on top, whatever the batch size
  material_cost: number | null;
  other_cost: number | null;
  batch_cost: number | null;
  unit_cost: number | null;
  items_count?: number;
  items?: RecipeItem[];
  costs?: RecipeCost[];
  product_variant?: ProductVariant & { deleted_at?: string | null };
  created_at: string;
  created_by?: { id: number; name: string } | null;
  updated_by?: { id: number; name: string } | null;
}
