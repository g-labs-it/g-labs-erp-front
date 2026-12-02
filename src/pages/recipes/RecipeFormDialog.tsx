import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { ChevronDown, ChevronUp, Copy, Layers, Loader2, Package, Settings2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { usePermission } from "@/hooks/usePermission";
import SearchPicker from "@/pages/orders/SearchPicker";
import { ProductVariant, formatMoney, formatQty, selectClass, variantTitle } from "@/pages/catalogue/catalogue";
import { RawMaterial } from "@/pages/raw-materials/rawMaterials";
import { RECIPE_MAX_ITEMS, Recipe } from "./recipes";
import CostLinesEditor from "@/pages/cost-types/CostLinesEditor";
import CostTypesDialog from "@/pages/cost-types/CostTypesDialog";
import {
  CHARGE_PER_BATCH,
  CHARGE_PER_UNIT,
  CostLineRow,
  MAX_RECIPE_COSTS,
  newCostLineKey,
  useCostTypes,
  useStepSuppliers,
} from "@/pages/cost-types/costTypes";

interface ItemRow {
  raw_material_id: number;
  code: string;
  name: string;
  unit: string;
  average_cost: number;
  deleted: boolean;
  quantity: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // The recipe to edit or view; null adds a new one
  recipeId: number | null;
  onSaved: () => void;
}

const rowsFromRecipe = (recipe: Recipe): ItemRow[] =>
  (recipe.items || []).map((item) => ({
    raw_material_id: item.raw_material_id,
    code: item.raw_material?.code ?? "",
    name: item.raw_material?.name ?? "Unknown raw material",
    unit: item.raw_material?.unit ?? "",
    average_cost: Number(item.raw_material?.average_cost ?? 0),
    deleted: Boolean(item.raw_material?.deleted_at),
    quantity: String(Number(item.quantity)),
  }));

// The recipe's steps and costs as form rows, in their order, each per unit or per batch
const costRowsFromRecipe = (recipe: Recipe): CostLineRow[] =>
  (recipe.costs || []).map((cost) => ({
    key: newCostLineKey(),
    cost_type_id: cost.cost_type_id,
    description: "",
    amount: String(Number(cost.amount)),
    supplier_id: cost.supplier_id,
    type: cost.type ?? CHARGE_PER_UNIT,
  }));

// Suppliers already on a recipe, so a deactivated one stays listed
const suppliersOf = (recipe: Recipe) =>
  (recipe.costs || []).filter((cost) => cost.supplier).map((cost) => ({
    id: cost.supplier!.id,
    name: cost.supplier!.name,
    is_active: cost.supplier!.is_active,
  }));

// Add, edit or (without edit permission) view the recipe of one manufactured product variant
export default function RecipeFormDialog({ open, onOpenChange, recipeId, onSaved }: Props) {
  const canSave = usePermission(recipeId ? "edit recipe" : "create recipe");
  // Costs are purchase information, so only those who can see purchases see them
  const canViewCost = usePermission("view purchase");
  const readOnly = !canSave;
  const { costTypes, reload: reloadCostTypes } = useCostTypes(open && canViewCost);
  const [costTypesOpen, setCostTypesOpen] = useState(false);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [variant, setVariant] = useState<ProductVariant | null>(null);
  const [rows, setRows] = useState<ItemRow[]>([]);
  // Production steps, each per unit, once for a batch (a setup charge) or by salaried staff
  const [costRows, setCostRows] = useState<CostLineRow[]>([]);
  const [recipeSuppliers, setRecipeSuppliers] = useState<{ id: number; name: string; is_active?: number }[]>([]);
  const stepSuppliers = useStepSuppliers(open && canViewCost, recipeSuppliers);
  const [remarks, setRemarks] = useState("");
  const [status, setStatus] = useState("1");
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (!recipeId) {
      setVariant(null);
      setRows([]);
      setCostRows([]);
      setRecipeSuppliers([]);
      setRemarks("");
      setStatus("1");
      return;
    }

    let cancelled = false;
    setLoading(true);
    api.get(`/recipes/${recipeId}`)
      .then((res) => {
        if (cancelled) return;
        const recipe: Recipe = res.data?.data;
        setVariant(recipe.product_variant ?? null);
        setRows(rowsFromRecipe(recipe));
        setCostRows(costRowsFromRecipe(recipe));
        setRecipeSuppliers(suppliersOf(recipe));
        setRemarks(recipe.remarks || "");
        setStatus(String(recipe.is_active ?? 1));
      })
      .catch((err) => {
        console.error("Failed to load recipe", err);
        toast.error(errorMessage(err, "Failed to load recipe"));
        onOpenChange(false);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, recipeId]);

  const materialCost = useMemo(
    () => rows.reduce((sum, row) => sum + (Number(row.quantity) || 0) * row.average_cost, 0),
    [rows]
  );
  const isBatch = (row: CostLineRow) => (row.type ?? CHARGE_PER_UNIT) === CHARGE_PER_BATCH;
  const otherCost = costRows.filter((row) => !isBatch(row)).reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  const batchCost = costRows.filter(isBatch).reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  const unitCost = materialCost + otherCost;
  const sellingPrice = variant?.selling_price !== null && variant?.selling_price !== undefined
    ? Number(variant.selling_price)
    : null;

  const clearError = (key: string) =>
    setErrors((e) => {
      if (!e[key]) return e;
      const next = { ...e };
      delete next[key];
      return next;
    });

  // Only manufactured products can have a recipe
  const searchVariants = async (term: string): Promise<ProductVariant[]> => {
    const res = await api.get("/product-variants", {
      params: { search: term || undefined, is_manufacturable: 1, per_page: 10 },
    });
    return res.data?.data?.data || [];
  };

  const searchRawMaterials = async (term: string): Promise<RawMaterial[]> => {
    const res = await api.get("/raw-materials", { params: { search: term || undefined, per_page: 10 } });
    return res.data?.data?.data || [];
  };

  const searchRecipes = async (term: string): Promise<Recipe[]> => {
    const res = await api.get("/recipes", { params: { search: term || undefined, per_page: 10 } });
    return (res.data?.data?.data || []).filter((recipe: Recipe) => recipe.id !== recipeId);
  };

  const rawMaterialAdded = (rawMaterial: RawMaterial) =>
    rows.some((row) => row.raw_material_id === rawMaterial.id);

  const addRawMaterial = (rawMaterial: RawMaterial) => {
    if (rawMaterialAdded(rawMaterial)) return;
    if (rows.length >= RECIPE_MAX_ITEMS) {
      toast.error(`A recipe can have up to ${RECIPE_MAX_ITEMS} raw materials.`);
      return;
    }
    setRows((r) => [
      ...r,
      {
        raw_material_id: rawMaterial.id,
        code: rawMaterial.code,
        name: rawMaterial.name,
        unit: rawMaterial.unit,
        average_cost: Number(rawMaterial.average_cost ?? 0),
        deleted: false,
        quantity: "",
      },
    ]);
    clearError("recipe_items");
  };

  // Copies the raw materials and cost lines of another recipe, e.g. from the Red variant to the Blue one
  const copyFrom = (recipe: Recipe) => {
    setRows(rowsFromRecipe(recipe));
    setCostRows(costRowsFromRecipe(recipe));
    setRecipeSuppliers((current) => [...current, ...suppliersOf(recipe)]);
    setErrors({});
    toast.success(`Copied from ${recipe.product_variant ? variantTitle(recipe.product_variant) : "the recipe"}. Change what differs.`);
  };

  const updateRow = (index: number, quantity: string) => {
    setRows((r) => r.map((row, i) => (i === index ? { ...row, quantity } : row)));
    clearError(`recipe_items.${index}.quantity`);
  };

  // Swaps a material with the one above (-1) or below (1); lines are saved in this order
  const moveRow = (index: number, step: -1 | 1) => {
    const target = index + step;
    if (target < 0 || target >= rows.length) return;
    setRows((r) => {
      const next = [...r];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    // Row errors are keyed by position, which just changed
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !key.startsWith("recipe_items."))));
  };

  const removeRow = (index: number) => {
    setRows((r) => r.filter((_, i) => i !== index));
    // Row errors are keyed by position, which just shifted
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !key.startsWith("recipe_items."))));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;

    const nextErrors: Record<string, string> = {};
    if (!variant) nextErrors.product_variant_id = "Select a product";
    if (rows.length === 0) nextErrors.recipe_items = "Add at least one raw material";
    rows.forEach((row, index) => {
      if (!row.quantity || Number(row.quantity) <= 0) nextErrors[`recipe_items.${index}.quantity`] = "Enter a quantity above zero";
    });
    costRows.forEach((row, index) => {
      if (!row.cost_type_id) nextErrors[`recipe_costs.${index}.cost_type_id`] = "Select a cost";
      if (row.amount === "" || Number(row.amount) < 0) nextErrors[`recipe_costs.${index}.amount`] = "Enter an amount";
    });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const payload = {
      product_variant_id: variant!.id,
      remarks: remarks.trim() || null,
      is_active: Number(status),
      recipe_items: rows.map((row) => ({ raw_material_id: row.raw_material_id, quantity: Number(row.quantity) })),
      recipe_costs: costRows.map((row) => ({
        type: row.type ?? CHARGE_PER_UNIT,
        cost_type_id: row.cost_type_id,
        supplier_id: row.supplier_id ?? null,
        amount: Number(row.amount),
      })),
    };

    try {
      setSaving(true);
      if (recipeId) await api.put(`/recipes/${recipeId}`, payload);
      else await api.post("/recipes", payload);
      toast.success(recipeId ? "Recipe updated successfully" : "Recipe created successfully");
      onOpenChange(false);
      onSaved();
    } catch (err) {
      console.error("Failed to save recipe", err);
      toast.error(errorMessage(err, "Failed to save recipe"));
      setErrors(fieldErrors(err));
    } finally {
      setSaving(false);
    }
  };

  const errorClass = (key: string) => (errors[key] ? "border-red-500 focus-visible:ring-red-500" : "");
  const title = readOnly ? "Recipe" : recipeId ? "Edit Recipe" : "Add Recipe";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Don't focus the product search on open, or its dropdown opens straight away */}
      <DialogContent className="sm:max-w-[900px] max-h-[90vh] overflow-y-auto" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="py-12 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5 pt-2">
            {/* Product */}
            <div className="space-y-2">
              <Label htmlFor="recipe-variant-search">
                Product {!readOnly && <span className="text-red-500">*</span>}
              </Label>
              {variant ? (
                <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 px-4 py-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/40">
                    {variant.image_url ? (
                      <img src={variant.image_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <Package className="h-4 w-4 text-muted-foreground" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{variantTitle(variant)}</div>
                    <div className="text-xs text-muted-foreground">
                      <span className="font-mono">{variant.sku}</span>
                      {sellingPrice !== null && ` · Sells at ${formatMoney(sellingPrice)}`}
                    </div>
                  </div>
                  {!readOnly && (
                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8" title="Change product" onClick={() => setVariant(null)}>
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ) : (
                <SearchPicker<ProductVariant>
                  id="recipe-variant-search"
                  placeholder="Find a manufactured product by name, code or SKU..."
                  search={searchVariants}
                  itemKey={(v) => v.id}
                  onSelect={(v) => {
                    setVariant(v);
                    clearError("product_variant_id");
                  }}
                  emptyText='No manufactured products found. Tick "Manufactured" on a product first.'
                  renderItem={(v) => (
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-muted/40">
                        {v.image_url ? (
                          <img src={v.image_url} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <Package className="h-3.5 w-3.5 text-muted-foreground" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{variantTitle(v)}</div>
                        <div className="text-xs text-muted-foreground font-mono">{v.sku}</div>
                      </div>
                    </div>
                  )}
                />
              )}
              {errors.product_variant_id && <p className="text-xs text-destructive">{errors.product_variant_id}</p>}
            </div>

            {/* Raw materials */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <Label>Raw materials for one unit {!readOnly && <span className="text-red-500">*</span>}</Label>
                  {!readOnly && (
                    <p className="text-xs text-muted-foreground">
                      Fractions are fine: if 1 m of cloth makes 4 pouches, enter 0.25 m.
                    </p>
                  )}
                </div>
                {!readOnly && (
                  <div className="w-full sm:w-72">
                    <SearchPicker<Recipe>
                      id="recipe-copy-search"
                      placeholder="Copy from another recipe..."
                      search={searchRecipes}
                      itemKey={(recipe) => recipe.id}
                      onSelect={copyFrom}
                      emptyText="No other recipes found."
                      renderItem={(recipe) => (
                        <div className="flex items-center gap-2">
                          <Copy className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium">
                              {recipe.product_variant ? variantTitle(recipe.product_variant) : `Recipe #${recipe.id}`}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {recipe.items_count ?? recipe.items?.length ?? 0} raw materials
                            </div>
                          </div>
                        </div>
                      )}
                    />
                  </div>
                )}
              </div>

              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm text-left">
                  <thead className="bg-muted/50 text-muted-foreground text-xs">
                    <tr>
                      <th className="px-4 py-2 font-medium">RAW MATERIAL</th>
                      <th className="px-4 py-2 font-medium w-40">QTY PER UNIT</th>
                      {canViewCost && <th className="px-4 py-2 font-medium text-right">AVG COST</th>}
                      {canViewCost && <th className="px-4 py-2 font-medium text-right">COST</th>}
                      {!readOnly && <th className="px-2 py-2 w-28"></th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={5} className={`px-4 py-6 text-center ${errors.recipe_items ? "text-destructive" : "text-muted-foreground"}`}>
                          {errors.recipe_items || "No raw materials yet."}
                        </td>
                      </tr>
                    ) : (
                      rows.map((row, index) => {
                        const quantityKey = `recipe_items.${index}.quantity`;
                        const materialKey = `recipe_items.${index}.raw_material_id`;
                        return (
                          <tr key={row.raw_material_id}>
                            <td className="px-4 py-2 align-top">
                              <div className="flex items-center gap-2">
                                <Layers className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                                <div className="min-w-0">
                                  <div className="font-medium">{row.name}</div>
                                  <div className="text-xs text-muted-foreground font-mono">
                                    {row.code}
                                    {row.deleted && <span className="ml-2 font-sans text-destructive">Deleted</span>}
                                  </div>
                                </div>
                              </div>
                              {errors[materialKey] && <p className="text-xs text-destructive mt-1">{errors[materialKey]}</p>}
                            </td>
                            <td className="px-4 py-2 align-top">
                              {readOnly ? (
                                <span className="whitespace-nowrap">{formatQty(row.quantity)} {row.unit}</span>
                              ) : (
                                <>
                                  <div className="flex items-center gap-1.5">
                                    <Input
                                      type="number"
                                      min="0"
                                      step="any"
                                      placeholder="0"
                                      className={`h-8 ${errorClass(quantityKey)}`}
                                      value={row.quantity}
                                      onChange={(e) => updateRow(index, e.target.value)}
                                    />
                                    <span className="text-xs text-muted-foreground">{row.unit}</span>
                                  </div>
                                  {errors[quantityKey] && <p className="text-xs text-destructive mt-1">{errors[quantityKey]}</p>}
                                </>
                              )}
                            </td>
                            {canViewCost && (
                              <td className="px-4 py-2 align-top text-right whitespace-nowrap text-muted-foreground">
                                {row.average_cost > 0 ? formatMoney(row.average_cost) : "-"}
                              </td>
                            )}
                            {canViewCost && (
                              <td className="px-4 py-2 align-top text-right whitespace-nowrap">
                                {formatMoney((Number(row.quantity) || 0) * row.average_cost)}
                              </td>
                            )}
                            {!readOnly && (
                              <td className="px-2 py-2 align-top">
                                <div className="flex items-center">
                                  <Button type="button" variant="ghost" size="icon" className="h-8 w-7" title="Move up" aria-label="Move up"
                                    disabled={index === 0} onClick={() => moveRow(index, -1)}>
                                    <ChevronUp className="h-4 w-4" />
                                  </Button>
                                  <Button type="button" variant="ghost" size="icon" className="h-8 w-7" title="Move down" aria-label="Move down"
                                    disabled={index === rows.length - 1} onClick={() => moveRow(index, 1)}>
                                    <ChevronDown className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-red-500 hover:text-red-600"
                                    title="Remove"
                                    onClick={() => removeRow(index)}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {!readOnly && (
                <div className="max-w-xl">
                  <SearchPicker<RawMaterial>
                    id="recipe-raw-material-search"
                    placeholder="Add a raw material by name, code or category..."
                    search={searchRawMaterials}
                    itemKey={(rawMaterial) => rawMaterial.id}
                    onSelect={addRawMaterial}
                    isDisabled={rawMaterialAdded}
                    emptyText="No raw materials found. Add one on the Raw Materials page."
                    renderItem={(rawMaterial) => (
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-border bg-amber-50 dark:bg-amber-900/20">
                          <Layers className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium">{rawMaterial.name}</div>
                          <div className="text-xs text-muted-foreground">
                            <span className="font-mono">{rawMaterial.code}</span> · {rawMaterial.unit}
                            {!rawMaterial.is_active && <span> · Inactive</span>}
                            {rawMaterialAdded(rawMaterial) && <span> · Already added</span>}
                          </div>
                        </div>
                      </div>
                    )}
                  />
                </div>
              )}
            </div>

            {/* Cost lines (labour, cutting...) */}
            {canViewCost && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <Label>Production Steps</Label>
                    {!readOnly && (
                      <p className="text-xs text-muted-foreground">
                        The steps to make one unit, in order (cutting, sewing, printing, packing...). "Done by" is optional: pick
                        the supplier who usually does it, or leave it to decide on the production order (in-house unless a
                        supplier is picked there). Charged per unit (piece rate), per batch (e.g. a setup charge), or
                        Salary for in-house staff on a monthly salary (no product cost).
                      </p>
                    )}
                  </div>
                  <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setCostTypesOpen(true)}>
                    <Settings2 className="mr-1 h-3.5 w-3.5" /> Step Types
                  </Button>
                </div>
                <CostLinesEditor
                  rows={costRows}
                  onChange={(next) => {
                    setCostRows(next);
                    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !key.startsWith("recipe_costs."))));
                  }}
                  costTypes={costTypes}
                  errors={errors}
                  errorPrefix="recipe_costs"
                  amountLabel="AMOUNT"
                  withChargeType
                  uniqueTypes
                  suppliers={stepSuppliers}
                  noSupplierLabel="Decide in production"
                  maxRows={MAX_RECIPE_COSTS}
                  addLabel="Add Step"
                  emptyText={costTypes.length === 0 ? "No step types yet. Add them with Step Types." : "No steps."}
                  readOnly={readOnly}
                />
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="recipe-status">Status</Label>
                {readOnly ? (
                  <div className="text-sm">{status === "1" ? "Active" : "Inactive"}</div>
                ) : (
                  <select
                    id="recipe-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className={`${selectClass} border-input`}
                  >
                    <option value="1">Active</option>
                    <option value="0">Inactive</option>
                  </select>
                )}
              </div>

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="recipe-remarks">Remarks</Label>
                {readOnly ? (
                  <div className="text-sm whitespace-pre-wrap text-muted-foreground">{remarks || "-"}</div>
                ) : (
                  <Textarea
                    id="recipe-remarks"
                    placeholder="e.g. Steps, sizes or notes for whoever makes it"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    className={errorClass("remarks")}
                  />
                )}
                {errors.remarks && <p className="text-xs text-destructive">{errors.remarks}</p>}
              </div>
            </div>

            {canViewCost && (
              <div className="ml-auto w-full max-w-xs space-y-1 rounded-lg bg-muted/40 px-4 py-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Materials</span>
                  <span>{formatMoney(materialCost)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Steps</span>
                  <span>{formatMoney(otherCost)}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-1 font-semibold">
                  <span>Estimated cost per unit</span>
                  <span>{formatMoney(unitCost)}</span>
                </div>
                {sellingPrice !== null && sellingPrice > 0 && (
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Margin at {formatMoney(sellingPrice)}</span>
                    <span className={sellingPrice - unitCost < 0 ? "text-red-600 dark:text-red-400" : "text-green-600 dark:text-green-400"}>
                      {formatMoney(sellingPrice - unitCost)} ({Math.round(((sellingPrice - unitCost) / sellingPrice) * 100)}%)
                    </span>
                  </div>
                )}
                <p className="pt-1 text-[11px] text-muted-foreground">
                  At today's average raw material costs.
                  {batchCost > 0 && ` Plus ${formatMoney(batchCost)} per batch, spread over the batch.`}
                </p>
              </div>
            )}

            <DialogFooter className="pt-4 border-t border-border">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
                {readOnly ? "Close" : "Cancel"}
              </Button>
              {!readOnly && (
                <Button type="submit" disabled={saving}>
                  {saving ? (
                    <>
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Saving...
                    </>
                  ) : recipeId ? "Update Recipe" : "Save Recipe"}
                </Button>
              )}
            </DialogFooter>
          </form>
        )}
      </DialogContent>
      <CostTypesDialog open={costTypesOpen} onOpenChange={setCostTypesOpen} onChanged={reloadCostTypes} />
    </Dialog>
  );
}
