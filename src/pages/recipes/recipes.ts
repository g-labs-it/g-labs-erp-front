// Shared types and constants for the recipes page.
// Constants must match RecipeConstant on the backend.

import { ProductVariant } from "@/pages/catalogue/catalogue";
import { RawMaterial } from "@/pages/raw-materials/rawMaterials";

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

export interface Recipe {
  id: number;
  product_variant_id: number;
  // Labour cost to make one unit
  labour_cost: string;
  remarks: string | null;
  is_active: number;
  // Raw materials for one unit at their average costs, and that plus labour
  material_cost: number | null;
  unit_cost: number | null;
  items_count?: number;
  items?: RecipeItem[];
  product_variant?: ProductVariant & { deleted_at?: string | null };
  created_at: string;
  created_by?: { id: number; name: string } | null;
  updated_by?: { id: number; name: string } | null;
}
