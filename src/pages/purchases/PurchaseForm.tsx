import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Building2, FileText, ImageIcon, Layers, Loader2, Package, PackageCheck, Paperclip, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import PermissionGuard from "@/components/PermissionGuard";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import { ProductVariant, formatMoney, formatQty, variantTitle } from "@/pages/catalogue/catalogue";
import SearchPicker from "@/pages/orders/SearchPicker";
import ProductBrowsePicker from "@/pages/orders/ProductBrowsePicker";
import DiscountInput from "@/pages/orders/DiscountInput";
import {
  ITEM_PICK_MODES,
  ITEM_PICK_MODE_KEY,
  ItemPickMode,
  discountAmount,
  discountError,
  round2,
  savedItemPickMode,
  toNumber,
} from "@/pages/orders/formHelpers";
import { DISCOUNT_TYPE_AMOUNT, DISCOUNT_TYPE_PERCENTAGE } from "@/pages/orders/orders";
import { RawMaterial } from "@/pages/raw-materials/rawMaterials";
import PurchaseAttachments from "./PurchaseAttachments";
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_MAX_PER_PURCHASE,
  ATTACHMENT_MAX_SIZE_MB,
  PurchaseAttachment,
  attachmentError,
  formatFileSize,
  uploadPurchaseAttachments,
  PURCHASE_STATUS_DRAFT,
  PURCHASE_STATUS_ORDERED,
  PURCHASE_STATUS_RECEIVED,
  Purchase,
  SUPPLIER_TYPE_RAW_MATERIAL,
  SupplierSummary,
  canEditPurchase,
  todayDate,
} from "./purchases";

// What a purchase line is: a product variant or a raw material
type ItemKind = "product" | "raw";

interface ItemRow {
  key: string;
  id: number | null;
  kind: ItemKind;
  product_variant_id: number | null;
  raw_material_id: number | null;
  title: string;
  sku: string;
  image_url: string | null;
  unit: string;
  // Current stock, for information
  stock: number;
  unit_cost: string;
  quantity: string;
}

interface PurchaseFormState {
  supplier: SupplierSummary | null;
  purchase_date: string;
  supplier_reference: string;
  discount_type: number;
  discount_value: string;
  delivery_fee: string;
  remarks: string;
}

const emptyForm = (): PurchaseFormState => ({
  supplier: null,
  purchase_date: todayDate(),
  supplier_reference: "",
  discount_type: DISCOUNT_TYPE_AMOUNT,
  discount_value: "",
  delivery_fee: "",
  remarks: "",
});

