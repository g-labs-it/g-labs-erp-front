import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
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
import { Search, Plus, Loader2, Pencil, Trash2, X, Building2, History, ArrowUpDown, AlertTriangle, Tags } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import api from "@/lib/api";
import PermissionGuard from "@/components/PermissionGuard";
import { usePermission } from "@/hooks/usePermission";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { UNITS, formatMoney, formatQty, selectClass } from "@/pages/catalogue/catalogue";
import {
  RAW_MATERIAL_MOVEMENT_ADJUSTMENT,
  RAW_MATERIAL_MOVEMENT_STOCK_IN,
  RawMaterial,
  RawMaterialMovement,
  useRawMaterialCategories,
} from "./rawMaterials";
import RawMaterialCategoriesDialog from "./RawMaterialCategoriesDialog";

interface RawMaterialForm {
  id: number | null;
  name: string;
  categoryId: string;
  unit: string;
  reorder_level: string;
  opening_stock: string;
  opening_cost: string;
  remarks: string;
  status: string;
}

const emptyForm: RawMaterialForm = {
  id: null,
  name: "",
  categoryId: "",
  unit: "",
  reorder_level: "",
  opening_stock: "",
  opening_cost: "",
  remarks: "",
  status: "1",
};

interface AdjustForm {
  type: string;
  direction: "add" | "remove";
  quantity: string;
  unitCost: string;
  remarks: string;
}

const emptyAdjustForm: AdjustForm = {
  type: String(RAW_MATERIAL_MOVEMENT_STOCK_IN),
  direction: "add",
  quantity: "",
  unitCost: "",
  remarks: "",
};

