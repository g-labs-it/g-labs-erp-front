import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Loader2, Package, Plus, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage } from "@/lib/apiErrors";
import { Product, ProductVariant, formatMoney, formatQty, variantTitle } from "@/pages/catalogue/catalogue";
import SearchPicker from "./SearchPicker";

interface ProductBrowsePickerProps {
  // Why a variant can't be added (out of stock, already on the order), or null if it can
  unavailableReason: (variant: ProductVariant) => string | null;
  onSelect: (variant: ProductVariant) => void;
  // Extra product list filters, e.g. { is_purchasable: 1 } on purchases
  filters?: Record<string, string | number>;
}

// Pick an item in steps: search the product, then choose a value for each of its options.
// The variant that matches every chosen value is the one added to the order.
export default function ProductBrowsePicker({ unavailableReason, onSelect, filters }: ProductBrowsePickerProps) {
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(false);
  // Chosen option value id per option id
  const [selected, setSelected] = useState<Record<number, number>>({});

  const searchProducts = async (term: string): Promise<Product[]> => {
    const res = await api.get("/products", { params: { search: term || undefined, is_active: 1, ...filters, per_page: 10 } });
    return res.data?.data?.data || [];
  };

  const chooseProduct = async (picked: Product) => {
    try {
      setLoading(true);
      setSelected({});
      const res = await api.get(`/products/${picked.id}`);
      setProduct(res.data?.data);
    } catch (err) {
      console.error("Failed to load product", err);
      toast.error(errorMessage(err, "Failed to load product"));
    } finally {
      setLoading(false);
    }
  };

  const options = useMemo(() => product?.options ?? [], [product]);

  // Active variants with the product attached, as the order form expects
  const variants = useMemo<ProductVariant[]>(
    () =>
      (product?.variants ?? [])
        .filter((variant) => Number(variant.is_active) === 1)
        .map((variant) => ({
          ...variant,
          product: product
            ? {
              id: product.id,
              code: product.code,
              name: product.name,
              is_purchasable: product.is_purchasable,
              is_manufacturable: product.is_manufacturable,
              unit: product.unit,
            }
            : undefined,
        })),
    [product]
  );

  const valueIdsOf = (variant: ProductVariant) => new Set((variant.option_values ?? []).map((value) => value.id));

  // Variants that match every chosen value, ignoring the option given (so its other values can be judged)
  const matching = (ignoreOptionId: number | null) =>
    variants.filter((variant) => {
      const valueIds = valueIdsOf(variant);
      return Object.entries(selected).every(
        ([optionId, valueId]) => Number(optionId) === ignoreOptionId || valueIds.has(valueId)
      );
    });

  // A value can be chosen when at least one variant with it (and the other choices) can be added
  const valueState = (optionId: number, valueId: number): { exists: boolean; reason: string | null } => {
    const candidates = matching(optionId).filter((variant) => valueIdsOf(variant).has(valueId));
    if (candidates.length === 0) return { exists: false, reason: "Not available in this combination" };
    const addable = candidates.find((variant) => unavailableReason(variant) === null);
    return { exists: true, reason: addable ? null : unavailableReason(candidates[0]) };
  };

  // With every option chosen (or no options at all) there is exactly one variant
  const allChosen = options.every((option) => selected[option.id] !== undefined);
  const chosenVariant = allChosen ? matching(null)[0] ?? null : null;
  const chosenReason = chosenVariant ? unavailableReason(chosenVariant) : null;

  // Clear a choice that no longer matches any variant after another option changed
  useEffect(() => {
    if (!product) return;
    const stale = Object.entries(selected).find(([optionId, valueId]) => !valueState(Number(optionId), valueId).exists);
    if (stale) {
      setSelected((current) => {
        const next = { ...current };
        delete next[Number(stale[0])];
        return next;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, product]);

  const toggleValue = (optionId: number, valueId: number) => {
    setSelected((current) => {
      const next = { ...current };
      if (next[optionId] === valueId) delete next[optionId];
      else next[optionId] = valueId;
      return next;
    });
  };

  const addChosen = () => {
    if (!chosenVariant || chosenReason) return;
    onSelect(chosenVariant);
    // Keep the product open so another option can be added straight away
    setSelected({});
  };

  if (!product) {
    return (
      <div className="relative">
        <SearchPicker<Product>
          id="order-product-browse"
          placeholder="Search a product by name or code..."
          search={searchProducts}
          itemKey={(item) => item.id}
          onSelect={chooseProduct}
          emptyText="No active products found."
          renderItem={(item) => (
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 truncate">
                <span className="font-medium">{item.name}</span>
                <span className="ml-2 font-mono text-xs text-muted-foreground">{item.code}</span>
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {item.variants?.length ?? 0} {item.variants?.length === 1 ? "variant" : "variants"}
              </span>
            </div>
          )}
        />
        {loading && <Loader2 className="absolute right-3 top-3 h-4 w-4 animate-spin text-primary" />}
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-md border border-border bg-muted/20 p-3">
      {/* Step 1: the product */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 text-sm">
          <span className="font-medium">{product.name}</span>
          <span className="ml-2 font-mono text-xs text-muted-foreground">{product.code}</span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0"
          title="Choose another product"
          onClick={() => { setProduct(null); setSelected({}); }}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {variants.length === 0 ? (
        <p className="text-sm text-muted-foreground">This product has no active variants.</p>
      ) : (
        <>
          {/* Step 2 and 3: each option and its values */}
          {options.map((option) => (
            <div key={option.id} className="space-y-1.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{option.name}</div>
              <div className="flex flex-wrap gap-1.5">
                {option.values.map((value) => {
                  const state = valueState(option.id, value.id);
                  const active = selected[option.id] === value.id;
                  const disabled = !active && (!state.exists || state.reason !== null);
                  return (
                    <button
                      key={value.id}
                      type="button"
                      disabled={disabled}
                      title={disabled ? state.reason ?? undefined : undefined}
                      onClick={() => toggleValue(option.id, value.id)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input bg-background hover:bg-muted"
                      } ${disabled && state.exists ? "line-through" : ""}`}
                    >
                      {value.value}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {/* The matching variant */}
          {chosenVariant ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-background px-3 py-2">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-muted/40">
                  {chosenVariant.image_url ? (
                    <img src={chosenVariant.image_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Package className="h-4 w-4 text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0 text-sm">
                  <div className="truncate font-medium">{variantTitle(chosenVariant)}</div>
                  <div className="text-xs text-muted-foreground">
                    <span className="font-mono">{chosenVariant.sku}</span> · {formatMoney(chosenVariant.selling_price)} ·{" "}
                    {chosenReason ? (
                      <span className="font-medium text-red-600 dark:text-red-400">{chosenReason}</span>
                    ) : (
                      <span>{formatQty(chosenVariant.stock_quantity)} in stock</span>
                    )}
                  </div>
                </div>
              </div>
              <Button type="button" size="sm" onClick={addChosen} disabled={chosenReason !== null}>
                <Plus className="mr-1.5 h-4 w-4" /> Add to Order
              </Button>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Choose {options.filter((option) => selected[option.id] === undefined).map((option) => option.name.toLowerCase()).join(", ")} to add the item.
            </p>
          )}
        </>
      )}
    </div>
  );
}
