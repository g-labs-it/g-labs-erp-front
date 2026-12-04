import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { Link } from "react-router-dom";
import { Layers, Loader2, Merge } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { usePermission } from "@/hooks/usePermission";
import { errorMessage } from "@/lib/apiErrors";
import { formatDate } from "@/pages/orders/orders";
import { PRODUCTION_STATUS_IN_PROGRESS } from "@/pages/production/production";
import {
  BATCH_STATUS_OPEN,
  BATCH_STATUS_STYLES,
  MAX_BATCH_MERGE,
  ProductBatch,
  ProductVariant,
  batchAgeDays,
  batchSource,
  formatMoney,
  formatQty,
  selectClass,
  variantTitle,
} from "./catalogue";

interface Props {
  variant: ProductVariant | null;
  onClose: () => void;
  // Called after a merge, so the stock list can reload
  onChanged: () => void;
}

// Why a batch can't be ticked for a merge, or null when it can
function mergeBlock(batch: ProductBatch): string | null {
  if (batch.status !== BATCH_STATUS_OPEN) return "Only batches still in stock can be merged";
  if (batch.production_order?.status === PRODUCTION_STATUS_IN_PROGRESS) {
    return `Still being made in ${batch.production_order.code}. Merge it once that is completed`;
  }
  return null;
}

// The production order or purchase a batch came from, opened in its own list
function batchLink(batch: ProductBatch): string | null {
  if (batch.production_order) return `/production?view=${batch.production_order.id}`;
  if (batch.purchase_item?.purchase) return `/purchases?view=${batch.purchase_item.purchase.id}`;
  return null;
}