export default function RawMaterials() {
  const { user: authUser } = useAuth();
  const tenantId = getEffectiveTenantId(authUser);
  // Costs are purchase information, so only those who can see purchases see them
  const canViewCost = usePermission("view purchase");
  const canViewCategories = usePermission("view raw material category");
  const { categories, reload: reloadCategories } = useRawMaterialCategories(Boolean(tenantId) && canViewCategories);
  const [categoriesOpen, setCategoriesOpen] = useState(false);

  const [rawMaterials, setRawMaterials] = useState<RawMaterial[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  // Add / edit
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<RawMaterialForm>(emptyForm);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Delete
  const [rawMaterialToDelete, setRawMaterialToDelete] = useState<RawMaterial | null>(null);

  // Adjust stock
  const [adjustRawMaterial, setAdjustRawMaterial] = useState<RawMaterial | null>(null);
  const [adjustForm, setAdjustForm] = useState<AdjustForm>(emptyAdjustForm);
  const [adjustErrors, setAdjustErrors] = useState<Record<string, string>>({});

  // Stock history
  const [historyRawMaterial, setHistoryRawMaterial] = useState<RawMaterial | null>(null);
  const [movements, setMovements] = useState<RawMaterialMovement[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLastPage, setHistoryLastPage] = useState(1);

  useEffect(() => {
    if (!tenantId) {
      setRawMaterials([]);
      setLoading(false);
      return;
    }
    fetchRawMaterials({ page: currentPage, per_page: perPage });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, perPage, tenantId, lowStockOnly]);

  const fetchRawMaterials = async (filters: { search?: string; page?: number; per_page?: number }) => {
    try {
      setLoading(true);
      const params: Record<string, string | number> = {};
      const term = filters.search ?? search;
      if (term) params.search = term;
      if (lowStockOnly) params.low_stock = 1;
      if (filters.page) params.page = filters.page;
      if (filters.per_page) params.per_page = filters.per_page;

      const res = await api.get("/raw-materials", { params });
      const dataPayload = res.data?.data;

      if (dataPayload && Array.isArray(dataPayload.data) && typeof dataPayload.current_page !== "undefined") {
        setRawMaterials(dataPayload.data);
        setTotalPages(dataPayload.last_page || 1);
        setTotalRecords(dataPayload.total || 0);
      } else {
        setRawMaterials(dataPayload || []);
        setTotalPages(1);
        setTotalRecords((dataPayload || []).length);
      }
    } catch (err) {
      console.error("Failed to fetch raw materials", err);
      toast.error(errorMessage(err, "Failed to load raw materials"));
    } finally {
      setLoading(false);
    }
  };

  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || (i >= currentPage - 1 && i <= currentPage + 1)) {
        pages.push(i);
      } else if (i === currentPage - 2 || i === currentPage + 2) {
        pages.push("...");
      }
    }
    return pages.filter((p, index, arr) => arr.indexOf(p) === index);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchRawMaterials({ page: 1, per_page: perPage });
  };

  const handleClearSearch = () => {
    setSearch("");
    setLowStockOnly(false);
    setCurrentPage(1);
    if (!lowStockOnly) fetchRawMaterials({ search: "", page: 1, per_page: perPage });
  };

  const refetch = () => fetchRawMaterials({ page: currentPage, per_page: perPage });

  // ---- Add / edit ----
  const openAdd = () => {
    setForm(emptyForm);
    setFormErrors({});
    setIsFormOpen(true);
  };

  // Active categories, plus the one this raw material already has if it has since been deactivated
  const categoryOptions = categories.filter(
    (category) => (category.is_active && !category.deleted_at) || String(category.id) === form.categoryId,
  );

  const openEdit = (rawMaterial: RawMaterial) => {
    setForm({
      id: rawMaterial.id,
      name: rawMaterial.name,
      categoryId: rawMaterial.raw_material_category_id ? String(rawMaterial.raw_material_category_id) : "",
      unit: rawMaterial.unit,
      reorder_level: rawMaterial.reorder_level !== null ? String(Number(rawMaterial.reorder_level)) : "",
      opening_stock: "",
      opening_cost: "",
      remarks: rawMaterial.remarks || "",
      status: String(rawMaterial.is_active ?? 1),
    });
    setFormErrors({});
    setIsFormOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (!form.unit) errors.unit = "Select a unit";
    if (!form.name.trim()) errors.name = "Name is required";
    if (form.reorder_level !== "" && Number(form.reorder_level) < 0) errors.reorder_level = "Can't be negative";
    if (form.opening_stock !== "" && Number(form.opening_stock) < 0) errors.opening_stock = "Can't be negative";
    if (form.opening_cost !== "" && Number(form.opening_cost) < 0) errors.opening_cost = "Can't be negative";
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const payload = {
      name: form.name.trim(),
      raw_material_category_id: form.categoryId ? Number(form.categoryId) : null,
      unit: form.unit,
      reorder_level: form.reorder_level === "" ? null : Number(form.reorder_level),
      ...(form.id ? {} : {
        opening_stock: form.opening_stock === "" ? null : Number(form.opening_stock),
        opening_cost: form.opening_cost === "" ? null : Number(form.opening_cost),
      }),
      remarks: form.remarks.trim() || null,
      is_active: Number(form.status),
    };

    try {
      setSubmitLoading(true);
      if (form.id) await api.put(`/raw-materials/${form.id}`, payload);
      else await api.post("/raw-materials", payload);
      toast.success(form.id ? "Raw material updated successfully" : "Raw material created successfully");
      setIsFormOpen(false);
      refetch();
    } catch (err) {
      console.error("Failed to save raw material", err);
      toast.error(errorMessage(err, "Failed to save raw material"));
      setFormErrors(fieldErrors(err));
    } finally {
      setSubmitLoading(false);
    }
  };

  // ---- Delete ----
  const handleDeleteSubmit = async () => {
    if (!rawMaterialToDelete) return;

    try {
      setSubmitLoading(true);
      await api.delete(`/raw-materials/${rawMaterialToDelete.id}`);
      toast.success("Raw material deleted successfully");
      setRawMaterialToDelete(null);
      refetch();
    } catch (err) {
      console.error("Failed to delete raw material", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to delete raw material"));
    } finally {
      setSubmitLoading(false);
    }
  };

  // ---- Adjust stock ----
  const openAdjust = (rawMaterial: RawMaterial) => {
    setAdjustRawMaterial(rawMaterial);
    setAdjustForm(emptyAdjustForm);
    setAdjustErrors({});
  };

  const isStockIn = Number(adjustForm.type) === RAW_MATERIAL_MOVEMENT_STOCK_IN;

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustRawMaterial) return;

    const errors: Record<string, string> = {};
    if (!adjustForm.quantity || Number(adjustForm.quantity) <= 0) errors.quantity = "Enter a quantity above zero";
    if (isStockIn && adjustForm.unitCost !== "" && Number(adjustForm.unitCost) < 0) errors.unit_cost = "The unit cost can't be negative";
    setAdjustErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const quantity = Number(adjustForm.quantity);

    try {
      setSubmitLoading(true);
      await api.post("/raw-material-movements", {
        raw_material_id: adjustRawMaterial.id,
        type: Number(adjustForm.type),
        quantity: !isStockIn && adjustForm.direction === "remove" ? -quantity : quantity,
        unit_cost: isStockIn && adjustForm.unitCost !== "" ? Number(adjustForm.unitCost) : null,
        remarks: adjustForm.remarks.trim() || null,
      });
      toast.success("Stock updated successfully");
      setAdjustRawMaterial(null);
      refetch();
    } catch (err) {
      console.error("Failed to update stock", err);
      toast.error(errorMessage(err, "Failed to update stock"));
      setAdjustErrors(fieldErrors(err));
    } finally {
      setSubmitLoading(false);
    }
  };

  // ---- History ----
  const loadHistory = async (rawMaterial: RawMaterial, page: number) => {
    try {
      setHistoryLoading(true);
      const res = await api.get("/raw-material-movements", {
        params: { raw_material_id: rawMaterial.id, page, per_page: 15 },
      });
      const dataPayload = res.data?.data;
      const rows: RawMaterialMovement[] = dataPayload?.data || [];
      setMovements((prev) => (page === 1 ? rows : [...prev, ...rows]));
      setHistoryPage(page);
      setHistoryLastPage(dataPayload?.last_page || 1);
    } catch (err) {
      console.error("Failed to fetch stock history", err);
      toast.error(errorMessage(err, "Failed to load stock history"));
    } finally {
      setHistoryLoading(false);
    }
  };

  const openHistory = (rawMaterial: RawMaterial) => {
    setHistoryRawMaterial(rawMaterial);
    setMovements([]);
    loadHistory(rawMaterial, 1);
  };

  const errorClass = (errors: Record<string, string>, key: string) =>
    errors[key] ? "border-red-500 focus-visible:ring-red-500" : "";

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Raw Materials</h1>
        <p className="text-sm text-muted-foreground">The materials you buy to make products, and how much you have.</p>
      </div>
      {tenantId && (
        <div className="flex flex-wrap gap-2">
          <PermissionGuard requires="view raw material category">
            <Button variant="outline" onClick={() => setCategoriesOpen(true)}>
              <Tags className="mr-1.5 h-4 w-4" /> Categories
            </Button>
          </PermissionGuard>
          <PermissionGuard requires="create raw material">
            <Button onClick={openAdd} className="shadow-[var(--shadow-elegant)]">
              <Plus className="mr-1.5 h-4 w-4" /> Add Raw Material
            </Button>
          </PermissionGuard>
        </div>
      )}
    </div>
  );

  if (!tenantId) {
    return (
      <div className="space-y-6">
        {header}
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-12 text-center text-muted-foreground">
          <Building2 className="h-8 w-8" />
          <p>Select a tenant from the header to view and manage its raw materials.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}

      <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
        <form onSubmit={handleSearch} className="p-4 border-b border-border flex flex-wrap items-center gap-3 bg-muted/20">
          <div className="relative flex-1 min-w-[250px] max-w-sm">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Filter by code, name or category..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-input"
              checked={lowStockOnly}
              onChange={(e) => { setLowStockOnly(e.target.checked); setCurrentPage(1); }}
            />
            Low stock only
          </label>

          <div className="flex items-center gap-2">
            <Button type="submit" className="shadow-[var(--shadow-elegant)]">
              <Search className="mr-1.5 h-4 w-4" /> Search
            </Button>
            {(search || lowStockOnly) && (
              <Button type="button" variant="destructive" onClick={handleClearSearch}>
                <X className="mr-1.5 h-4 w-4" /> Clear
              </Button>
            )}
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-6 py-3 font-medium">#</th>
                <th className="px-6 py-3 font-medium">CODE</th>
                <th className="px-6 py-3 font-medium">NAME</th>
                <th className="px-6 py-3 font-medium text-right">STOCK</th>
                {canViewCost && <th className="px-6 py-3 font-medium text-right">AVG COST</th>}
                <th className="px-6 py-3 font-medium text-right">REORDER AT</th>
                <th className="px-6 py-3 font-medium">STATUS</th>
                <th className="px-6 py-3 font-medium text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={canViewCost ? 8 : 7} className="px-6 py-12 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
                  </td>
                </tr>
              ) : rawMaterials.length === 0 ? (
                <tr>
                  <td colSpan={canViewCost ? 8 : 7} className="px-6 py-8 text-center text-muted-foreground">
                    No raw materials found.
                  </td>
                </tr>
              ) : (
                rawMaterials.map((rawMaterial, index) => (
                  <tr key={rawMaterial.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4 text-muted-foreground align-middle">
                      {(currentPage - 1) * perPage + index + 1}
                    </td>
                    <td className="px-6 py-4 font-mono text-xs text-muted-foreground align-middle">
                      {rawMaterial.code}
                    </td>
                    <td className="px-6 py-4 align-middle">
                      <div className="font-medium">{rawMaterial.name}</div>
                      {rawMaterial.raw_material_category && (
                        <div className="text-xs text-muted-foreground">{rawMaterial.raw_material_category.name}</div>
                      )}
                    </td>
                    <td className={`px-6 py-4 align-middle text-right whitespace-nowrap font-medium ${
                      rawMaterial.is_low_stock ? "text-red-600 dark:text-red-400" : ""
                    }`}>
                      <span className="inline-flex items-center gap-1">
                        {rawMaterial.is_low_stock && (
                          <AlertTriangle className="h-3.5 w-3.5" aria-label="Low on stock" />
                        )}
                        {formatQty(rawMaterial.stock_quantity)} {rawMaterial.unit}
                      </span>
                    </td>
                    {canViewCost && (
                      <td className="px-6 py-4 align-middle text-right whitespace-nowrap text-muted-foreground">
                        {Number(rawMaterial.average_cost) > 0 ? formatMoney(rawMaterial.average_cost) : "-"}
                      </td>
                    )}
                    <td className="px-6 py-4 align-middle text-right whitespace-nowrap text-muted-foreground">
                      {rawMaterial.reorder_level !== null ? `${formatQty(rawMaterial.reorder_level)} ${rawMaterial.unit}` : "-"}
                    </td>
                    <td className="px-6 py-4 align-middle">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        rawMaterial.is_active
                          ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                          : "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400"
                      }`}>
                        {rawMaterial.is_active ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right align-middle">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-foreground border border-border rounded-lg transition-colors"
                          onClick={() => openHistory(rawMaterial)}
                          title="Stock History"
                        >
                          <History className="h-4 w-4" />
                        </Button>
                        <PermissionGuard requires="create raw material movement">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-green-600 hover:text-green-700 hover:bg-green-50 dark:hover:bg-green-900/30 border border-border hover:border-green-200 dark:hover:border-green-800 rounded-lg transition-colors"
                            onClick={() => openAdjust(rawMaterial)}
                            title="Update Stock"
                          >
                            <ArrowUpDown className="h-4 w-4" />
                          </Button>
                        </PermissionGuard>
                        <PermissionGuard requires="edit raw material">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 border border-border hover:border-blue-200 dark:hover:border-blue-800 rounded-lg transition-colors"
                            onClick={() => openEdit(rawMaterial)}
                            title="Edit Raw Material"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        </PermissionGuard>
                        <PermissionGuard requires="delete raw material">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 border border-border hover:border-red-200 dark:hover:border-red-800 rounded-lg transition-colors"
                            onClick={() => setRawMaterialToDelete(rawMaterial)}
                            title="Delete Raw Material"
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

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-muted/10">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Rows per page:</span>
            <select
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="h-8 rounded-md border border-input bg-background px-2 py-1 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value={10}>10</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>

          <div className="flex items-center gap-4">
            <span className="text-sm text-muted-foreground">
              Page {currentPage} of {totalPages || 1} ({totalRecords} total)
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1 || loading}
              >
                &lt;
              </Button>
              {getPageNumbers().map((p, idx) => (
                p === "..." ? (
                  <span key={`ellipsis-${idx}`} className="px-1 text-muted-foreground">...</span>
                ) : (
                  <Button
                    key={`page-${p}`}
                    variant={currentPage === p ? "default" : "outline"}
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => setCurrentPage(p as number)}
                    disabled={loading || currentPage === p}
                  >
                    {p}
                  </Button>
                )
              ))}
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages || loading}
              >
                &gt;
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Add / Edit Dialog */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>{form.id ? "Edit Raw Material" : "Add Raw Material"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleFormSubmit} className="space-y-4 pt-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="rm-name">Name <span className="text-red-500">*</span></Label>
                <Input
                  id="rm-name"
                  placeholder="e.g. Satin Ribbon - Red"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className={errorClass(formErrors, "name")}
                />
                {formErrors.name && <p className="text-xs text-destructive">{formErrors.name}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="rm-category">Category</Label>
                <select
                  id="rm-category"
                  value={form.categoryId}
                  onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                  className={`${selectClass} ${formErrors.raw_material_category_id ? "border-red-500" : "border-input"}`}
                >
                  <option value="">No category</option>
                  {categoryOptions.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}{!category.is_active ? " (inactive)" : ""}
                    </option>
                  ))}
                </select>
                {formErrors.raw_material_category_id && (
                  <p className="text-xs text-destructive">{formErrors.raw_material_category_id}</p>
                )}
                {canViewCategories && categories.length === 0 && (
                  <p className="text-xs text-muted-foreground">Add categories with the Categories button.</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="rm-unit">Unit <span className="text-red-500">*</span></Label>
                <select
                  id="rm-unit"
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  className={`${selectClass} ${formErrors.unit ? "border-red-500" : "border-input"}`}
                >
                  <option value="" disabled>Select unit</option>
                  {UNITS.map((unit) => (
                    <option key={unit} value={unit}>{unit}</option>
                  ))}
                </select>
                {formErrors.unit && <p className="text-xs text-destructive">{formErrors.unit}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="rm-reorder">Reorder Level</Label>
                <Input
                  id="rm-reorder"
                  type="number"
                  min="0"
                  step="any"
                  placeholder="Optional"
                  value={form.reorder_level}
                  onChange={(e) => setForm({ ...form, reorder_level: e.target.value })}
                  className={errorClass(formErrors, "reorder_level")}
                />
                {formErrors.reorder_level ? (
                  <p className="text-xs text-destructive">{formErrors.reorder_level}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">Flagged as low stock at or below this.</p>
                )}
              </div>

              {form.id ? (
                <div className="space-y-2">
                  <Label htmlFor="rm-status">Status <span className="text-red-500">*</span></Label>
                  <select
                    id="rm-status"
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className={`${selectClass} border-input`}
                  >
                    <option value="1">Active</option>
                    <option value="0">Inactive</option>
                  </select>
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="rm-opening">Opening Stock{form.unit && ` (${form.unit})`}</Label>
                  <Input
                    id="rm-opening"
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0"
                    value={form.opening_stock}
                    onChange={(e) => setForm({ ...form, opening_stock: e.target.value })}
                    className={errorClass(formErrors, "opening_stock")}
                  />
                  {formErrors.opening_stock && <p className="text-xs text-destructive">{formErrors.opening_stock}</p>}
                </div>
              )}

              {!form.id && canViewCost && (
                <div className="space-y-2">
                  <Label htmlFor="rm-opening-cost">Opening Unit Cost</Label>
                  <Input
                    id="rm-opening-cost"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={form.opening_cost}
                    onChange={(e) => setForm({ ...form, opening_cost: e.target.value })}
                    className={errorClass(formErrors, "opening_cost")}
                  />
                  {formErrors.opening_cost && <p className="text-xs text-destructive">{formErrors.opening_cost}</p>}
                </div>
              )}

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="rm-remarks">Remarks</Label>
                <Textarea
                  id="rm-remarks"
                  placeholder="e.g. Usual supplier, storage notes"
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                  className={errorClass(formErrors, "remarks")}
                />
                {formErrors.remarks && <p className="text-xs text-destructive">{formErrors.remarks}</p>}
              </div>
            </div>

            <DialogFooter className="pt-4 border-t border-border">
              <Button type="button" variant="outline" onClick={() => setIsFormOpen(false)} disabled={submitLoading}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitLoading}>
                {submitLoading ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Saving...
                  </>
                ) : form.id ? (
                  "Save Changes"
                ) : (
                  "Create Raw Material"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Update Stock Dialog */}
      <Dialog open={adjustRawMaterial !== null} onOpenChange={(open) => !open && setAdjustRawMaterial(null)}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>Update Stock</DialogTitle>
          </DialogHeader>
          {adjustRawMaterial && (
            <form onSubmit={handleAdjustSubmit} className="space-y-4 pt-4">
              <div className="rounded-lg bg-muted/40 px-4 py-3 text-sm">
                <div className="font-medium">{adjustRawMaterial.name}</div>
                <div className="text-xs text-muted-foreground">
                  {adjustRawMaterial.code} · On hand {formatQty(adjustRawMaterial.stock_quantity)} {adjustRawMaterial.unit}
                  {canViewCost && Number(adjustRawMaterial.average_cost) > 0 && ` · Avg cost ${formatMoney(adjustRawMaterial.average_cost)}`}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="adjust-type">Type <span className="text-red-500">*</span></Label>
                  <select
                    id="adjust-type"
                    value={adjustForm.type}
                    onChange={(e) => setAdjustForm({ ...adjustForm, type: e.target.value })}
                    className={`${selectClass} border-input`}
                  >
                    <option value={RAW_MATERIAL_MOVEMENT_STOCK_IN}>Stock In (received)</option>
                    <option value={RAW_MATERIAL_MOVEMENT_ADJUSTMENT}>Adjustment (count, damage, loss)</option>
                  </select>
                </div>

                {!isStockIn && (
                  <div className="space-y-2">
                    <Label htmlFor="adjust-direction">Direction <span className="text-red-500">*</span></Label>
                    <select
                      id="adjust-direction"
                      value={adjustForm.direction}
                      onChange={(e) => setAdjustForm({ ...adjustForm, direction: e.target.value as "add" | "remove" })}
                      className={`${selectClass} border-input`}
                    >
                      <option value="add">Add to stock</option>
                      <option value="remove">Remove from stock</option>
                    </select>
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="adjust-quantity">
                    Quantity ({adjustRawMaterial.unit}) <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="adjust-quantity"
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0"
                    value={adjustForm.quantity}
                    onChange={(e) => setAdjustForm({ ...adjustForm, quantity: e.target.value })}
                    className={errorClass(adjustErrors, "quantity")}
                  />
                  {adjustErrors.quantity && <p className="text-xs text-destructive">{adjustErrors.quantity}</p>}
                </div>

                {isStockIn && canViewCost && (
                  <div className="space-y-2">
                    <Label htmlFor="adjust-unit-cost">Unit Cost</Label>
                    <Input
                      id="adjust-unit-cost"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={adjustForm.unitCost}
                      onChange={(e) => setAdjustForm({ ...adjustForm, unitCost: e.target.value })}
                      className={errorClass(adjustErrors, "unit_cost")}
                    />
                    {adjustErrors.unit_cost ? (
                      <p className="text-xs text-destructive">{adjustErrors.unit_cost}</p>
                    ) : (
                      <p className="text-xs text-muted-foreground">Updates the average cost. Leave empty to keep it as is.</p>
                    )}
                  </div>
                )}

                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="adjust-remarks">Remarks</Label>
                  <Textarea
                    id="adjust-remarks"
                    placeholder={isStockIn ? "e.g. Bought at the market" : "e.g. 2 m damaged"}
                    value={adjustForm.remarks}
                    onChange={(e) => setAdjustForm({ ...adjustForm, remarks: e.target.value })}
                    className={errorClass(adjustErrors, "remarks")}
                  />
                  {adjustErrors.remarks && <p className="text-xs text-destructive">{adjustErrors.remarks}</p>}
                </div>
              </div>

              <DialogFooter className="pt-4 border-t border-border">
                <Button type="button" variant="outline" onClick={() => setAdjustRawMaterial(null)} disabled={submitLoading}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitLoading}>
                  {submitLoading ? (
                    <>
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Saving...
                    </>
                  ) : (
                    "Update Stock"
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Stock History Dialog */}
      <Dialog open={historyRawMaterial !== null} onOpenChange={(open) => !open && setHistoryRawMaterial(null)}>
        <DialogContent className="sm:max-w-[850px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Stock History</DialogTitle>
          </DialogHeader>
          {historyRawMaterial && (
            <div className="space-y-4 pt-2">
              <div className="rounded-lg bg-muted/40 px-4 py-3 text-sm">
                <div className="font-medium">{historyRawMaterial.name}</div>
                <div className="text-xs text-muted-foreground">{historyRawMaterial.code} · {historyRawMaterial.unit}</div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm text-left">
                  <thead className="bg-muted/50 text-muted-foreground text-xs">
                    <tr>
                      <th className="px-4 py-2 font-medium">DATE</th>
                      <th className="px-4 py-2 font-medium">TYPE</th>
                      <th className="px-4 py-2 font-medium text-right">QTY</th>
                      <th className="px-4 py-2 font-medium text-right">BALANCE</th>
                      {canViewCost && <th className="px-4 py-2 font-medium text-right">UNIT COST</th>}
                      <th className="px-4 py-2 font-medium">REMARKS</th>
                      <th className="px-4 py-2 font-medium">BY</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {movements.map((movement) => {
                      const quantity = Number(movement.quantity);
                      return (
                        <tr key={movement.id}>
                          <td className="px-4 py-2 whitespace-nowrap text-muted-foreground">
                            {format(new Date(movement.created_at), "MMM dd, yyyy HH:mm")}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap">{movement.type_label}</td>
                          <td className={`px-4 py-2 text-right font-medium whitespace-nowrap ${
                            quantity > 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"
                          }`}>
                            {quantity > 0 ? "+" : ""}{formatQty(quantity)}
                          </td>
                          <td className="px-4 py-2 text-right whitespace-nowrap">{formatQty(movement.balance_after)}</td>
                          {canViewCost && (
                            <td className="px-4 py-2 text-right whitespace-nowrap text-muted-foreground">
                              {movement.unit_cost !== null && Number(movement.unit_cost) > 0 ? formatMoney(movement.unit_cost) : "-"}
                            </td>
                          )}
                          <td className="px-4 py-2 text-muted-foreground max-w-[200px] truncate" title={movement.remarks || ""}>
                            {movement.remarks || "-"}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-muted-foreground">{movement.created_by?.name || "-"}</td>
                        </tr>
                      );
                    })}
                    {!historyLoading && movements.length === 0 && (
                      <tr>
                        <td colSpan={canViewCost ? 7 : 6} className="px-4 py-6 text-center text-muted-foreground">No stock movements yet.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {historyLoading ? (
                <div className="text-center">
                  <Loader2 className="h-5 w-5 animate-spin text-primary mx-auto" />
                </div>
              ) : historyPage < historyLastPage && (
                <div className="text-center">
                  <Button variant="outline" size="sm" onClick={() => loadHistory(historyRawMaterial, historyPage + 1)}>
                    Load more
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={rawMaterialToDelete !== null} onOpenChange={(open) => !open && setRawMaterialToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Raw Material</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{rawMaterialToDelete?.name}</strong>? Its stock must be zero first.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitLoading}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDeleteSubmit();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={submitLoading}
            >
              {submitLoading ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Deleting...
                </>
              ) : (
                "Delete"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <RawMaterialCategoriesDialog
        open={categoriesOpen}
        onOpenChange={setCategoriesOpen}
        onChanged={() => {
          reloadCategories();
          refetch();
        }}
      />
    </div>
  );
}
