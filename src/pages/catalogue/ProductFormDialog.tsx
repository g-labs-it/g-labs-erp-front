import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { ImagePlus, Loader2, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { usePermission } from "@/hooks/usePermission";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import {
  MAX_OPTIONS,
  Product,
  ProductCategory,
  UNITS,
  formatMoney,
  formatQty,
  selectClass,
} from "./catalogue";

interface OptionForm {
  name: string;
  values: string[];
  draft: string;
}

interface VariantRow {
  key: string;
  id: number | null;
  values: string[];
  sku: string;
  selling_price: string;
  wholesale_price: string;
  compare_at_price: string;
  opening_stock: string;
  opening_cost: string;
  stock_quantity: number;
  average_cost: number;
  is_active: boolean;
  image_url: string | null;
  imageFile: File | null;
  previewUrl: string | null;
  removeImage: boolean;
}

interface ProductForm {
  name: string;
  is_purchasable: boolean;
  is_manufacturable: boolean;
  unit: string;
  product_category_id: string;
  description: string;
  remarks: string;
  status: string;
}

const emptyForm: ProductForm = {
  name: "",
  is_purchasable: true,
  is_manufacturable: false,
  unit: "",
  product_category_id: "",
  description: "",
  remarks: "",
  status: "1",
};

const comboKey = (values: string[]) => values.map((v) => v.trim().toLowerCase()).join("|");

const newRow = (values: string[]): VariantRow => ({
  key: comboKey(values),
  id: null,
  values,
  sku: "",
  selling_price: "",
  wholesale_price: "",
  compare_at_price: "",
  opening_stock: "",
  opening_cost: "",
  stock_quantity: 0,
  average_cost: 0,
  is_active: true,
  image_url: null,
  imageFile: null,
  previewUrl: null,
  removeImage: false,
});

// Every combination of the option values, in option order: Black/Small, Black/Large, Tan/Small...
function combinations(options: OptionForm[]): string[][] {
  const usable = options.filter((o) => o.name.trim() && o.values.length > 0);
  if (usable.length === 0) return [[]];
  return usable.reduce<string[][]>(
    (acc, option) => acc.flatMap((combo) => option.values.map((value) => [...combo, value])),
    [[]]
  );
}

const cellInput = "h-8 text-xs px-2";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productId: number | null;
  categories: ProductCategory[];
  onSaved: () => void;
}