// Create and edit page for a purchase: /purchases/create and /purchases/:purchaseId/edit
export default function PurchaseForm() {
  const params = useParams();
  const purchaseId = params.purchaseId ? Number(params.purchaseId) : null;
  const navigate = useNavigate();
  const { user: authUser } = useAuth();
  const tenantId = getEffectiveTenantId(authUser);
  const backToList = () => navigate("/purchases");

  const [form, setForm] = useState<PurchaseFormState>(emptyForm);
  const [rows, setRows] = useState<ItemRow[]>([]);
  const [code, setCode] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  // The status a new purchase is being saved as, while the request runs
  const [savingAs, setSavingAs] = useState<number | null>(null);
  const [itemPickMode, setItemPickMode] = useState<ItemPickMode>(savedItemPickMode);
  const [itemKind, setItemKind] = useState<ItemKind>("product");
  // Scanned invoices: picked files are uploaded once a new purchase is saved; an edited purchase
  // manages its saved files directly
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [attachments, setAttachments] = useState<PurchaseAttachment[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!tenantId) return;
    setErrors({});

    if (!purchaseId) {
      setForm(emptyForm());
      setRows([]);
      setCode("");
      setPendingFiles([]);
      return;
    }

    setLoading(true);
    api
      .get(`/purchases/${purchaseId}`)
      .then((res) => {
        const purchase: Purchase = res.data?.data;
        if (!canEditPurchase(purchase)) {
          toast.error(`Purchase ${purchase.code} is ${purchase.status_label.toLowerCase()}, so it can't be edited.`);
          backToList();
          return;
        }
        setCode(purchase.code);
        setAttachments(purchase.attachments || []);
        setForm({
          supplier: purchase.supplier ?? null,
          purchase_date: purchase.purchase_date,
          supplier_reference: purchase.supplier_reference || "",
          discount_type: purchase.discount_type,
          discount_value: Number(purchase.discount_value) ? String(Number(purchase.discount_value)) : "",
          delivery_fee: Number(purchase.delivery_fee) ? String(Number(purchase.delivery_fee)) : "",
          remarks: purchase.remarks || "",
        });
        setRows((purchase.items || []).map((item) => ({
          key: `item-${item.id}`,
          id: item.id,
          kind: item.raw_material_id ? "raw" : "product",
          product_variant_id: item.product_variant_id,
          raw_material_id: item.raw_material_id,
          title: item.variant_name ? `${item.product_name} - ${item.variant_name}` : item.product_name,
          sku: item.sku,
          image_url: item.product_variant?.image_url ?? null,
          unit: item.raw_material?.unit ?? "",
          stock: Number(item.raw_material?.stock_quantity ?? item.product_variant?.stock_quantity ?? 0),
          unit_cost: String(Number(item.unit_cost)),
          quantity: String(Number(item.quantity)),
        })));
      })
      .catch((err) => {
        console.error("Failed to load purchase", err);
        toast.error(errorMessage(err, "Failed to load purchase"));
        backToList();
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [purchaseId, tenantId]);

  const searchSuppliers = async (term: string): Promise<SupplierSummary[]> => {
    const res = await api.get("/suppliers", {
      params: { search: term || undefined, type: SUPPLIER_TYPE_RAW_MATERIAL, is_active: 1, per_page: 10 },
    });
    return res.data?.data?.data || [];
  };

  // Only products marked as purchasable can be bought
  const searchVariants = async (term: string): Promise<ProductVariant[]> => {
    const res = await api.get("/product-variants", {
      params: { search: term || undefined, is_active: 1, is_purchasable: 1, per_page: 10 },
    });
    return res.data?.data?.data || [];
  };

  const searchRawMaterials = async (term: string): Promise<RawMaterial[]> => {
    const res = await api.get("/raw-materials", { params: { search: term || undefined, is_active: 1, per_page: 10 } });
    return res.data?.data?.data || [];
  };

  const selectSupplier = (supplier: SupplierSummary) => {
    setForm((f) => ({ ...f, supplier }));
    setErrors((e) => {
      const next = { ...e };
      delete next.supplier_id;
      return next;
    });
  };

  const addRow = (row: ItemRow) => {
    setRows((current) => [...current, row]);
    setErrors((e) => {
      const next = { ...e };
      delete next.purchase_items;
      return next;
    });
  };

  const addVariant = (variant: ProductVariant) => addRow({
    key: `variant-${variant.id}-${Date.now()}`,
    id: null,
    kind: "product",
    product_variant_id: variant.id,
    raw_material_id: null,
    title: variantTitle(variant),
    sku: variant.sku,
    image_url: variant.image_url,
    unit: variant.product?.unit ?? "",
    stock: Number(variant.stock_quantity),
    unit_cost: "",
    quantity: "1",
  });

  const addRawMaterial = (rawMaterial: RawMaterial) => addRow({
    key: `raw-${rawMaterial.id}-${Date.now()}`,
    id: null,
    kind: "raw",
    product_variant_id: null,
    raw_material_id: rawMaterial.id,
    title: rawMaterial.name,
    sku: rawMaterial.code,
    image_url: null,
    unit: rawMaterial.unit,
    stock: Number(rawMaterial.stock_quantity),
    unit_cost: "",
    quantity: "1",
  });

  const updateRow = (key: string, changes: Partial<ItemRow>) => {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...changes } : row)));
  };

  const removeRow = (key: string) => {
    setRows((current) => current.filter((row) => row.key !== key));
    // Row errors are keyed by position, so they no longer line up
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith("purchase_items."))));
  };

  // Each variant goes on a purchase once; out-of-stock ones are exactly what gets bought
  const unavailableReason = (variant: ProductVariant) =>
    rows.some((row) => row.product_variant_id === variant.id) ? "Already added" : null;
  const rawMaterialAdded = (rawMaterial: RawMaterial) => rows.some((row) => row.raw_material_id === rawMaterial.id);

  const reloadAttachments = async () => {
    if (!purchaseId) return;
    try {
      const res = await api.get(`/purchases/${purchaseId}`);
      setAttachments(res.data?.data?.attachments || []);
    } catch (err) {
      console.error("Failed to reload the files", err);
    }
  };

  const pickFiles = (fileList: FileList | null) => {
    const files = Array.from(fileList ?? []);
    if (fileInputRef.current) fileInputRef.current.value = "";
    const problem = files.map(attachmentError).find(Boolean);
    if (problem) {
      toast.error(problem);
      return;
    }
    if (pendingFiles.length + files.length > ATTACHMENT_MAX_PER_PURCHASE) {
      toast.error(`A purchase can have up to ${ATTACHMENT_MAX_PER_PURCHASE} files.`);
      return;
    }
    setPendingFiles((current) => [...current, ...files]);
  };

  const changeItemPickMode = (mode: ItemPickMode) => {
    setItemPickMode(mode);
    try {
      localStorage.setItem(ITEM_PICK_MODE_KEY, mode);
    } catch {
      // Not remembered when storage is unavailable
    }
  };

  const lineTotal = (row: ItemRow) => round2(toNumber(row.unit_cost) * toNumber(row.quantity));
  const subtotal = round2(rows.reduce((sum, row) => sum + lineTotal(row), 0));
  const discount = discountAmount(form.discount_type, form.discount_value, subtotal);
  const deliveryFee = toNumber(form.delivery_fee);
  const total = round2(subtotal - discount + deliveryFee);

  const validate = () => {
    const next: Record<string, string> = {};
    if (!form.supplier) next.supplier_id = "Select a supplier.";
    if (!form.purchase_date) next.purchase_date = "Choose the purchase date.";
    if (rows.length === 0) next.purchase_items = "Add at least one item.";
    rows.forEach((row, i) => {
      if (row.unit_cost === "" || toNumber(row.unit_cost) < 0) next[`purchase_items.${i}.unit_cost`] = "Enter the cost.";
      if (toNumber(row.quantity) <= 0) next[`purchase_items.${i}.quantity`] = "Enter a quantity.";
    });
    const purchaseDiscountError = discountError(form.discount_type, form.discount_value, subtotal, "The discount can't be more than the items total.");
    if (purchaseDiscountError) next.discount_value = purchaseDiscountError;
    if (deliveryFee < 0) next.delivery_fee = "The delivery charges can't be negative.";
    return next;
  };

  // A new purchase is saved with the chosen status; an edit keeps its status
  const save = async (status: number) => {
    const validation = validate();
    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      toast.error("Please fix the highlighted fields");
      return;
    }

    const payload = {
      supplier_id: form.supplier?.id,
      ...(purchaseId ? {} : { status }),
      purchase_date: form.purchase_date,
      supplier_reference: form.supplier_reference.trim() || null,
      discount_type: form.discount_type,
      discount_value: toNumber(form.discount_value),
      delivery_fee: deliveryFee,
      remarks: form.remarks.trim() || null,
      purchase_items: rows.map((row) => ({
        ...(row.id ? { id: row.id } : {}),
        ...(row.kind === "raw" ? { raw_material_id: row.raw_material_id } : { product_variant_id: row.product_variant_id }),
        unit_cost: toNumber(row.unit_cost),
        quantity: toNumber(row.quantity),
      })),
    };

    try {
      setSavingAs(status);
      if (purchaseId) {
        await api.put(`/purchases/${purchaseId}`, payload);
      } else {
        const res = await api.post("/purchases", payload);
        const newPurchase: Purchase = res.data?.data;
        if (pendingFiles.length > 0) {
          try {
            await uploadPurchaseAttachments(newPurchase.id, pendingFiles);
          } catch (uploadErr) {
            // The purchase is saved; the files can be added again from its details
            console.error("Failed to upload the invoice files", uploadErr);
            toast.error(
              `Purchase ${newPurchase.code} was saved, but the invoice files couldn't be uploaded: `
              + (Object.values(fieldErrors(uploadErr))[0] || errorMessage(uploadErr, "upload failed"))
              + ". Add them from the purchase details."
            );
          }
        }
      }
      toast.success(
        purchaseId
          ? "Purchase updated successfully"
          : status === PURCHASE_STATUS_RECEIVED
            ? "Purchase saved and stock received"
            : "Purchase created successfully"
      );
      backToList();
    } catch (err) {
      console.error("Failed to save purchase", err);
      const serverErrors = fieldErrors(err);
      setErrors(serverErrors);
      toast.error(Object.values(serverErrors)[0] || errorMessage(err, "Failed to save purchase"));
    } finally {
      setSavingAs(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    save(PURCHASE_STATUS_ORDERED);
  };

  const errorClass = (key: string) => (errors[key] ? "border-red-500 focus-visible:ring-red-500" : "");
  const fieldError = (key: string) => errors[key] && <p className="text-xs text-destructive">{errors[key]}</p>;
  const saving = savingAs !== null;
  const spinnerFor = (status: number) => savingAs === status && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />;

  const header = (
    <div className="flex items-center gap-4">
      <Button variant="ghost" size="icon" onClick={backToList} title="Back to purchases">
        <ArrowLeft className="h-4 w-4" />
      </Button>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">
          {purchaseId ? `Edit Purchase${code ? ` ${code}` : ""}` : "New Purchase"}
        </h1>
        <p className="text-sm text-muted-foreground">
          Record what you buy from a supplier. Stock goes up when the purchase is received.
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
          <p>Select a tenant from the header to record purchases.</p>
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

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Supplier */}
        <Card className="space-y-3 p-6 shadow-[var(--shadow-soft)]">
          <h3 className="text-sm font-semibold">Supplier <span className="text-red-500">*</span></h3>

          {form.supplier ? (
            <div className="flex items-center justify-between gap-3 rounded-md bg-muted/30 px-3 py-2">
              <div className="text-sm">
                <span className="font-medium">{form.supplier.name}</span>
                <span className="ml-2 font-mono text-xs text-muted-foreground">{form.supplier.code}</span>
                {form.supplier.phone && <span className="ml-2 text-muted-foreground">{form.supplier.phone}</span>}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                title="Change supplier"
                onClick={() => setForm({ ...form, supplier: null })}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <SearchPicker<SupplierSummary>
              id="purchase-supplier"
              placeholder="Search raw material suppliers by name, code or phone..."
              search={searchSuppliers}
              itemKey={(supplier) => supplier.id}
              onSelect={selectSupplier}
              emptyText="No active raw material suppliers found. Add one on the Suppliers page."
              renderItem={(supplier) => (
                <div className="flex items-center justify-between gap-3">
                  <span>
                    <span className="font-medium">{supplier.name}</span>
                    <span className="ml-2 font-mono text-xs text-muted-foreground">{supplier.code}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">{supplier.phone}</span>
                </div>
              )}
            />
          )}
          {fieldError("supplier_id")}

          <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="purchase-date">Purchase Date <span className="text-red-500">*</span></Label>
              <Input
                id="purchase-date"
                type="date"
                value={form.purchase_date}
                onChange={(e) => setForm({ ...form, purchase_date: e.target.value })}
                className={errorClass("purchase_date")}
              />
              {fieldError("purchase_date")}
            </div>
            <div className="space-y-2">
              <Label htmlFor="supplier-reference">Supplier Bill No.</Label>
              <Input
                id="supplier-reference"
                placeholder="e.g. INV-2041"
                value={form.supplier_reference}
                onChange={(e) => setForm({ ...form, supplier_reference: e.target.value })}
                className={errorClass("supplier_reference")}
              />
              {fieldError("supplier_reference") || (
                <p className="text-xs text-muted-foreground">The number on the supplier's bill or invoice.</p>
              )}
            </div>
          </div>
        </Card>

        {/* Items */}
        <Card className="space-y-3 p-6 shadow-[var(--shadow-soft)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="text-sm font-semibold">Items <span className="text-red-500">*</span></h3>
              <div
                role="radiogroup"
                aria-label="What to add"
                className="inline-flex h-8 items-center rounded-md border border-input bg-muted p-0.5"
              >
                {([["product", "Products"], ["raw", "Raw Materials"]] as [ItemKind, string][]).map(([kind, label]) => (
                  <button
                    key={kind}
                    type="button"
                    role="radio"
                    aria-checked={itemKind === kind}
                    onClick={() => setItemKind(kind)}
                    className={`h-full rounded px-2.5 text-xs font-semibold transition-colors ${
                      itemKind === kind ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {itemKind === "product" && (
              <div
                role="radiogroup"
                aria-label="How to add items"
                className="inline-flex h-8 items-center rounded-md border border-input bg-muted p-0.5"
              >
                {ITEM_PICK_MODES.map((mode) => {
                  const active = itemPickMode === mode.value;
                  return (
                    <button
                      key={mode.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      title={mode.title}
                      onClick={() => changeItemPickMode(mode.value)}
                      className={`h-full rounded px-2.5 text-xs font-semibold transition-colors ${
                        active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="max-w-2xl">
            {itemKind === "raw" ? (
              <SearchPicker<RawMaterial>
                id="purchase-raw-material-search"
                placeholder="Add a raw material by name, code or category..."
                search={searchRawMaterials}
                itemKey={(rawMaterial) => rawMaterial.id}
                onSelect={addRawMaterial}
                isDisabled={rawMaterialAdded}
                emptyText="No active raw materials found. Add one on the Raw Materials page."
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
            ) : itemPickMode === "browse" ? (
              <ProductBrowsePicker unavailableReason={unavailableReason} onSelect={addVariant} filters={{ is_purchasable: 1 }} />
            ) : (
              <SearchPicker<ProductVariant>
                id="purchase-item-search"
                placeholder="Add a product by name, code or SKU..."
                search={searchVariants}
                itemKey={(variant) => variant.id}
                onSelect={addVariant}
                isDisabled={(variant) => unavailableReason(variant) !== null}
                emptyText="No purchasable products found."
                renderItem={(variant) => (
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-muted/40">
                      {variant.image_url ? (
                        <img src={variant.image_url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <Package className="h-3.5 w-3.5 text-muted-foreground" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{variantTitle(variant)}</div>
                      <div className="text-xs text-muted-foreground">
                        <span className="font-mono">{variant.sku}</span> · {formatQty(variant.stock_quantity)} in stock
                        {rows.some((row) => row.product_variant_id === variant.id) && <span> · Already added</span>}
                      </div>
                    </div>
                  </div>
                )}
              />
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">PRODUCT</th>
                  <th className="px-3 py-2 font-medium w-[150px]">UNIT COST</th>
                  <th className="px-3 py-2 font-medium w-[130px]">QTY</th>
                  <th className="px-3 py-2 font-medium text-right w-[140px]">TOTAL</th>
                  <th className="px-3 py-2 w-[44px]"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className={`px-3 py-8 text-center ${errors.purchase_items ? "text-destructive" : "text-muted-foreground"}`}>
                      {errors.purchase_items || "Search above to add the products and raw materials you are buying."}
                    </td>
                  </tr>
                ) : (
                  rows.map((row, index) => (
                    <tr key={row.key} className="align-top">
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-3">
                          <div className={`flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded border border-border ${
                            row.kind === "raw" ? "bg-amber-50 dark:bg-amber-900/20" : "bg-muted/40"
                          }`}>
                            {row.image_url ? (
                              <img src={row.image_url} alt="" className="h-full w-full object-cover" />
                            ) : row.kind === "raw" ? (
                              <Layers className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                            ) : (
                              <Package className="h-4 w-4 text-muted-foreground" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium">
                              {row.title}
                              {row.kind === "raw" && (
                                <span className="ml-2 inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-900/30 dark:text-amber-400">
                                  Raw material
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              <span className="font-mono">{row.sku}</span> · {formatQty(row.stock)}{row.unit ? ` ${row.unit}` : ""} in stock
                            </div>
                            {errors[`purchase_items.${index}.product_variant_id`] && (
                              <p className="text-xs text-destructive">{errors[`purchase_items.${index}.product_variant_id`]}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="0.00"
                          className={`h-9 ${errorClass(`purchase_items.${index}.unit_cost`)}`}
                          value={row.unit_cost}
                          onChange={(e) => updateRow(row.key, { unit_cost: e.target.value })}
                        />
                        {fieldError(`purchase_items.${index}.unit_cost`)}
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          type="number"
                          min="0"
                          step="any"
                          className={`h-9 ${errorClass(`purchase_items.${index}.quantity`)}`}
                          value={row.quantity}
                          onChange={(e) => updateRow(row.key, { quantity: e.target.value })}
                        />
                        {fieldError(`purchase_items.${index}.quantity`)}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <div className="font-medium leading-9">{formatMoney(lineTotal(row))}</div>
                      </td>
                      <td className="px-3 py-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-9 w-9 text-red-500 hover:text-red-600"
                          onClick={() => removeRow(row.key)}
                          title="Remove item"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {rows.length > 0 && fieldError("purchase_items")}
        </Card>

        {/* Totals */}
        <Card className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 shadow-[var(--shadow-soft)]">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="discount">Discount</Label>
                <DiscountInput
                  id="discount"
                  discountType={form.discount_type}
                  discountValue={form.discount_value}
                  onChange={(changes) => setForm((f) => ({ ...f, ...changes }))}
                  invalid={!!errors.discount_value}
                />
                {fieldError("discount_value")}
              </div>
              <div className="space-y-2">
                <Label htmlFor="delivery-fee">Delivery Charges</Label>
                <Input
                  id="delivery-fee"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={form.delivery_fee}
                  onChange={(e) => setForm({ ...form, delivery_fee: e.target.value })}
                  className={errorClass("delivery_fee")}
                />
                {fieldError("delivery_fee") || (
                  <p className="text-xs text-muted-foreground">What the supplier charges to deliver.</p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="purchase-remarks">Remarks</Label>
              <Textarea
                id="purchase-remarks"
                rows={2}
                placeholder="Internal notes"
                value={form.remarks}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                className={errorClass("remarks")}
              />
              {fieldError("remarks")}
            </div>
          </div>

          <div className="rounded-lg border border-border bg-muted/20 p-4 text-sm space-y-2 h-fit">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Items total</span>
              <span>{formatMoney(subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                Discount{form.discount_type === DISCOUNT_TYPE_PERCENTAGE && toNumber(form.discount_value) > 0 ? ` (${toNumber(form.discount_value)}%)` : ""}
              </span>
              <span>{discount ? `- ${formatMoney(discount)}` : formatMoney(0)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Delivery charges</span>
              <span>{formatMoney(deliveryFee)}</span>
            </div>
            <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
              <span>Total</span>
              <span>{formatMoney(total)}</span>
            </div>
          </div>
        </Card>

        {/* Scanned supplier invoice */}
        <Card className="p-6 shadow-[var(--shadow-soft)]">
          {purchaseId ? (
            <PurchaseAttachments purchaseId={purchaseId} attachments={attachments} onChanged={reloadAttachments} />
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                  <Paperclip className="h-4 w-4 text-muted-foreground" /> Supplier Invoice
                </h3>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={ATTACHMENT_ACCEPT}
                  className="hidden"
                  onChange={(e) => pickFiles(e.target.files)}
                />
                {pendingFiles.length < ATTACHMENT_MAX_PER_PURCHASE && (
                  <Button type="button" size="sm" variant="outline" onClick={() => fileInputRef.current?.click()}>
                    <Upload className="mr-1.5 h-4 w-4" /> Add Files
                  </Button>
                )}
              </div>
              {pendingFiles.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border px-4 py-4 text-center text-sm text-muted-foreground">
                  Optional. Attach the scanned bill or invoice: JPG, PNG, WebP or PDF, up to {ATTACHMENT_MAX_SIZE_MB} MB each.
                </p>
              ) : (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {pendingFiles.map((file, index) => (
                    <li key={`${file.name}-${index}`} className="flex items-center gap-3 px-4 py-2 text-sm">
                      {file.type === "application/pdf" ? (
                        <FileText className="h-4 w-4 shrink-0 text-red-500" />
                      ) : (
                        <ImageIcon className="h-4 w-4 shrink-0 text-blue-500" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{file.name}</div>
                        <div className="text-xs text-muted-foreground">{formatFileSize(file.size)} · uploaded when you save</div>
                      </div>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-red-500 hover:text-red-600"
                        title="Remove file"
                        onClick={() => setPendingFiles((current) => current.filter((_, i) => i !== index))}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </Card>

        {errors.status && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{errors.status}</p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button type="button" variant="outline" onClick={backToList} disabled={saving}>
            Cancel
          </Button>
          {purchaseId ? (
            <Button type="submit" disabled={saving} className="shadow-[var(--shadow-elegant)]">
              {spinnerFor(PURCHASE_STATUS_ORDERED)} Save Changes
            </Button>
          ) : (
            <>
              <Button type="button" variant="outline" disabled={saving} onClick={() => save(PURCHASE_STATUS_DRAFT)}>
                {spinnerFor(PURCHASE_STATUS_DRAFT)} Save as Draft
              </Button>
              <Button type="submit" variant="secondary" disabled={saving}>
                {spinnerFor(PURCHASE_STATUS_ORDERED)} Save as Ordered
              </Button>
              <PermissionGuard requires="update purchase status">
                <Button
                  type="button"
                  disabled={saving}
                  onClick={() => save(PURCHASE_STATUS_RECEIVED)}
                  className="shadow-[var(--shadow-elegant)]"
                  title="Save and add the items to stock now"
                >
                  {spinnerFor(PURCHASE_STATUS_RECEIVED) || <PackageCheck className="mr-1.5 h-4 w-4" />} Save &amp; Receive Stock
                </Button>
              </PermissionGuard>
            </>
          )}
        </div>
      </form>
    </div>
  );
}
