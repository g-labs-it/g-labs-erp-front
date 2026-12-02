import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Building2, Loader2, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import PermissionGuard from "@/components/PermissionGuard";
import { usePermission } from "@/hooks/usePermission";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { formatMoney, selectClass } from "@/pages/catalogue/catalogue";
import { CHARGE_ONCE, CHARGE_PER_UNIT, CHARGE_TYPES, Customization } from "./customizations";

interface CustomizationForm {
  id: number | null;
  name: string;
  charge_type: string;
  price: string;
  cost: string;
  remarks: string;
  status: string;
}

const emptyForm: CustomizationForm = {
  id: null,
  name: "",
  charge_type: String(CHARGE_PER_UNIT),
  price: "",
  cost: "",
  remarks: "",
  status: "1",
};

// The tenant's customizations (/customizations): printing, branding and extras that can be added
// to any product on a quotation or order, each charged per unit or once as a setup fee
export default function Customizations() {
  const { user: authUser } = useAuth();
  const tenantId = getEffectiveTenantId(authUser);
  // Costs are kept from the same people as purchase costs
  const canViewCost = usePermission("view purchase");

  const [customizations, setCustomizations] = useState<Customization[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<CustomizationForm>(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [toDelete, setToDelete] = useState<Customization | null>(null);

  const fetchCustomizations = async (filters: { search: string; is_active: string }) => {
    try {
      setLoading(true);
      const res = await api.get("/customizations", {
        params: { search: filters.search || undefined, is_active: filters.is_active || undefined },
      });
      setCustomizations(res.data?.data || []);
    } catch (err) {
      console.error("Failed to load customizations", err);
      toast.error(errorMessage(err, "Failed to load customizations"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!tenantId) {
      setCustomizations([]);
      setLoading(false);
      return;
    }
    fetchCustomizations({ search, is_active: statusFilter });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, statusFilter]);

  const refetch = () => fetchCustomizations({ search, is_active: statusFilter });

  const openAdd = () => {
    setForm(emptyForm);
    setErrors({});
    setIsFormOpen(true);
  };

  const openEdit = (customization: Customization) => {
    setForm({
      id: customization.id,
      name: customization.name,
      charge_type: String(customization.charge_type),
      price: customization.price !== null ? String(Number(customization.price)) : "",
      cost: customization.cost !== null ? String(Number(customization.cost)) : "",
      remarks: customization.remarks || "",
      status: String(customization.is_active),
    });
    setErrors({});
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation: Record<string, string> = {};
    if (!form.name.trim()) validation.name = "The name is required.";
    if (form.price.trim() !== "" && Number(form.price) < 0) validation.price = "The price can't be negative.";
    if (form.cost.trim() !== "" && Number(form.cost) < 0) validation.cost = "The cost can't be negative.";
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;

    const existing = customizations.find((c) => c.id === form.id);
    const payload = {
      name: form.name.trim(),
      charge_type: Number(form.charge_type),
      price: form.price.trim() === "" ? null : Number(form.price),
      // Users who can't see costs send back what was saved
      cost: canViewCost
        ? form.cost.trim() === "" ? null : Number(form.cost)
        : existing?.cost ?? null,
      remarks: form.remarks.trim() || null,
      is_active: Number(form.status),
    };

    try {
      setSubmitLoading(true);
      if (form.id) {
        await api.put(`/customizations/${form.id}`, payload);
        toast.success("Customization updated");
      } else {
        await api.post("/customizations", payload);
        toast.success("Customization added");
      }
      setIsFormOpen(false);
      refetch();
    } catch (err) {
      console.error("Failed to save customization", err);
      setErrors(fieldErrors(err));
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to save the customization"));
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    try {
      setSubmitLoading(true);
      await api.delete(`/customizations/${toDelete.id}`);
      toast.success(`${toDelete.name} deleted`);
      setToDelete(null);
      refetch();
    } catch (err) {
      console.error("Failed to delete customization", err);
      toast.error(errorMessage(err, "Failed to delete the customization"));
    } finally {
      setSubmitLoading(false);
    }
  };

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Customizations</h1>
        <p className="text-sm text-muted-foreground">
          Printing, branding and extras you add to products for customers, e.g. Screen Print, DTF, Embossing, Extra Loop.
        </p>
      </div>
      {tenantId && (
        <PermissionGuard requires="create customization">
          <Button onClick={openAdd} className="shadow-[var(--shadow-elegant)]">
            <Plus className="mr-1.5 h-4 w-4" /> Add Customization
          </Button>
        </PermissionGuard>
      )}
    </div>
  );

  if (!tenantId) {
    return (
      <div className="space-y-6">
        {header}
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-12 text-center text-muted-foreground">
          <Building2 className="h-8 w-8" />
          <p>Select a tenant from the header to manage its customizations.</p>
        </div>
      </div>
    );
  }

  const columns = canViewCost ? 7 : 6;

  return (
    <div className="space-y-6">
      {header}

      <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            refetch();
          }}
          className="p-4 border-b border-border flex flex-wrap items-center gap-3 bg-muted/20"
        >
          <div className="relative flex-1 min-w-[250px] max-w-sm">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Filter by name..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select
            aria-label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={`${selectClass} border-input w-40`}
          >
            <option value="">All statuses</option>
            <option value="1">Active</option>
            <option value="0">Inactive</option>
          </select>
          <div className="flex items-center gap-2">
            <Button type="submit" className="shadow-[var(--shadow-elegant)]">
              <Search className="mr-1.5 h-4 w-4" /> Search
            </Button>
            {search && (
              <Button
                type="button"
                variant="destructive"
                onClick={() => {
                  setSearch("");
                  fetchCustomizations({ search: "", is_active: statusFilter });
                }}
              >
                <X className="mr-1.5 h-4 w-4" /> Clear
              </Button>
            )}
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-6 py-3 font-medium">NAME</th>
                <th className="px-6 py-3 font-medium">CHARGED</th>
                <th className="px-6 py-3 font-medium text-right">PRICE</th>
                {canViewCost && <th className="px-6 py-3 font-medium text-right">COST</th>}
                <th className="px-6 py-3 font-medium">REMARKS</th>
                <th className="px-6 py-3 font-medium">STATUS</th>
                <th className="px-6 py-3 font-medium text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={columns} className="px-6 py-12 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
                  </td>
                </tr>
              ) : customizations.length === 0 ? (
                <tr>
                  <td colSpan={columns} className="px-6 py-8 text-center text-muted-foreground">
                    No customizations yet.
                  </td>
                </tr>
              ) : (
                customizations.map((customization) => (
                  <tr key={customization.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4 font-medium align-middle">{customization.name}</td>
                    <td className="px-6 py-4 align-middle">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        customization.charge_type === CHARGE_ONCE
                          ? "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400"
                          : "bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-400"
                      }`}>
                        {customization.charge_type_label}
                      </span>
                    </td>
                    <td className="px-6 py-4 align-middle text-right whitespace-nowrap">{customization.price !== null ? formatMoney(customization.price) : <span className="text-muted-foreground">Per order</span>}</td>
                    {canViewCost && (
                      <td className="px-6 py-4 align-middle text-right whitespace-nowrap text-muted-foreground">
                        {customization.cost !== null ? formatMoney(customization.cost) : "-"}
                      </td>
                    )}
                    <td className="px-6 py-4 align-middle text-muted-foreground max-w-xs truncate">{customization.remarks || "-"}</td>
                    <td className="px-6 py-4 align-middle">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        customization.is_active
                          ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                          : "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400"
                      }`}>
                        {customization.is_active ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right align-middle">
                      <div className="flex items-center justify-end gap-2">
                        <PermissionGuard requires="edit customization">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 border border-border hover:border-blue-200 dark:hover:border-blue-800 rounded-lg transition-colors"
                            onClick={() => openEdit(customization)}
                            title="Edit"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        </PermissionGuard>
                        <PermissionGuard requires="delete customization">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 border border-border hover:border-red-200 dark:hover:border-red-800 rounded-lg transition-colors"
                            onClick={() => setToDelete(customization)}
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </PermissionGuard>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>{form.id ? "Edit Customization" : "Add Customization"}</DialogTitle>
            <DialogDescription>
              The price is filled in when it's added to an item and can be changed there. Leave it empty when it's
              decided per order, and it's typed on each item.
              {form.id && " Changes apply to items added from now on."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="customization-name">Name <span className="text-red-500">*</span></Label>
                <Input
                  id="customization-name"
                  maxLength={100}
                  placeholder="e.g. DTF Print"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className={errors.name ? "border-red-500 focus-visible:ring-red-500" : ""}
                />
                {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="customization-charge">Charged <span className="text-red-500">*</span></Label>
                <select
                  id="customization-charge"
                  value={form.charge_type}
                  onChange={(e) => setForm({ ...form, charge_type: e.target.value })}
                  className={`${selectClass} ${errors.charge_type ? "border-red-500" : "border-input"}`}
                >
                  {Object.entries(CHARGE_TYPES).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
                <p className="text-xs text-muted-foreground">
                  {Number(form.charge_type) === CHARGE_ONCE
                    ? "Charged once for the item, whatever the quantity, e.g. a screen or die."
                    : "Charged for every unit of the item."}
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="customization-price">Price</Label>
                <Input
                  id="customization-price"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Decided per order"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  className={errors.price ? "border-red-500 focus-visible:ring-red-500" : ""}
                />
                {errors.price && <p className="text-xs text-destructive">{errors.price}</p>}
              </div>
              {canViewCost && (
                <div className="space-y-2">
                  <Label htmlFor="customization-cost">Cost</Label>
                  <Input
                    id="customization-cost"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Optional"
                    value={form.cost}
                    onChange={(e) => setForm({ ...form, cost: e.target.value })}
                    className={errors.cost ? "border-red-500 focus-visible:ring-red-500" : ""}
                  />
                  {errors.cost ? (
                    <p className="text-xs text-destructive">{errors.cost}</p>
                  ) : (
                    <p className="text-xs text-muted-foreground">What it costs you (ink, labour, the printer's charge), for profit.</p>
                  )}
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="customization-status">Status</Label>
                <select
                  id="customization-status"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className={`${selectClass} border-input`}
                >
                  <option value="1">Active</option>
                  <option value="0">Inactive</option>
                </select>
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="customization-remarks">Remarks</Label>
                <Textarea
                  id="customization-remarks"
                  rows={2}
                  maxLength={1000}
                  placeholder="e.g. Up to 2 colours, A5 size"
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                />
              </div>
            </div>
            <DialogFooter className="pt-4 border-t border-border">
              <Button type="button" variant="outline" onClick={() => setIsFormOpen(false)} disabled={submitLoading}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitLoading}>
                {submitLoading ? <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Saving...</> : form.id ? "Save Changes" : "Add"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Customization</AlertDialogTitle>
            <AlertDialogDescription>
              Delete <strong>{toDelete?.name}</strong>? Quotations and orders that already have it keep it.
              To stop offering it for now, mark it inactive instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitLoading}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={submitLoading}
            >
              {submitLoading ? <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Deleting...</> : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