export default function ProductFormDialog({ open, onOpenChange, productId, categories, onSaved }: Props) {
  // Costs are purchase information, so only those who can see purchases see them
  const canViewCost = usePermission("view purchase");
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [options, setOptions] = useState<OptionForm[]>([]);
  // Rows keyed by option combination, so typed prices survive adding/removing option values
  const [rows, setRows] = useState<Record<string, VariantRow>>({});
  const [removedKeys, setRemovedKeys] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setRemovedKeys([]);

    if (!productId) {
      setForm(emptyForm);
      setOptions([]);
      setRows({ "": newRow([]) });
      return;
    }

    const load = async () => {
      try {
        setLoading(true);
        const res = await api.get(`/products/${productId}`);
        const product: Product = res.data?.data;
        const productOptions = product.options || [];

        setForm({
          name: product.name || "",
          is_purchasable: !!product.is_purchasable,
          is_manufacturable: !!product.is_manufacturable,
          unit: product.unit || "pcs",
          // A deleted category no longer shows up in the relation, so the product goes back to none
          product_category_id: product.category ? String(product.product_category_id) : "",
          description: product.description || "",
          remarks: product.remarks || "",
          status: String(product.is_active ?? 1),
        });
        setOptions(productOptions.map((o) => ({ name: o.name, values: o.values.map((v) => v.value), draft: "" })));

        const loaded: Record<string, VariantRow> = {};
        (product.variants || []).forEach((variant) => {
          const values = productOptions.map(
            (option) => variant.option_values?.find((v) => v.product_option_id === option.id)?.value ?? ""
          );
          const key = comboKey(values);
          loaded[key] = {
            key,
            id: variant.id,
            values,
            sku: variant.sku,
            selling_price: variant.selling_price ?? "",
            wholesale_price: variant.wholesale_price ?? "",
            compare_at_price: variant.compare_at_price ?? "",
            opening_stock: "",
            opening_cost: "",
            stock_quantity: Number(variant.stock_quantity),
            average_cost: Number(variant.average_cost),
            is_active: Boolean(variant.is_active),
            image_url: variant.image_url,
            imageFile: null,
            previewUrl: null,
            removeImage: false,
          };
        });
        setRows(loaded);

        // Combinations the product doesn't sell start out removed
        const loadedKeys = Object.keys(loaded);
        setRemovedKeys(
          combinations(productOptions.map((o) => ({ name: o.name, values: o.values.map((v) => v.value), draft: "" })))
            .map(comboKey)
            .filter((key) => !loadedKeys.includes(key))
        );
      } catch (err) {
        console.error("Failed to load product", err);
        toast.error(errorMessage(err, "Failed to load product"));
        onOpenChange(false);
      } finally {
        setLoading(false);
      }
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, productId]);

  // The variant table is always derived from the options, minus the combinations removed by hand
  const allCombos = useMemo(() => combinations(options), [options]);
  const visibleRows: VariantRow[] = useMemo(
    () =>
      allCombos
        .filter((values) => !removedKeys.includes(comboKey(values)))
        .map((values) => {
          const existing = rows[comboKey(values)];
          return existing ? { ...existing, values } : newRow(values);
        }),
    [allCombos, removedKeys, rows]
  );

  const updateRow = (row: VariantRow, patch: Partial<VariantRow>) => {
    setRows((prev) => ({ ...prev, [row.key]: { ...row, ...patch } }));
  };

  const applyFirstRowToAll = () => {
    const first = visibleRows[0];
    if (!first) return;
    setRows((prev) => {
      const next = { ...prev };
      visibleRows.slice(1).forEach((row) => {
        next[row.key] = {
          ...row,
          selling_price: first.selling_price,
          wholesale_price: first.wholesale_price,
          compare_at_price: first.compare_at_price,
        };
      });
      return next;
    });
  };

  // ---- Options ----
  const addOption = () => {
    if (options.length >= MAX_OPTIONS) return;
    setOptions([...options, { name: "", values: [], draft: "" }]);
  };

  const updateOption = (index: number, patch: Partial<OptionForm>) => {
    setOptions(options.map((o, i) => (i === index ? { ...o, ...patch } : o)));
  };

  const removeOption = (index: number) => {
    setOptions(options.filter((_, i) => i !== index));
    setRemovedKeys([]);
  };

  const addOptionValue = (index: number) => {
    const option = options[index];
    const parts = option.draft.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length === 0) return;
    const values = [...option.values];
    parts.forEach((part) => {
      if (!values.some((v) => v.toLowerCase() === part.toLowerCase())) values.push(part);
    });
    updateOption(index, { values, draft: "" });
  };

  const removeOptionValue = (index: number, value: string) => {
    updateOption(index, { values: options[index].values.filter((v) => v !== value) });
  };

  // ---- Submit ----
  const validate = () => {
    const result: Record<string, string> = {};
    if (!form.name.trim()) result.name = "Name is required";
    if (!form.unit) result.unit = "Select a unit";
    if (!form.is_purchasable && !form.is_manufacturable) result.is_purchasable = "Tick Purchased, Manufactured or both";

    const names = options.map((o) => o.name.trim().toLowerCase());
    options.forEach((option, index) => {
      if (!option.name.trim()) result[`product_options.${index}.name`] = "Option name is required";
      else if (names.indexOf(option.name.trim().toLowerCase()) !== index) result[`product_options.${index}.name`] = "Each option needs a different name";
      if (option.values.length === 0) result[`product_options.${index}.values`] = "Add at least one value";
    });

    if (visibleRows.length === 0) result.variants = "Keep at least one variant";

    visibleRows.forEach((row, index) => {
      if (row.selling_price === "") result[`product_variants.${index}.selling_price`] = "Required";
      if (row.compare_at_price !== "" && row.selling_price !== "" && Number(row.compare_at_price) <= Number(row.selling_price)) {
        result[`product_variants.${index}.compare_at_price`] = "Must be above the selling price";
      }
    });

    const skus = visibleRows.map((r) => r.sku.trim().toLowerCase());
    skus.forEach((sku, index) => {
      if (sku && skus.indexOf(sku) !== index) result[`product_variants.${index}.sku`] = "Duplicate SKU";
    });

    return result;
  };

  const buildPayload = () => {
    const data = new FormData();
    if (productId) data.append("_method", "PUT");
    data.append("name", form.name.trim());
    data.append("is_purchasable", form.is_purchasable ? "1" : "0");
    data.append("is_manufacturable", form.is_manufacturable ? "1" : "0");
    data.append("unit", form.unit);
    data.append("product_category_id", form.product_category_id);
    data.append("description", form.description.trim());
    data.append("remarks", form.remarks.trim());
    data.append("is_active", form.status);

    options.forEach((option, i) => {
      data.append(`product_options[${i}][name]`, option.name.trim());
      option.values.forEach((value, j) => data.append(`product_options[${i}][values][${j}]`, value));
    });

    visibleRows.forEach((row, i) => {
      if (row.id) data.append(`product_variants[${i}][id]`, String(row.id));
      row.values.forEach((value, j) => data.append(`product_variants[${i}][option_values][${j}]`, value));
      data.append(`product_variants[${i}][sku]`, row.sku.trim());
      data.append(`product_variants[${i}][selling_price]`, row.selling_price);
      data.append(`product_variants[${i}][wholesale_price]`, row.wholesale_price);
      data.append(`product_variants[${i}][compare_at_price]`, row.compare_at_price);
      if (!row.id) data.append(`product_variants[${i}][opening_stock]`, row.opening_stock);
      if (!row.id) data.append(`product_variants[${i}][opening_cost]`, row.opening_cost);
      data.append(`product_variants[${i}][is_active]`, row.is_active ? "1" : "0");
      if (row.imageFile) data.append(`product_variants[${i}][image]`, row.imageFile);
      else if (row.removeImage) data.append(`product_variants[${i}][remove_image]`, "1");
    });

    return data;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validate();
    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      toast.error("Please fix the highlighted fields");
      return;
    }

    try {
      setSubmitLoading(true);
      await api.post(productId ? `/products/${productId}` : "/products", buildPayload());
      toast.success(productId ? "Product updated successfully" : "Product created successfully");
      onOpenChange(false);
      onSaved();
    } catch (err) {
      console.error("Failed to save product", err);
      toast.error(errorMessage(err, "Failed to save product"));
      setErrors(fieldErrors(err));
    } finally {
      setSubmitLoading(false);
    }
  };

  const errorClass = (key: string) => (errors[key] ? "border-red-500 focus-visible:ring-red-500" : "");
  const variantErrors = Object.entries(errors).filter(([key]) => key === "product_variants" || /^product_variants\.\d+\.(option_values|id)$/.test(key));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[1100px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{productId ? "Edit Product" : "Add New Product"}</DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="py-16 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6 pt-4">
            {/* Details */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="product-name">Name <span className="text-red-500">*</span></Label>
                <Input
                  id="product-name"
                  placeholder="Leather Wallet"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className={errorClass("name")}
                />
                {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
              </div>

              <div className="space-y-2">
                <Label>How you get it <span className="text-red-500">*</span></Label>
                <div className="flex h-10 items-center gap-5">
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={form.is_purchasable}
                      onCheckedChange={(checked) => setForm({ ...form, is_purchasable: checked === true })}
                    />
                    Purchased
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={form.is_manufacturable}
                      onCheckedChange={(checked) => setForm({ ...form, is_manufacturable: checked === true })}
                    />
                    Manufactured
                  </label>
                </div>
                {errors.is_purchasable ? (
                  <p className="text-xs text-destructive">{errors.is_purchasable}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">Tick both if you sometimes buy it and sometimes make it.</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="product-category">Category</Label>
                <select
                  id="product-category"
                  value={form.product_category_id}
                  onChange={(e) => setForm({ ...form, product_category_id: e.target.value })}
                  className={`${selectClass} ${errors.product_category_id ? "border-red-500" : "border-input"}`}
                >
                  <option value="">No category</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </select>
                {errors.product_category_id && <p className="text-xs text-destructive">{errors.product_category_id}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="product-unit">Unit <span className="text-red-500">*</span></Label>
                <select
                  id="product-unit"
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  className={`${selectClass} ${errors.unit ? "border-red-500" : "border-input"}`}
                >
                  <option value="" disabled>Select unit</option>
                  {UNITS.map((unit) => (
                    <option key={unit} value={unit}>{unit}</option>
                  ))}
                </select>
                {errors.unit && <p className="text-xs text-destructive">{errors.unit}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="product-status">Status <span className="text-red-500">*</span></Label>
                <select
                  id="product-status"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className={`${selectClass} border-input`}
                >
                  <option value="1">Active</option>
                  <option value="0">Inactive</option>
                </select>
              </div>

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="product-description">Description</Label>
                <Textarea
                  id="product-description"
                  rows={2}
                  placeholder="Genuine leather, hand stitched"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className={errorClass("description")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="product-remarks">Remarks</Label>
                <Textarea
                  id="product-remarks"
                  rows={2}
                  placeholder="Internal notes"
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                  className={errorClass("remarks")}
                />
              </div>
            </div>

            {/* Options */}
            <div className="space-y-3 rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">Options</h3>
                  <p className="text-xs text-muted-foreground">
                    Add options like Colour or Size. A variant is created for every combination.
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={addOption} disabled={options.length >= MAX_OPTIONS}>
                  <Plus className="mr-1 h-4 w-4" /> Add Option
                </Button>
              </div>

              {options.length === 0 && (
                <p className="text-xs text-muted-foreground">No options. This product has a single variant.</p>
              )}

              {options.map((option, index) => (
                <div key={index} className="grid grid-cols-1 md:grid-cols-[200px_1fr_auto] gap-3 items-start">
                  <div className="space-y-1">
                    <Input
                      placeholder="Option name (e.g. Colour)"
                      value={option.name}
                      onChange={(e) => updateOption(index, { name: e.target.value })}
                      className={errorClass(`product_options.${index}.name`)}
                    />
                    {errors[`product_options.${index}.name`] && (
                      <p className="text-xs text-destructive">{errors[`product_options.${index}.name`]}</p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className={`flex flex-wrap items-center gap-1.5 rounded-md border bg-background px-2 py-1.5 min-h-10 ${
                      errors[`product_options.${index}.values`] ? "border-red-500" : "border-input"
                    }`}>
                      {option.values.map((value) => (
                        <span key={value} className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">
                          {value}
                          <button
                            type="button"
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() => removeOptionValue(index, value)}
                            title={`Remove ${value}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                      <input
                        className="flex-1 min-w-[140px] bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                        placeholder={option.values.length ? "Add another value" : "Type a value and press Enter (e.g. Black, Tan)"}
                        value={option.draft}
                        onChange={(e) => updateOption(index, { draft: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === ",") {
                            e.preventDefault();
                            addOptionValue(index);
                          }
                        }}
                        onBlur={() => addOptionValue(index)}
                      />
                    </div>
                    {errors[`product_options.${index}.values`] && (
                      <p className="text-xs text-destructive">{errors[`product_options.${index}.values`]}</p>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-10 w-10 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30"
                    onClick={() => removeOption(index)}
                    title="Remove option"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>

            {/* Variants */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">Variants ({visibleRows.length})</h3>
                  <p className="text-xs text-muted-foreground">
                    Leave SKU empty to generate one.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {removedKeys.length > 0 && (
                    <Button type="button" variant="outline" size="sm" onClick={() => setRemovedKeys([])}>
                      <RotateCcw className="mr-1 h-4 w-4" /> Restore {removedKeys.length} removed
                    </Button>
                  )}
                  {visibleRows.length > 1 && (
                    <Button type="button" variant="outline" size="sm" onClick={applyFirstRowToAll}>
                      Copy first row's prices to all
                    </Button>
                  )}
                </div>
              </div>

              {variantErrors.map(([key, message]) => (
                <p key={key} className="text-xs text-destructive">{message}</p>
              ))}

              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm text-left">
                  <thead className="bg-muted/50 text-muted-foreground text-xs">
                    <tr>
                      <th className="px-3 py-2 font-medium">IMAGE</th>
                      <th className="px-3 py-2 font-medium">VARIANT</th>
                      <th className="px-3 py-2 font-medium">SKU</th>
                      <th className="px-3 py-2 font-medium">SELLING <span className="text-red-500">*</span></th>
                      <th className="px-3 py-2 font-medium">WHOLESALE</th>
                      <th className="px-3 py-2 font-medium">COMPARE-AT</th>
                      <th className="px-3 py-2 font-medium">STOCK</th>
                      <th className="px-3 py-2 font-medium">ACTIVE</th>
                      <th className="px-3 py-2"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {visibleRows.map((row, index) => {
                      const preview = row.previewUrl ?? (row.removeImage ? null : row.image_url);
                      return (
                        <tr key={row.key} className={row.is_active ? "" : "opacity-60"}>
                          <td className="px-3 py-2 align-top">
                            <input
                              ref={(el) => (fileInputs.current[row.key] = el)}
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0] ?? null;
                                if (file && file.size > 2 * 1024 * 1024) {
                                  toast.error("Image must be 2 MB or smaller");
                                  return;
                                }
                                if (row.previewUrl) URL.revokeObjectURL(row.previewUrl);
                                updateRow(row, {
                                  imageFile: file,
                                  previewUrl: file ? URL.createObjectURL(file) : null,
                                  removeImage: false,
                                });
                                e.target.value = "";
                              }}
                            />
                            <div className="relative h-10 w-10">
                              <button
                                type="button"
                                onClick={() => fileInputs.current[row.key]?.click()}
                                className={`flex h-10 w-10 items-center justify-center overflow-hidden rounded-md border bg-muted/40 hover:bg-muted ${
                                  errors[`product_variants.${index}.image`] ? "border-red-500" : "border-border"
                                }`}
                                title="Upload image"
                              >
                                {preview ? (
                                  <img src={preview} alt="" className="h-full w-full object-cover" />
                                ) : (
                                  <ImagePlus className="h-4 w-4 text-muted-foreground" />
                                )}
                              </button>
                              {preview && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (row.previewUrl) URL.revokeObjectURL(row.previewUrl);
                                    updateRow(row, { imageFile: null, previewUrl: null, removeImage: true });
                                  }}
                                  className="absolute -right-1.5 -top-1.5 rounded-full bg-background border border-border p-0.5 text-muted-foreground hover:text-destructive"
                                  title="Remove image"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                            {errors[`product_variants.${index}.image`] && (
                              <p className="text-[10px] text-destructive mt-1 max-w-[80px]">{errors[`product_variants.${index}.image`]}</p>
                            )}
                          </td>
                          <td className="px-3 py-2 align-top font-medium whitespace-nowrap pt-4">
                            {row.values.length ? row.values.join(" / ") : "Default"}
                          </td>
                          <td className="px-3 py-2 align-top min-w-[130px]">
                            <Input
                              className={`${cellInput} ${errorClass(`product_variants.${index}.sku`)}`}
                              placeholder="Auto"
                              value={row.sku}
                              onChange={(e) => updateRow(row, { sku: e.target.value })}
                            />
                            {errors[`product_variants.${index}.sku`] && (
                              <p className="text-[10px] text-destructive mt-1">{errors[`product_variants.${index}.sku`]}</p>
                            )}
                          </td>
                          <td className="px-3 py-2 align-top min-w-[100px]">
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              className={`${cellInput} ${errorClass(`product_variants.${index}.selling_price`)}`}
                              placeholder="0.00"
                              value={row.selling_price}
                              onChange={(e) => updateRow(row, { selling_price: e.target.value })}
                            />
                            {errors[`product_variants.${index}.selling_price`] && (
                              <p className="text-[10px] text-destructive mt-1">{errors[`product_variants.${index}.selling_price`]}</p>
                            )}
                          </td>
                          <td className="px-3 py-2 align-top min-w-[100px]">
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              className={`${cellInput} ${errorClass(`product_variants.${index}.wholesale_price`)}`}
                              placeholder="Optional"
                              value={row.wholesale_price}
                              onChange={(e) => updateRow(row, { wholesale_price: e.target.value })}
                            />
                            {errors[`product_variants.${index}.wholesale_price`] && (
                              <p className="text-[10px] text-destructive mt-1">{errors[`product_variants.${index}.wholesale_price`]}</p>
                            )}
                          </td>
                          <td className="px-3 py-2 align-top min-w-[100px]">
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              className={`${cellInput} ${errorClass(`product_variants.${index}.compare_at_price`)}`}
                              placeholder="Optional"
                              value={row.compare_at_price}
                              onChange={(e) => updateRow(row, { compare_at_price: e.target.value })}
                            />
                            {errors[`product_variants.${index}.compare_at_price`] && (
                              <p className="text-[10px] text-destructive mt-1">{errors[`product_variants.${index}.compare_at_price`]}</p>
                            )}
                          </td>
                          <td className="px-3 py-2 align-top min-w-[100px]">
                            {row.id ? (
                              <div className="pt-1.5 text-xs text-muted-foreground whitespace-nowrap">
                                {formatQty(row.stock_quantity)} {form.unit}
                                {canViewCost && row.average_cost > 0 && (
                                  <div title="Average cost">@ {formatMoney(row.average_cost)}</div>
                                )}
                              </div>
                            ) : (
                              <>
                                <Input
                                  type="number"
                                  min="0"
                                  step="any"
                                  className={`${cellInput} ${errorClass(`product_variants.${index}.opening_stock`)}`}
                                  placeholder="Opening"
                                  value={row.opening_stock}
                                  onChange={(e) => updateRow(row, { opening_stock: e.target.value })}
                                />
                                {errors[`product_variants.${index}.opening_stock`] && (
                                  <p className="text-[10px] text-destructive mt-1">{errors[`product_variants.${index}.opening_stock`]}</p>
                                )}
                                {canViewCost && (
                                  <>
                                    <Input
                                      type="number"
                                      min="0"
                                      step="0.01"
                                      className={`${cellInput} mt-1 ${errorClass(`product_variants.${index}.opening_cost`)}`}
                                      placeholder="Unit cost"
                                      title="Unit cost of the opening stock"
                                      value={row.opening_cost}
                                      onChange={(e) => updateRow(row, { opening_cost: e.target.value })}
                                    />
                                    {errors[`product_variants.${index}.opening_cost`] && (
                                      <p className="text-[10px] text-destructive mt-1">{errors[`product_variants.${index}.opening_cost`]}</p>
                                    )}
                                  </>
                                )}
                              </>
                            )}
                          </td>
                          <td className="px-3 py-2 align-top pt-4">
                            <input
                              type="checkbox"
                              className="h-4 w-4 accent-blue-600"
                              checked={row.is_active}
                              onChange={(e) => updateRow(row, { is_active: e.target.checked })}
                              title="Active"
                            />
                          </td>
                          <td className="px-3 py-2 align-top">
                            {row.values.length > 0 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30"
                                onClick={() => setRemovedKeys([...removedKeys, row.key])}
                                title="Remove this variant"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {visibleRows.length === 0 && (
                      <tr>
                        <td colSpan={9} className="px-3 py-6 text-center text-xs text-muted-foreground">
                          All variants removed. Restore at least one.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <DialogFooter className="pt-4 border-t border-border">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitLoading}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitLoading}>
                {submitLoading ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Saving...
                  </>
                ) : productId ? (
                  "Save Changes"
                ) : (
                  "Create Product"
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
