import { Fragment, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Building2, Loader2, Package, Pencil, Trash2, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import PermissionGuard from "@/components/PermissionGuard";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import { ProductVariant, formatMoney, formatQty, selectClass, variantTitle } from "@/pages/catalogue/catalogue";
import SearchPicker from "@/pages/orders/SearchPicker";
import ProductBrowsePicker from "@/pages/orders/ProductBrowsePicker";
import NewCustomerDialog from "@/pages/orders/NewCustomerDialog";
import DiscountInput from "@/pages/orders/DiscountInput";
import { usePermission } from "@/hooks/usePermission";
import ItemCustomizations, { AddCustomizationButton } from "@/pages/customizations/ItemCustomizations";
import {
  CustomizationRow,
  customizationPayload,
  customizationRowFor,
  customizationRowsFrom,
  customizationsTotal,
  useCustomizations,
} from "@/pages/customizations/customizations";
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
import {
  CustomerSummary,
  DISCOUNT_TYPE_AMOUNT,
  DISCOUNT_TYPE_PERCENTAGE,
  NewCustomer,
  PRICE_TYPE_RETAIL,
  PRICE_TYPE_WHOLESALE,
  PRICE_TYPES,
} from "@/pages/orders/orders";
import { Quotation, canEditQuotation, defaultValidUntil } from "./quotations";

interface ItemRow {
  key: string;
  id: number | null;
  product_variant_id: number;
  title: string;
  sku: string;
  image_url: string | null;
  // Current stock, for information only: a quotation holds no stock
  stock: number;
  selling_price: string | null;
  wholesale_price: string | null;
  price_type: number;
  unit_price: string;
  quantity: string;
  discount_type: number;
  discount_value: string;
  remarks: string;
  // Printing, branding and extras added to this line
  customizations: CustomizationRow[];
}

interface QuotationFormState {
  customer: CustomerSummary | null;
  valid_until: string;
  discount_type: number;
  discount_value: string;
  delivery_fee: string;
  remarks: string;
}

const emptyForm = (): QuotationFormState => ({
  customer: null,
  valid_until: defaultValidUntil(),
  discount_type: DISCOUNT_TYPE_AMOUNT,
  discount_value: "",
  delivery_fee: "",
  remarks: "",
});

// Create and edit page for a quotation: /quotations/create and /quotations/:quotationId/edit
export default function QuotationForm() {
  const params = useParams();
  const quotationId = params.quotationId ? Number(params.quotationId) : null;
  const navigate = useNavigate();
  const { user: authUser } = useAuth();
  const tenantId = getEffectiveTenantId(authUser);
  const backToList = () => navigate("/quotations");

  const [form, setForm] = useState<QuotationFormState>(emptyForm);
  const [rows, setRows] = useState<ItemRow[]>([]);
  const [code, setCode] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);

  const [isNewCustomerOpen, setIsNewCustomerOpen] = useState(false);
  const [itemPickMode, setItemPickMode] = useState<ItemPickMode>(savedItemPickMode);
  // A customer added in the modal; it is only created when the quotation is saved
  const [newCustomer, setNewCustomer] = useState<NewCustomer | null>(null);
  const canCustomize = usePermission("view customization");
  const { customizations } = useCustomizations(Boolean(tenantId) && canCustomize);

  useEffect(() => {
    if (!tenantId) return;
    setErrors({});
    setNewCustomer(null);

    if (!quotationId) {
      setForm(emptyForm());
      setRows([]);
      setCode("");
      return;
    }

    setLoading(true);
    api
      .get(`/quotations/${quotationId}`)
      .then((res) => {
        const quotation: Quotation = res.data?.data;
        if (!canEditQuotation(quotation)) {
          toast.error(`Quotation ${quotation.code} is converted to an order, so it can't be edited.`);
          backToList();
          return;
        }
        setCode(quotation.code);
        setForm({
          customer: quotation.customer ?? null,
          valid_until: quotation.valid_until || "",
          discount_type: quotation.discount_type,
          discount_value: Number(quotation.discount_value) ? String(Number(quotation.discount_value)) : "",
          delivery_fee: Number(quotation.delivery_fee) ? String(Number(quotation.delivery_fee)) : "",
          remarks: quotation.remarks || "",
        });
        setRows((quotation.items || []).map((item) => ({
          key: `item-${item.id}`,
          id: item.id,
          product_variant_id: item.product_variant_id,
          title: item.variant_name ? `${item.product_name} - ${item.variant_name}` : item.product_name,
          sku: item.sku,
          image_url: item.product_variant?.image_url ?? null,
          stock: Number(item.product_variant?.stock_quantity ?? 0),
          selling_price: item.product_variant?.selling_price ?? null,
          wholesale_price: item.product_variant?.wholesale_price ?? null,
          price_type: item.price_type,
          unit_price: String(Number(item.unit_price)),
          quantity: String(Number(item.quantity)),
          discount_type: item.discount_type,
          discount_value: Number(item.discount_value) ? String(Number(item.discount_value)) : "",
          remarks: item.remarks || "",
          customizations: customizationRowsFrom(item.customizations, true),
        })));
      })
      .catch((err) => {
        console.error("Failed to load quotation", err);
        toast.error(errorMessage(err, "Failed to load quotation"));
        backToList();
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quotationId, tenantId]);

  const searchCustomers = async (term: string): Promise<CustomerSummary[]> => {
    const res = await api.get("/customers", { params: { search: term || undefined, is_active: 1, per_page: 10 } });
    return res.data?.data?.data || [];
  };

  const searchVariants = async (term: string): Promise<ProductVariant[]> => {
    const res = await api.get("/product-variants", { params: { search: term || undefined, is_active: 1, per_page: 10 } });
    return res.data?.data?.data || [];
  };

  const clearCustomerErrors = () => {
    setErrors((e) => Object.fromEntries(
      Object.entries(e).filter(([key]) => key !== "customer_id" && !key.startsWith("customer."))
    ));
  };

  const selectNewCustomer = (customer: NewCustomer) => {
    setNewCustomer(customer);
    setForm((f) => ({ ...f, customer: null }));
    clearCustomerErrors();
  };

  const selectCustomer = (customer: CustomerSummary) => {
    setNewCustomer(null);
    setForm((f) => ({ ...f, customer }));
    clearCustomerErrors();
  };

  const addVariant = (variant: ProductVariant) => {
    setRows((current) => [
      ...current,
      {
        key: `variant-${variant.id}-${Date.now()}`,
        id: null,
        product_variant_id: variant.id,
        title: variantTitle(variant),
        sku: variant.sku,
        image_url: variant.image_url,
        stock: Number(variant.stock_quantity),
        selling_price: variant.selling_price,
        wholesale_price: variant.wholesale_price,
        price_type: PRICE_TYPE_RETAIL,
        unit_price: variant.selling_price !== null ? String(Number(variant.selling_price)) : "",
        quantity: "1",
        discount_type: DISCOUNT_TYPE_AMOUNT,
        discount_value: "",
        remarks: "",
        customizations: [],
      },
    ]);
    setErrors((e) => {
      const next = { ...e };
      delete next.quotation_items;
      return next;
    });
  };

  const updateRow = (key: string, changes: Partial<ItemRow>) => {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...changes } : row)));
  };

  const changePriceType = (row: ItemRow, priceType: number) => {
    const price = priceType === PRICE_TYPE_WHOLESALE ? row.wholesale_price : row.selling_price;
    updateRow(row.key, {
      price_type: priceType,
      unit_price: price !== null ? String(Number(price)) : row.unit_price,
    });
  };

  const removeRow = (key: string) => {
    setRows((current) => current.filter((row) => row.key !== key));
    // Row errors are keyed by position, so they no longer line up
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith("quotation_items."))));
  };

  // Stock doesn't matter on a quotation, but each variant goes on it once
  const unavailableReason = (variant: ProductVariant) =>
    rows.some((row) => row.product_variant_id === variant.id) ? "Already added" : null;

  const changeItemPickMode = (mode: ItemPickMode) => {
    setItemPickMode(mode);
    try {
      localStorage.setItem(ITEM_PICK_MODE_KEY, mode);
    } catch {
      // Not remembered when storage is unavailable
    }
  };

  // The product and its customizations; the line discount is taken from both, as on the backend
  const lineGross = (row: ItemRow) =>
    round2(toNumber(row.unit_price) * toNumber(row.quantity) + customizationsTotal(row.customizations, toNumber(row.quantity)));
  const lineDiscount = (row: ItemRow) => discountAmount(row.discount_type, row.discount_value, lineGross(row));
  const lineTotal = (row: ItemRow) => round2(lineGross(row) - lineDiscount(row));
  const subtotal = round2(rows.reduce((sum, row) => sum + lineTotal(row), 0));
  const discount = discountAmount(form.discount_type, form.discount_value, subtotal);
  const deliveryFee = toNumber(form.delivery_fee);
  const total = round2(subtotal - discount + deliveryFee);

  const validate = () => {
    const next: Record<string, string> = {};
    if (!form.customer && !newCustomer) next.customer_id = "Select or add a customer.";
    if (rows.length === 0) next.quotation_items = "Add at least one item.";
    rows.forEach((row, i) => {
      if (row.unit_price === "" || toNumber(row.unit_price) < 0) next[`quotation_items.${i}.unit_price`] = "Enter a price.";
      if (toNumber(row.quantity) <= 0) next[`quotation_items.${i}.quantity`] = "Enter a quantity.";
      const rowDiscountError = discountError(row.discount_type, row.discount_value, lineGross(row), "The discount can't be more than the line total.");
      if (rowDiscountError) next[`quotation_items.${i}.discount_value`] = rowDiscountError;
      row.customizations.forEach((line, j) => {
        if (!line.customization_id) next[`quotation_items.${i}.customizations.${j}.customization_id`] = "Select a customization.";
        if (line.unit_price === "" || toNumber(line.unit_price) < 0) next[`quotation_items.${i}.customizations.${j}.unit_price`] = "Enter a price.";
      });
    });
    const quotationDiscountError = discountError(form.discount_type, form.discount_value, subtotal, "The discount can't be more than the items total.");
    if (quotationDiscountError) next.discount_value = quotationDiscountError;
    if (deliveryFee < 0) next.delivery_fee = "The delivery fee can't be negative.";
    return next;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validate();
    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      toast.error("Please fix the highlighted fields");
      return;
    }

    const payload = {
      ...(newCustomer
        ? {
          customer: {
            name: newCustomer.name,
            phone: newCustomer.phone,
            phone_other: newCustomer.phone_other || null,
            email: newCustomer.email || null,
            address: newCustomer.address || null,
            city: newCustomer.city || null,
            remarks: newCustomer.remarks || null,
          },
        }
        : { customer_id: form.customer?.id }),
      valid_until: form.valid_until || null,
      discount_type: form.discount_type,
      discount_value: toNumber(form.discount_value),
      delivery_fee: deliveryFee,
      remarks: form.remarks.trim() || null,
      quotation_items: rows.map((row) => ({
        ...(row.id ? { id: row.id } : {}),
        product_variant_id: row.product_variant_id,
        price_type: row.price_type,
        unit_price: toNumber(row.unit_price),
        quantity: toNumber(row.quantity),
        discount_type: row.discount_type,
        discount_value: toNumber(row.discount_value),
        remarks: row.remarks.trim() || null,
        customizations: customizationPayload(row.customizations),
      })),
    };

    try {
      setSubmitLoading(true);
      if (quotationId) await api.put(`/quotations/${quotationId}`, payload);
      else await api.post("/quotations", payload);
      toast.success(quotationId ? "Quotation updated successfully" : "Quotation created successfully");
      backToList();
    } catch (err) {
      console.error("Failed to save quotation", err);
      const serverErrors = fieldErrors(err);
      setErrors(serverErrors);
      // Problems with the new customer are fixed in its modal
      if (newCustomer && Object.keys(serverErrors).some((key) => key.startsWith("customer."))) {
        setIsNewCustomerOpen(true);
      }
      toast.error(Object.values(serverErrors)[0] || errorMessage(err, "Failed to save quotation"));
    } finally {
      setSubmitLoading(false);
    }
  };

  const errorClass = (key: string) => (errors[key] ? "border-red-500 focus-visible:ring-red-500" : "");
  const fieldError = (key: string) => errors[key] && <p className="text-xs text-destructive">{errors[key]}</p>;

  const header = (
    <div className="flex items-center gap-4">
      <Button variant="ghost" size="icon" onClick={backToList} title="Back to quotations">
        <ArrowLeft className="h-4 w-4" />
      </Button>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">
          {quotationId ? `Edit Quotation${code ? ` ${code}` : ""}` : "New Quotation"}
        </h1>
        <p className="text-sm text-muted-foreground">
          Price the items for a customer. Nothing leaves stock until it becomes an order.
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
          <p>Select a tenant from the header to make quotations.</p>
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
        {/* Customer */}
        <Card className="space-y-3 p-6 shadow-[var(--shadow-soft)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Customer <span className="text-red-500">*</span></h3>
            {!newCustomer && (
              <PermissionGuard requires="create customer">
                <Button type="button" variant="outline" size="sm" onClick={() => setIsNewCustomerOpen(true)}>
                  <UserPlus className="mr-1.5 h-4 w-4" /> New Customer
                </Button>
              </PermissionGuard>
            )}
          </div>

          {newCustomer ? (
            <div className="flex items-center justify-between gap-3 rounded-md bg-muted/30 px-3 py-2">
              <div className="text-sm">
                <span className="font-medium">{newCustomer.name}</span>
                <span className="ml-2 inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                  New
                </span>
                <span className="ml-2 text-muted-foreground">{newCustomer.phone}</span>
                <span className="ml-2 text-xs text-muted-foreground">Saved with the quotation</span>
                {Object.keys(errors).some((key) => key.startsWith("customer.")) && (
                  <p className="text-xs text-destructive">Some of the customer's details need fixing.</p>
                )}
              </div>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  title="Edit customer details"
                  onClick={() => setIsNewCustomerOpen(true)}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  title="Remove customer"
                  onClick={() => setNewCustomer(null)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ) : form.customer ? (
            <div className="flex items-center justify-between gap-3 rounded-md bg-muted/30 px-3 py-2">
              <div className="text-sm">
                <span className="font-medium">{form.customer.name}</span>
                <span className="ml-2 font-mono text-xs text-muted-foreground">{form.customer.code}</span>
                {form.customer.phone && <span className="ml-2 text-muted-foreground">{form.customer.phone}</span>}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                title="Change customer"
                onClick={() => setForm({ ...form, customer: null })}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <SearchPicker<CustomerSummary>
              id="quotation-customer"
              placeholder="Search customers by name, code or phone..."
              search={searchCustomers}
              itemKey={(customer) => customer.id}
              onSelect={selectCustomer}
              emptyText="No customers found. Add a new one."
              renderItem={(customer) => (
                <div className="flex items-center justify-between gap-3">
                  <span>
                    <span className="font-medium">{customer.name}</span>
                    <span className="ml-2 font-mono text-xs text-muted-foreground">{customer.code}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">{customer.phone}</span>
                </div>
              )}
            />
          )}
          {fieldError("customer_id")}

          <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="valid-until">Valid Until</Label>
              <Input
                id="valid-until"
                type="date"
                value={form.valid_until}
                onChange={(e) => setForm({ ...form, valid_until: e.target.value })}
                className={errorClass("valid_until")}
              />
              {fieldError("valid_until") || (
                <p className="text-xs text-muted-foreground">Printed on the quotation. Leave empty for no expiry.</p>
              )}
            </div>
          </div>
        </Card>

        {/* Items */}
        <Card className="space-y-3 p-6 shadow-[var(--shadow-soft)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold">Items <span className="text-red-500">*</span></h3>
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
          </div>

          <div className="max-w-2xl">
            {itemPickMode === "browse" ? (
              <ProductBrowsePicker unavailableReason={unavailableReason} onSelect={addVariant} />
            ) : (
              <SearchPicker<ProductVariant>
                id="quotation-item-search"
                placeholder="Add a product by name, code or SKU..."
                search={searchVariants}
                itemKey={(variant) => variant.id}
                onSelect={addVariant}
                isDisabled={(variant) => unavailableReason(variant) !== null}
                emptyText="No active products found."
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
                        <span className="font-mono">{variant.sku}</span> · {formatMoney(variant.selling_price)} ·{" "}
                        {formatQty(variant.stock_quantity)} in stock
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
                  <th className="px-3 py-2 font-medium w-[130px]">PRICE TYPE</th>
                  <th className="px-3 py-2 font-medium w-[130px]">UNIT PRICE</th>
                  <th className="px-3 py-2 font-medium w-[110px]">QTY</th>
                  <th className="px-3 py-2 font-medium w-[170px]">DISCOUNT</th>
                  <th className="px-3 py-2 font-medium w-[200px]">REMARKS</th>
                  <th className="px-3 py-2 font-medium text-right w-[120px]">TOTAL</th>
                  <th className="px-3 py-2 w-[44px]"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className={`px-3 py-8 text-center ${errors.quotation_items ? "text-destructive" : "text-muted-foreground"}`}>
                      {errors.quotation_items || "Search above to add products to the quotation."}
                    </td>
                  </tr>
                ) : (
                  rows.map((row, index) => (
                    <Fragment key={row.key}>
                    <tr className="align-top">
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-muted/40">
                            {row.image_url ? (
                              <img src={row.image_url} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <Package className="h-4 w-4 text-muted-foreground" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium">{row.title}</div>
                            <div className="text-xs text-muted-foreground">
                              <span className="font-mono">{row.sku}</span> · {formatQty(row.stock)} in stock
                            </div>
                            {errors[`quotation_items.${index}.product_variant_id`] && (
                              <p className="text-xs text-destructive">{errors[`quotation_items.${index}.product_variant_id`]}</p>
                            )}
                            {canCustomize && row.customizations.length === 0 && (
                              <AddCustomizationButton
                                disabled={!customizations.some((c) => c.is_active)}
                                onClick={() => {
                                  const first = customizations.find((c) => c.is_active);
                                  if (first) updateRow(row.key, { customizations: [customizationRowFor(first)] });
                                }}
                              />
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={row.price_type}
                          onChange={(e) => changePriceType(row, Number(e.target.value))}
                          className={`${selectClass} border-input h-9`}
                        >
                          {Object.entries(PRICE_TYPES).map(([value, label]) => (
                            <option
                              key={value}
                              value={value}
                              disabled={Number(value) === PRICE_TYPE_WHOLESALE && row.wholesale_price === null}
                            >
                              {label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          className={`h-9 ${errorClass(`quotation_items.${index}.unit_price`)}`}
                          value={row.unit_price}
                          onChange={(e) => updateRow(row.key, { unit_price: e.target.value })}
                        />
                        {fieldError(`quotation_items.${index}.unit_price`)}
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          type="number"
                          min="0"
                          step="any"
                          className={`h-9 ${errorClass(`quotation_items.${index}.quantity`)}`}
                          value={row.quantity}
                          onChange={(e) => updateRow(row.key, { quantity: e.target.value })}
                        />
                        {fieldError(`quotation_items.${index}.quantity`)}
                      </td>
                      <td className="px-3 py-2">
                        <DiscountInput
                          discountType={row.discount_type}
                          discountValue={row.discount_value}
                          onChange={(changes) => updateRow(row.key, changes)}
                          size="sm"
                          invalid={!!errors[`quotation_items.${index}.discount_value`]}
                        />
                        {fieldError(`quotation_items.${index}.discount_value`)}
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          className="h-9"
                          placeholder="e.g. name to print"
                          value={row.remarks}
                          onChange={(e) => updateRow(row.key, { remarks: e.target.value })}
                        />
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <div className="font-medium leading-9">{formatMoney(lineTotal(row))}</div>
                        {lineDiscount(row) > 0 && (
                          <div className="text-xs text-muted-foreground line-through">{formatMoney(lineGross(row))}</div>
                        )}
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
                    <ItemCustomizations
                      rows={row.customizations}
                      itemQuantity={toNumber(row.quantity)}
                      customizations={customizations}
                      onChange={(lines) => updateRow(row.key, { customizations: lines })}
                      errorPrefix={`quotation_items.${index}.customizations`}
                      errors={errors}
                      colSpan={8}
                    />
                    </Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {rows.length > 0 && fieldError("quotation_items")}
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
                <Label htmlFor="delivery-fee">Delivery Fee</Label>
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
                  <p className="text-xs text-muted-foreground">Optional. Carried to the order when it is converted.</p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="quotation-remarks">Remarks</Label>
              <Textarea
                id="quotation-remarks"
                rows={2}
                placeholder="Internal notes, not printed on the quotation"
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
              <span className="text-muted-foreground">Delivery fee</span>
              <span>{formatMoney(deliveryFee)}</span>
            </div>
            <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
              <span>Total</span>
              <span>{formatMoney(total)}</span>
            </div>
          </div>
        </Card>

        {errors.status && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{errors.status}</p>
        )}

        <div className="flex items-center justify-end gap-4">
          <Button type="button" variant="outline" onClick={backToList} disabled={submitLoading}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitLoading} className="shadow-[var(--shadow-elegant)]">
            {submitLoading ? (
              <>
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Saving...
              </>
            ) : quotationId ? (
              "Save Changes"
            ) : (
              "Create Quotation"
            )}
          </Button>
        </div>
      </form>

      <NewCustomerDialog
        open={isNewCustomerOpen}
        onOpenChange={setIsNewCustomerOpen}
        initial={newCustomer}
        serverErrors={Object.fromEntries(
          Object.entries(errors)
            .filter(([key]) => key.startsWith("customer."))
            .map(([key, message]) => [key.slice("customer.".length), message])
        )}
        onSave={selectNewCustomer}
      />
    </div>
  );
}
