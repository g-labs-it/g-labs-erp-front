import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AlertTriangle, ArrowLeft, Building2, ChevronDown, ChevronUp, ClipboardList, Layers, Loader2, Package, Settings2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { usePermission } from "@/hooks/usePermission";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import SearchPicker from "@/pages/orders/SearchPicker";
import { formatDate, ORDER_STATUS_STYLES, STATUS_CONFIRMED, STATUS_IN_PRODUCTION, STATUS_PENDING } from "@/pages/orders/orders";
import { ProductVariant, formatMoney, formatQty, variantTitle } from "@/pages/catalogue/catalogue";
import { RawMaterial } from "@/pages/raw-materials/rawMaterials";
import { Recipe } from "@/pages/recipes/recipes";
import CostLinesEditor from "@/pages/cost-types/CostLinesEditor";
import ExtraCostsEditor from "@/pages/cost-types/ExtraCostsEditor";
import CostTypesDialog from "@/pages/cost-types/CostTypesDialog";
import {
  CostLineRow,
  ExtraCostRow,
  MAX_PRODUCTION_COSTS,
  StepSupplier,
  lineTotal,
  newCostLineKey,
  useCostTypes,
  useStepSuppliers,
} from "@/pages/cost-types/costTypes";
import {
  LinkedOrder,
  PRODUCTION_COST_EXTRA,
  PRODUCTION_COST_PER_UNIT,
  PRODUCTION_MAX_ITEMS,
  PRODUCTION_STATUS_COMPLETED,
  PRODUCTION_STATUS_DRAFT,
  PRODUCTION_STATUS_IN_PROGRESS,
  ProductionOrder,
} from "./production";

interface ItemRow {
  raw_material_id: number;
  code: string;
  name: string;
  unit: string;
  average_cost: number;
  stock: number;
  deleted: boolean;
  // Per finished unit, so the line follows the batch quantity until it's typed over
  per_unit: number | null;
  touched: boolean;
  quantity: string;
  // In progress: the saved line's id and how much has already left stock (it can only go up)
  id?: number;
  issued?: number;
  // What the issued quantity cost when it left stock
  issued_cost?: number;
}

// Why a step of an order in progress can't change any more, or undefined when it still can
const stepLock = (cost: { done_date: string | null; supplier_bill?: { code: string } | null; supplier_bill_id: number | null }) =>
  cost.supplier_bill_id !== null
    ? `On supplier bill ${cost.supplier_bill?.code ?? ""}`.trim()
    : cost.done_date !== null
      ? `Done ${formatDate(cost.done_date)}`
      : undefined;

// What is still to leave stock on a line: all of it on a new line, the rise on an issued one
const toIssue = (row: { quantity: string; issued?: number }) => Math.max((Number(row.quantity) || 0) - (row.issued ?? 0), 0);

// Customer orders still waiting to be made (ProductionOrderConstant::LINKABLE_ORDER_STATUSES)
const LINKABLE_ORDER_STATUSES = [STATUS_PENDING, STATUS_CONFIRMED, STATUS_IN_PRODUCTION];

const roundQty = (value: number) => Math.round(value * 1000) / 1000;