// A variant's batches, oldest first (the order stock leaves in), with merging for those who can update stock
export default function BatchesDialog({ variant, onClose, onChanged }: Props) {
  const canViewCost = usePermission("view purchase");
  const canMerge = usePermission("create stock movement");

  const [statusFilter, setStatusFilter] = useState(BATCH_STATUS_OPEN);
  const [batches, setBatches] = useState<ProductBatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [remarks, setRemarks] = useState("");
  const [merging, setMerging] = useState(false);

  const load = async (variantId: number, status: string) => {
    try {
      setLoading(true);
      const res = await api.get("/product-batches", {
        params: { product_variant_id: variantId, status: status || undefined, per_page: 100 },
      });
      setBatches(res.data?.data?.data || []);
    } catch (err) {
      console.error("Failed to fetch batches", err);
      toast.error(errorMessage(err, "Failed to load batches"));
    } finally {
      setLoading(false);
    }
  };

  // The parent remounts this dialog per variant (key), so the filter and ticks start fresh
  useEffect(() => {
    setSelected([]);
    if (variant) load(variant.id, statusFilter);
  }, [variant, statusFilter]);

  const picked = useMemo(() => batches.filter((b) => selected.includes(b.id)), [batches, selected]);
  const pickedQuantity = picked.reduce((sum, b) => sum + Number(b.quantity_left), 0);
  const pickedValue = picked.reduce((sum, b) => sum + Number(b.quantity_left) * Number(b.unit_cost), 0);
  const pickedCosted = picked.filter((b) => Number(b.unit_cost) > 0).length;
  const mixedCost = pickedCosted > 0 && pickedCosted < picked.length;
  const mergeProblem = picked.length < 2
    ? "Tick two or more batches to merge them."
    : mixedCost
      ? "Batches without a cost can't be merged with batches that have one."
      : null;

  const toggle = (batchId: number, checked: boolean) => {
    setSelected((prev) => {
      if (!checked) return prev.filter((id) => id !== batchId);
      if (prev.length >= MAX_BATCH_MERGE) {
        toast.error(`At most ${MAX_BATCH_MERGE} batches can be merged at once`);
        return prev;
      }
      return [...prev, batchId];
    });
  };

  const handleMerge = async () => {
    if (!variant || mergeProblem) return;
    try {
      setMerging(true);
      const res = await api.post("/product-batches/merge", {
        product_batch_ids: selected,
        remarks: remarks.trim() || null,
      });
      toast.success(`Merged into ${res.data?.data?.code ?? "a new batch"}`);
      setConfirmOpen(false);
      setRemarks("");
      setSelected([]);
      load(variant.id, statusFilter);
      onChanged();
    } catch (err) {
      console.error("Failed to merge batches", err);
      toast.error(errorMessage(err, "Failed to merge the batches"));
    } finally {
      setMerging(false);
    }
  };

  const columns = 7 + (canMerge ? 1 : 0) + (canViewCost ? 2 : 0);

  return (
    <>
      <Dialog open={variant !== null} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-[1000px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Layers className="h-5 w-5" /> Batches</DialogTitle>
          </DialogHeader>
          {variant && (
            <div className="space-y-4 pt-2">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="rounded-lg bg-muted/40 px-4 py-3 text-sm flex-1 min-w-[240px]">
                  <div className="font-medium">{variantTitle(variant)}</div>
                  <div className="text-xs text-muted-foreground">
                    {variant.sku} · On hand {formatQty(variant.stock_quantity)} {variant.product?.unit}
                  </div>
                </div>
                <div className="space-y-1.5 min-w-[160px]">
                  <Label htmlFor="batch-status" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Show
                  </Label>
                  <select
                    id="batch-status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className={`${selectClass} border-input`}
                  >
                    <option value={BATCH_STATUS_OPEN}>In stock</option>
                    <option value="">All batches</option>
                  </select>
                </div>
              </div>

              <p className="text-xs text-muted-foreground">
                Orders take stock from the oldest batch first. An order made to order takes the batch of its own
                production first, so it costs exactly what was made for it.
              </p>

              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm text-left">
                  <thead className="bg-muted/50 text-muted-foreground text-xs">
                    <tr>
                      {canMerge && <th className="px-3 py-2 w-8" />}
                      <th className="px-3 py-2 font-medium">BATCH</th>
                      <th className="px-3 py-2 font-medium">SOURCE</th>
                      <th className="px-3 py-2 font-medium">RECEIVED</th>
                      <th className="px-3 py-2 font-medium text-right">IN</th>
                      <th className="px-3 py-2 font-medium text-right">LEFT</th>
                      {canViewCost && <th className="px-3 py-2 font-medium text-right">UNIT COST</th>}
                      {canViewCost && <th className="px-3 py-2 font-medium text-right">VALUE</th>}
                      <th className="px-3 py-2 font-medium">STATUS</th>
                      <th className="px-3 py-2 font-medium">REMARKS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {loading ? (
                      <tr>
                        <td colSpan={columns} className="px-3 py-8 text-center">
                          <Loader2 className="h-5 w-5 animate-spin text-primary mx-auto" />
                        </td>
                      </tr>
                    ) : batches.length === 0 ? (
                      <tr>
                        <td colSpan={columns} className="px-3 py-6 text-center text-muted-foreground">
                          {statusFilter ? "No batch holds stock." : "No batches yet."}
                        </td>
                      </tr>
                    ) : (
                      batches.map((batch) => {
                        const block = mergeBlock(batch);
                        const left = Number(batch.quantity_left);
                        const age = batchAgeDays(batch);
                        return (
                          <tr key={batch.id} className={batch.status === BATCH_STATUS_OPEN ? "" : "opacity-60"}>
                            {canMerge && (
                              <td className="px-3 py-2 align-middle">
                                <Checkbox
                                  checked={selected.includes(batch.id)}
                                  disabled={block !== null}
                                  title={block ?? "Tick to merge"}
                                  onCheckedChange={(checked) => toggle(batch.id, checked === true)}
                                />
                              </td>
                            )}
                            <td className="px-3 py-2 font-mono text-xs whitespace-nowrap">{batch.code}</td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              {batchLink(batch) ? (
                                <Link to={batchLink(batch)!} className="text-primary hover:underline" onClick={onClose}>
                                  {batchSource(batch)}
                                </Link>
                              ) : (
                                batchSource(batch)
                              )}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              {formatDate(batch.received_at)}
                              <div className={`text-xs ${age > 90 && left > 0 ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}`}>
                                {age === 0 ? "today" : `${age} day${age === 1 ? "" : "s"} old`}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right whitespace-nowrap text-muted-foreground">{formatQty(batch.quantity)}</td>
                            <td className="px-3 py-2 text-right whitespace-nowrap font-medium">{formatQty(left)}</td>
                            {canViewCost && (
                              <td className="px-3 py-2 text-right whitespace-nowrap">
                                {Number(batch.unit_cost) > 0 ? formatMoney(batch.unit_cost) : "-"}
                              </td>
                            )}
                            {canViewCost && (
                              <td className="px-3 py-2 text-right whitespace-nowrap text-muted-foreground">
                                {left > 0 && Number(batch.unit_cost) > 0 ? formatMoney(left * Number(batch.unit_cost)) : "-"}
                              </td>
                            )}
                            <td className="px-3 py-2 whitespace-nowrap">
                              <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${BATCH_STATUS_STYLES[batch.status] ?? ""}`}>
                                {batch.status_label}
                              </span>
                              {batch.merged_into && (
                                <div className="text-xs text-muted-foreground">into {batch.merged_into.code}</div>
                              )}
                            </td>
                            <td className="px-3 py-2 text-muted-foreground max-w-[200px] truncate" title={batch.remarks || ""}>
                              {batch.remarks || "-"}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {canMerge && batches.some((b) => mergeBlock(b) === null) && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 px-4 py-3 text-sm">
                  <div className="text-muted-foreground">
                    {picked.length > 0 ? (
                      <>
                        {picked.length} selected · {formatQty(pickedQuantity)} {variant.product?.unit}
                        {canViewCost && pickedQuantity > 0 && !mixedCost && pickedValue > 0 && (
                          <> · merged cost {formatMoney(pickedValue / pickedQuantity)}</>
                        )}
                        {mergeProblem && picked.length >= 2 && <div className="text-destructive">{mergeProblem}</div>}
                      </>
                    ) : (
                      "Tick batches of the same stock to merge them into one batch at their average cost."
                    )}
                  </div>
                  <Button type="button" disabled={mergeProblem !== null} onClick={() => setConfirmOpen(true)}>
                    <Merge className="mr-1.5 h-4 w-4" /> Merge
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmOpen} onOpenChange={(open) => !merging && setConfirmOpen(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Merge {picked.length} batches</AlertDialogTitle>
            <AlertDialogDescription>
              {picked.map((b) => b.code).join(", ")} become one new batch of {formatQty(pickedQuantity)}{" "}
              {variant?.product?.unit}
              {canViewCost && pickedQuantity > 0 && pickedValue > 0 ? ` at ${formatMoney(pickedValue / pickedQuantity)} each` : ""}.
              Orders will no longer tell these batches apart. The old batches stay in the history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="merge-remarks">Remarks</Label>
            <Textarea
              id="merge-remarks"
              placeholder="e.g. Same stock on the same shelf"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={merging}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleMerge();
              }}
              disabled={merging}
            >
              {merging ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Merging...
                </>
              ) : (
                "Merge"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