// The page for a new production order (/production/create) or for editing a draft or an order in
// progress (/production/:productionOrderId/edit). A customer order's "Make N" opens it with
// ?order_id=&product_variant_id=&quantity= to make that item to order
export default function ProductionForm() {
  const params = useParams();
  const productionOrderId = params.productionOrderId ? Number(params.productionOrderId) : null;
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user: authUser } = useAuth();
  const tenantId = getEffectiveTenantId(authUser);
  const backToList = () => navigate("/production");
  const initial = !productionOrderId && searchParams.get("order_id") && searchParams.get("product_variant_id")
    ? {
      orderId: Number(searchParams.get("order_id")),
      productVariantId: Number(searchParams.get("product_variant_id")),
      quantity: Number(searchParams.get("quantity")) || 1,
    }
    : null;

  const canSave = usePermission(productionOrderId ? "edit production order" : "create production order");
  const canMoveStatus = usePermission("update production order status");
  // Costs are purchase information, so only those who can see purchases see them
  const canViewCost = usePermission("view purchase");
  const { costTypes, reload: reloadCostTypes } = useCostTypes(Boolean(tenantId) && canViewCost);
  const [costTypesOpen, setCostTypesOpen] = useState(false);

  const [loading, setLoading] = useState(false);
  // Editing an order in progress: the product and order stay, issued raw materials only go up, and steps
  // done or on a supplier bill are locked
  const [inProgress, setInProgress] = useState(false);
  const [saving, setSaving] = useState<number | null>(null);
  const [variant, setVariant] = useState<ProductVariant | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [rows, setRows] = useState<ItemRow[]>([]);
  // Cost lines are per unit (from the recipe); extra costs are for this batch only
  // Production steps, in order, each per unit (times the quantity), once for this batch, or by
  // salaried staff (no cost); and one-off extra costs (transport to a supplier)
  const [costRows, setCostRows] = useState<CostLineRow[]>([]);
  const [extraRows, setExtraRows] = useState<ExtraCostRow[]>([]);
  const [plannedDate, setPlannedDate] = useState("");
  // Manufacturing suppliers a production step can be given to (plus any already on the draft)
  const [currentSuppliers, setCurrentSuppliers] = useState<StepSupplier[]>([]);
  const stepSuppliers = useStepSuppliers(Boolean(tenantId) && canViewCost, currentSuppliers);
  const [order, setOrder] = useState<LinkedOrder | null>(null);
  const [remarks, setRemarks] = useState("");
  const [recipeNote, setRecipeNote] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!tenantId) return;
    setErrors({});
    setRecipeNote(null);
    if (!productionOrderId) {
      setInProgress(false);
      setVariant(null);
      setQuantity("1");
      setRows([]);
      setCostRows([]);
      setExtraRows([]);
      setPlannedDate("");
      setOrder(null);
      setRemarks("");
      if (initial) {
        setQuantity(String(initial.quantity));
        api.get(`/orders/${initial.orderId}`)
          .then((res) => setOrder(res.data?.data ?? null))
          .catch((err) => {
            console.error("Failed to load customer order", err);
            toast.error(errorMessage(err, "Failed to load the customer order"));
          });
        api.get(`/product-variants/${initial.productVariantId}`)
          .then((res) => selectVariant(res.data?.data, initial.quantity))
          .catch((err) => {
            console.error("Failed to load product", err);
            toast.error(errorMessage(err, "Failed to load the product"));
          });
      }
      return;
    }

    let cancelled = false;
    setLoading(true);
    api.get(`/production-orders/${productionOrderId}`)
      .then((res) => {
        if (cancelled) return;
        const productionOrder: ProductionOrder = res.data?.data;
        const batch = Number(productionOrder.quantity) || 1;
        const started = productionOrder.status === PRODUCTION_STATUS_IN_PROGRESS;
        setInProgress(started);
        setVariant(productionOrder.product_variant ?? null);
        setQuantity(String(Number(productionOrder.quantity)));
        setRows((productionOrder.items || []).map((item) => ({
          raw_material_id: item.raw_material_id,
          code: item.raw_material?.code ?? "",
          name: item.raw_material?.name ?? "Unknown raw material",
          unit: item.raw_material?.unit ?? "",
          average_cost: Number(item.raw_material?.average_cost ?? 0),
          stock: Number(item.raw_material?.stock_quantity ?? 0),
          deleted: Boolean(item.raw_material?.deleted_at),
          per_unit: Number(item.quantity) / batch,
          touched: false,
          quantity: String(Number(item.quantity)),
          ...(started ? { id: item.id, issued: Number(item.quantity), issued_cost: Number(item.total_cost ?? 0) } : {}),
        })));
        // A per-unit line keeps its amount per unit; a batch line its amount for the batch
        const toRow = (cost: NonNullable<ProductionOrder["costs"]>[number]): CostLineRow => ({
          key: newCostLineKey(),
          cost_type_id: cost.cost_type_id,
          description: cost.description || "",
          amount: String(Number((cost.type === PRODUCTION_COST_PER_UNIT ? cost.unit_amount : cost.amount) ?? 0)),
          supplier_id: cost.supplier_id,
          type: cost.type,
          // A per-unit line covering the whole batch stays empty, so it follows the quantity; a per-batch
          // line keeps the units it was given, and so does a locked line
          quantity: cost.quantity === null ? ""
            : cost.type === PRODUCTION_COST_PER_UNIT && Number(cost.quantity) === batch && !stepLock(cost) ? ""
            : String(Number(cost.quantity)),
          ...(started ? { id: cost.id, locked: stepLock(cost) } : {}),
        });
        // Keep a supplier on the draft listed even if it was since deactivated
        const onDraft = (productionOrder.costs || [])
          .filter((cost) => cost.supplier)
          .map((cost) => ({ id: cost.supplier!.id, name: cost.supplier!.name, is_active: cost.supplier!.is_active }));
        setCurrentSuppliers(onDraft);
        setCostRows((productionOrder.costs || []).map(toRow));
        setExtraRows((productionOrder.extra_costs || []).map((extra) => ({
          key: newCostLineKey(),
          description: extra.description,
          amount: String(Number(extra.amount)),
        })));
        setPlannedDate(productionOrder.planned_date || "");
        setOrder(productionOrder.order ?? null);
        setRemarks(productionOrder.remarks || "");
      })
      .catch((err) => {
        console.error("Failed to load production order", err);
        toast.error(errorMessage(err, "Failed to load production order"));
        backToList();
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, productionOrderId, searchParams]);

  const batch = Number(quantity) || 0;
  const materialCost = useMemo(
    // What was issued at its cost, plus what is still to leave stock at today's average
    () => rows.reduce((sum, row) => sum + (row.issued_cost ?? 0) + toIssue(row) * row.average_cost, 0),
    [rows]
  );
  const stepsTotal = costRows.reduce((sum, row) => sum + lineTotal(row, batch), 0);
  const extrasTotal = extraRows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  const totalCost = materialCost + stepsTotal + extrasTotal;
  // What the suppliers' steps add up to
  const outsourcedTotal = costRows.filter((row) => row.supplier_id).reduce((sum, row) => sum + lineTotal(row, batch), 0);
  const shortRows = rows.filter((row) => toIssue(row) > row.stock);

  const clearError = (key: string) =>
    setErrors((e) => {
      if (!e[key]) return e;
      const next = { ...e };
      delete next[key];
      return next;
    });

  // Cost errors are keyed by position across both tables, which just shifted
  const clearCostErrors = () =>
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !key.startsWith("production_costs."))));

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

  const searchOrders = async (term: string): Promise<LinkedOrder[]> => {
    const res = await api.get("/orders", {
      params: { search: term || undefined, status: LINKABLE_ORDER_STATUSES, per_page: 10 },
    });
    return res.data?.data?.data || [];
  };

  // Fills the raw materials and cost lines from the product's recipe, scaled to the batch
  const selectVariant = async (selected: ProductVariant, batchSize?: number) => {
    setVariant(selected);
    clearError("product_variant_id");
    try {
      const res = await api.get("/recipes", { params: { product_variant_id: selected.id, per_page: 1 } });
      const recipe: Recipe | undefined = res.data?.data?.data?.[0];
      if (!recipe) {
        setRecipeNote("This product has no recipe yet. Add the raw materials by hand, or add a recipe on the Recipes page.");
        return;
      }
      const size = batchSize ?? (Number(quantity) || 1);
      setRows((recipe.items || []).map((item) => ({
        raw_material_id: item.raw_material_id,
        code: item.raw_material?.code ?? "",
        name: item.raw_material?.name ?? "Unknown raw material",
        unit: item.raw_material?.unit ?? "",
        average_cost: Number(item.raw_material?.average_cost ?? 0),
        stock: Number(item.raw_material?.stock_quantity ?? 0),
        deleted: Boolean(item.raw_material?.deleted_at),
        per_unit: Number(item.quantity),
        touched: false,
        quantity: String(roundQty(Number(item.quantity) * size)),
      })));
      // The recipe's steps and costs in order, per unit or per batch, with who usually does each step
      setCostRows((recipe.costs || []).map((cost) => ({
        key: newCostLineKey(),
        cost_type_id: cost.cost_type_id,
        description: "",
        amount: String(Number(cost.amount)),
        supplier_id: cost.supplier_id ?? null,
        type: cost.type ?? PRODUCTION_COST_PER_UNIT,
      })));
      setCurrentSuppliers((recipe.costs || []).filter((cost) => cost.supplier).map((cost) => ({
        id: cost.supplier!.id,
        name: cost.supplier!.name,
        is_active: cost.supplier!.is_active,
      })));
      setRecipeNote(recipe.is_active ? null : "Filled from an inactive recipe. Check the raw materials.");
      clearError("production_items");
    } catch (err) {
      console.error("Failed to load recipe", err);
      toast.error(errorMessage(err, "Failed to load the recipe"));
    }
  };

  // Lines that haven't been typed over follow the batch quantity
  const changeQuantity = (value: string) => {
    setQuantity(value);
    clearError("quantity");
    const size = Number(value);
    if (!size || size <= 0) return;
    // An issued line never drops below what has left stock
    setRows((r) => r.map((row) =>
      row.per_unit !== null && !row.touched
        ? { ...row, quantity: String(Math.max(roundQty(row.per_unit * size), row.issued ?? 0)) }
        : row
    ));
  };

  const rawMaterialAdded = (rawMaterial: RawMaterial) =>
    rows.some((row) => row.raw_material_id === rawMaterial.id);

  const addRawMaterial = (rawMaterial: RawMaterial) => {
    if (rawMaterialAdded(rawMaterial)) return;
    if (rows.length >= PRODUCTION_MAX_ITEMS) {
      toast.error(`A production order can have up to ${PRODUCTION_MAX_ITEMS} raw materials.`);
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
        stock: Number(rawMaterial.stock_quantity ?? 0),
        deleted: false,
        per_unit: null,
        touched: true,
        quantity: "",
      },
    ]);
    clearError("production_items");
  };

  const updateRow = (index: number, value: string) => {
    setRows((r) => r.map((row, i) => (i === index ? { ...row, quantity: value, touched: true } : row)));
    clearError(`production_items.${index}.quantity`);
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
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !key.startsWith("production_items."))));
  };

  const removeRow = (index: number) => {
    setRows((r) => r.filter((_, i) => i !== index));
    // Row errors are keyed by position, which just shifted
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !key.startsWith("production_items."))));
  };

  const submit = async (status: number) => {
    const nextErrors: Record<string, string> = {};
    if (!variant) nextErrors.product_variant_id = "Select a product";
    if (!batch || batch <= 0) nextErrors.quantity = "Enter a quantity above zero";
    if (rows.length === 0) nextErrors.production_items = "Add at least one raw material";
    rows.forEach((row, index) => {
      if (!row.quantity || Number(row.quantity) <= 0) nextErrors[`production_items.${index}.quantity`] = "Enter a quantity above zero";
      else if (row.issued !== undefined && Number(row.quantity) < row.issued) {
        nextErrors[`production_items.${index}.quantity`] = `${formatQty(row.issued)} has already been issued. Use Return unused to give some back.`;
      }
    });
    extraRows.forEach((row, index) => {
      if (!row.description.trim()) nextErrors[`production_extras.${index}.description`] = "Describe the cost";
      if (row.amount === "" || Number(row.amount) < 0) nextErrors[`production_extras.${index}.amount`] = "Enter an amount";
    });
    costRows.forEach((row, index) => {
      if (!row.cost_type_id) nextErrors[`production_costs.${index}.cost_type_id`] = "Select a step";
      if (row.amount === "" || Number(row.amount) < 0) nextErrors[`production_costs.${index}.amount`] = "Enter an amount";
    });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const payload: Record<string, unknown> = {
      product_variant_id: variant!.id,
      quantity: batch,
      planned_date: plannedDate || null,
      order_id: order?.id ?? null,
      remarks: remarks.trim() || null,
      production_items: rows.map((row) => ({
        ...(row.id ? { id: row.id } : {}),
        raw_material_id: row.raw_material_id,
        quantity: Number(row.quantity),
      })),
      production_costs: costRows.map((row) => ({
        ...(row.id ? { id: row.id } : {}),
        type: row.type ?? PRODUCTION_COST_PER_UNIT,
        cost_type_id: row.cost_type_id,
        supplier_id: row.supplier_id ?? null,
        description: row.description.trim() || null,
        amount: Number(row.amount),
        // Per unit: empty is the whole batch. Per batch: the units it covers when part of a split step
        quantity: [PRODUCTION_COST_PER_UNIT, PRODUCTION_COST_EXTRA].includes(row.type ?? PRODUCTION_COST_PER_UNIT) && row.quantity
          ? Number(row.quantity)
          : null,
      })),
      production_extras: extraRows.map((row) => ({ description: row.description.trim(), amount: Number(row.amount) })),
    };
    if (!productionOrderId) payload.status = status;

    try {
      setSaving(status);
      const res = productionOrderId
        ? await api.put(`/production-orders/${productionOrderId}`, payload)
        : await api.post("/production-orders", payload);
      toast.success(
        productionOrderId
          ? "Production order updated"
          : status === PRODUCTION_STATUS_COMPLETED
            ? "Production completed and stock updated"
            : status === PRODUCTION_STATUS_IN_PROGRESS
              ? "Production started and raw materials taken out of stock"
              : "Production order saved as draft"
      );
      if (res.data?.data?.order_note) toast.info(res.data.data.order_note);
      // Back to the list with the saved order open
      navigate(`/production?view=${res.data?.data?.id ?? productionOrderId}`);
    } catch (err) {
      console.error("Failed to save production order", err);
      const errs = fieldErrors(err);
      toast.error(errs.status || errorMessage(err, "Failed to save production order"));
      setErrors(errs);
    } finally {
      setSaving(null);
    }
  };

  const errorClass = (key: string) => (errors[key] ? "border-red-500 focus-visible:ring-red-500" : "");
  const busy = saving !== null;

  const header = (
    <div className="flex items-center gap-4">
      <Button variant="ghost" size="icon" onClick={backToList} title="Back to production">
        <ArrowLeft className="h-4 w-4" />
      </Button>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{productionOrderId ? "Edit Production Order" : "New Production Order"}</h1>
        <p className="text-sm text-muted-foreground">
          {inProgress
            ? "In progress: change the quantity, add raw materials, or change steps not done yet."
            : productionOrderId
            ? "Change the draft before its raw materials leave stock."
            : "Pick the product, how it's made and the raw materials for the batch."}
        </p>
      </div>
    </div>
  );

  if (!tenantId) {
    return (
      <div className="space-y-6">
        {header}
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-12 text-center text-muted-foreground">
          <Building2 className="h-8 w-8" />
          <p>Select a tenant from the header to plan production.</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (canSave) submit(PRODUCTION_STATUS_DRAFT);
            }}
            className="space-y-6"
          >
            <Card className="space-y-4 p-6 shadow-[var(--shadow-soft)]">
            <div className="grid grid-cols-1 md:grid-cols-[1fr_160px] gap-4">
              {/* Product */}
              <div className="space-y-2">
                <Label htmlFor="production-variant-search">
                  Product to make <span className="text-red-500">*</span>
                </Label>
                {variant ? (
                  <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 px-4 py-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/40">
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
                        {variant.stock_quantity !== undefined && ` · ${formatQty(variant.stock_quantity)} in stock`}
                      </div>
                    </div>
                    {!inProgress && (
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" title="Change product" onClick={() => setVariant(null)}>
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ) : (
                  <SearchPicker<ProductVariant>
                    id="production-variant-search"
                    placeholder="Find a manufactured product by name, code or SKU..."
                    search={searchVariants}
                    itemKey={(v) => v.id}
                    onSelect={(v) => selectVariant(v)}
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
                {recipeNote && <p className="text-xs text-amber-600 dark:text-amber-400">{recipeNote}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="production-quantity">
                  Quantity <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="production-quantity"
                  type="number"
                  min="0"
                  step="any"
                  value={quantity}
                  onChange={(e) => changeQuantity(e.target.value)}
                  className={errorClass("quantity")}
                />
                {errors.quantity && <p className="text-xs text-destructive">{errors.quantity}</p>}
              </div>
            </div>

            </Card>

            {/* Raw materials */}
            <Card className="space-y-2 p-6 shadow-[var(--shadow-soft)]">
              <div>
                <Label>Raw materials for the whole batch <span className="text-red-500">*</span></Label>
                <p className="text-xs text-muted-foreground">
                  {inProgress
                    ? "Already issued. Raise a quantity or add a raw material, and the extra leaves stock when you update. To give some back, use Return unused on the production order."
                    : "Filled from the recipe and follows the quantity. Change a line to allow for wastage."}
                </p>
              </div>

              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm text-left">
                  <thead className="bg-muted/50 text-muted-foreground text-xs">
                    <tr>
                      <th className="px-4 py-2 font-medium">RAW MATERIAL</th>
                      <th className="px-4 py-2 font-medium w-44">QUANTITY</th>
                      <th className="px-4 py-2 font-medium text-right">IN STOCK</th>
                      {canViewCost && <th className="px-4 py-2 font-medium text-right">EST. COST</th>}
                      <th className="px-2 py-2 w-28"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={5} className={`px-4 py-6 text-center ${errors.production_items ? "text-destructive" : "text-muted-foreground"}`}>
                          {errors.production_items || "Pick a product to fill these from its recipe."}
                        </td>
                      </tr>
                    ) : (
                      rows.map((row, index) => {
                        const quantityKey = `production_items.${index}.quantity`;
                        const materialKey = `production_items.${index}.raw_material_id`;
                        const short = toIssue(row) > row.stock;
                        return (
                          <tr key={row.raw_material_id}>
                            <td className="px-4 py-2 align-top">
                              <div className="flex items-center gap-2">
                                <Layers className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                                <div className="min-w-0">
                                  <div className="font-medium">{row.name}</div>
                                  <div className="text-xs text-muted-foreground font-mono">
                                    {row.code}
                                    {row.per_unit !== null && (
                                      <span className="font-sans"> · {formatQty(row.per_unit)} {row.unit} each</span>
                                    )}
                                    {row.deleted && <span className="ml-2 font-sans text-destructive">Deleted</span>}
                                  </div>
                                </div>
                              </div>
                              {errors[materialKey] && <p className="text-xs text-destructive mt-1">{errors[materialKey]}</p>}
                            </td>
                            <td className="px-4 py-2 align-top">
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
                              {row.issued !== undefined && (
                                <p className="text-xs text-muted-foreground mt-1">
                                  {formatQty(row.issued)} issued{toIssue(row) > 0 && `, ${formatQty(roundQty(toIssue(row)))} more to issue`}
                                </p>
                              )}
                              {errors[quantityKey] && <p className="text-xs text-destructive mt-1">{errors[quantityKey]}</p>}
                            </td>
                            <td className={`px-4 py-2 align-top text-right whitespace-nowrap ${short ? "text-red-600 dark:text-red-400 font-medium" : "text-muted-foreground"}`}>
                              {formatQty(row.stock)} {row.unit}
                              {short && <div className="text-xs font-normal">Short by {formatQty(roundQty(toIssue(row) - row.stock))}</div>}
                            </td>
                            {canViewCost && (
                              <td className="px-4 py-2 align-top text-right whitespace-nowrap">
                                {formatMoney((row.issued_cost ?? 0) + toIssue(row) * row.average_cost)}
                              </td>
                            )}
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
                                {/* An issued line can't be removed: what's unused goes back through Return unused */}
                                {row.issued === undefined && (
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
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="max-w-xl">
                <SearchPicker<RawMaterial>
                  id="production-raw-material-search"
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
                          <span className="font-mono">{rawMaterial.code}</span> · {formatQty(rawMaterial.stock_quantity)} {rawMaterial.unit} in stock
                          {rawMaterialAdded(rawMaterial) && <span> · Already added</span>}
                        </div>
                      </div>
                    </div>
                  )}
                />
              </div>

              {shortRows.length > 0 && (
                <p className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Not enough stock of {shortRows.map((row) => row.name).join(", ")}.{" "}
                  {inProgress ? "Buy more before adding it." : "You can save a draft, but it can't be started until you buy more."}
                </p>
              )}
            </Card>

            {canViewCost && (
              <Card className="space-y-4 p-6 shadow-[var(--shadow-soft)]">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <Label>Production Steps</Label>
                      <p className="text-xs text-muted-foreground">
                        From the recipe; change them for this batch. Charged per unit (times the quantity), per batch, or
                        Salary for salaried in-house staff (no cost). Give a step to a supplier under "Done by", or split it
                        between suppliers with the split button (e.g. 150 each) and give each line its own rate.
                      </p>
                    </div>
                    <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setCostTypesOpen(true)}>
                      <Settings2 className="mr-1 h-3.5 w-3.5" /> Step Types
                    </Button>
                  </div>
                  <CostLinesEditor
                    rows={costRows}
                    onChange={(next) => {
                      setCostRows(next);
                      clearCostErrors();
                    }}
                    costTypes={costTypes}
                    errors={errors}
                    errorPrefix="production_costs"
                    amountLabel="AMOUNT"
                    withChargeType
                    multiplier={batch}
                    withSplit
                    withDescription
                    suppliers={stepSuppliers}
                    maxRows={MAX_PRODUCTION_COSTS}
                    addLabel="Add Step"
                    emptyText="No steps."
                  />
                </div>
                <div className="space-y-2">
                  <div>
                    <Label>Extra Costs</Label>
                    <p className="text-xs text-muted-foreground">
                      One-off costs of this batch that aren't a step, e.g. transport to a supplier or a courier for materials.
                    </p>
                  </div>
                  <ExtraCostsEditor
                    rows={extraRows}
                    onChange={(next) => {
                      setExtraRows(next);
                      setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !key.startsWith("production_extras."))));
                    }}
                    errors={errors}
                  />
                </div>
              </Card>
            )}

            <Card className="p-6 shadow-[var(--shadow-soft)]">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="production-date">Planned Date</Label>
                <Input
                  id="production-date"
                  type="date"
                  value={plannedDate}
                  onChange={(e) => setPlannedDate(e.target.value)}
                  className={errorClass("planned_date")}
                />
                {errors.planned_date && <p className="text-xs text-destructive">{errors.planned_date}</p>}
              </div>

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="production-order-search">For Customer Order (optional)</Label>
                {order ? (
                  <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 px-4 py-2.5">
                    <ClipboardList className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <span className="font-mono font-medium">{order.code}</span>
                      {order.customer && <span className="text-muted-foreground"> · {order.customer.name}</span>}
                    </div>
                    {order.status_label && (
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${ORDER_STATUS_STYLES[order.status] || ""}`}>
                        {order.status_label}
                      </span>
                    )}
                    {!inProgress && (
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" title="Unlink order" onClick={() => setOrder(null)}>
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ) : inProgress ? (
                  <p className="text-sm text-muted-foreground">Not made for a customer order.</p>
                ) : (
                  <SearchPicker<LinkedOrder>
                    id="production-order-search"
                    placeholder="Made to order? Find the order by code, customer or phone..."
                    search={searchOrders}
                    itemKey={(o) => o.id}
                    onSelect={(o) => {
                      setOrder(o);
                      clearError("order_id");
                    }}
                    emptyText="No pending, confirmed or in-production orders found."
                    renderItem={(o) => (
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-medium">{o.code}</span>
                        <span className="min-w-0 flex-1 truncate text-muted-foreground">{o.customer?.name}</span>
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${ORDER_STATUS_STYLES[o.status] || ""}`}>
                          {o.status_label}
                        </span>
                      </div>
                    )}
                  />
                )}
                {errors.order_id && <p className="text-xs text-destructive">{errors.order_id}</p>}
              </div>

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="production-remarks">Remarks</Label>
                <Textarea
                  id="production-remarks"
                  placeholder="e.g. Who is making it, or notes for the batch"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className={errorClass("remarks")}
                />
                {errors.remarks && <p className="text-xs text-destructive">{errors.remarks}</p>}
              </div>
            </div>
            </Card>

            {canViewCost && (
              <div className="ml-auto w-full max-w-xs space-y-1 rounded-lg bg-muted/40 px-4 py-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Materials</span>
                  <span>{formatMoney(materialCost)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Steps</span>
                  <span>{formatMoney(stepsTotal)}</span>
                </div>
                {extrasTotal > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Extra costs</span>
                    <span>{formatMoney(extrasTotal)}</span>
                  </div>
                )}
                {outsourcedTotal > 0 && (
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Of which done by suppliers</span>
                    <span>{formatMoney(outsourcedTotal)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-border pt-1 font-semibold">
                  <span>Estimated total</span>
                  <span>{formatMoney(totalCost)}</span>
                </div>
                {batch > 0 && (
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Per unit</span>
                    <span>{formatMoney(totalCost / batch)}</span>
                  </div>
                )}
                <p className="pt-1 text-[11px] text-muted-foreground">
                  {inProgress
                    ? "Issued raw materials at what they cost; anything added at today's average costs."
                    : "Estimated at today's average costs. The real cost is set when you start production."}
                </p>
              </div>
            )}

            {errors.status && <p className="text-sm text-destructive text-right">{errors.status}</p>}

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button type="button" variant="outline" onClick={backToList} disabled={busy}>
                Cancel
              </Button>
              {canSave && (
                <Button type="submit" variant={productionOrderId || !canMoveStatus ? "default" : "outline"} disabled={busy}>
                  {saving === PRODUCTION_STATUS_DRAFT && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                  {productionOrderId ? "Update" : "Save Draft"}
                </Button>
              )}
              {canSave && !productionOrderId && canMoveStatus && (
                <>
                  <Button type="button" variant="outline" disabled={busy} onClick={() => submit(PRODUCTION_STATUS_IN_PROGRESS)}>
                    {saving === PRODUCTION_STATUS_IN_PROGRESS && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                    Save & Start
                  </Button>
                  <Button type="button" disabled={busy} onClick={() => submit(PRODUCTION_STATUS_COMPLETED)}>
                    {saving === PRODUCTION_STATUS_COMPLETED && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                    Save & Complete
                  </Button>
                </>
              )}
            </div>
          </form>
      <CostTypesDialog open={costTypesOpen} onOpenChange={setCostTypesOpen} onChanged={reloadCostTypes} />
    </div>
  );
}
