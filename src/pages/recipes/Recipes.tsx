import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Search, Plus, Loader2, Pencil, Trash2, X, Building2, Eye, Package, Settings2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import PermissionGuard from "@/components/PermissionGuard";
import { usePermission } from "@/hooks/usePermission";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { formatMoney, formatQty, selectClass, variantTitle } from "@/pages/catalogue/catalogue";
import { Recipe } from "./recipes";
import RecipeFormDialog from "./RecipeFormDialog";
import CostTypesDialog from "@/pages/cost-types/CostTypesDialog";

export default function Recipes() {
  const { user: authUser } = useAuth();
  const tenantId = getEffectiveTenantId(authUser);
  const canEdit = usePermission("edit recipe");
  // Costs are purchase information, so only those who can see purchases see them
  const canViewCost = usePermission("view purchase");

  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  // Add / edit / view
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [openRecipeId, setOpenRecipeId] = useState<number | null>(null);

  const [isCostTypesOpen, setIsCostTypesOpen] = useState(false);

  // Delete
  const [recipeToDelete, setRecipeToDelete] = useState<Recipe | null>(null);

  useEffect(() => {
    if (!tenantId) {
      setRecipes([]);
      setLoading(false);
      return;
    }
    fetchRecipes({ page: currentPage, per_page: perPage });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, perPage, tenantId, statusFilter]);

  const fetchRecipes = async (filters: { search?: string; page?: number; per_page?: number }) => {
    try {
      setLoading(true);
      const params: Record<string, string | number> = {};
      const term = filters.search ?? search;
      if (term) params.search = term;
      if (statusFilter !== "") params.is_active = statusFilter;
      if (filters.page) params.page = filters.page;
      if (filters.per_page) params.per_page = filters.per_page;

      const res = await api.get("/recipes", { params });
      const dataPayload = res.data?.data;

      if (dataPayload && Array.isArray(dataPayload.data) && typeof dataPayload.current_page !== "undefined") {
        setRecipes(dataPayload.data);
        setTotalPages(dataPayload.last_page || 1);
        setTotalRecords(dataPayload.total || 0);
      } else {
        setRecipes(dataPayload || []);
        setTotalPages(1);
        setTotalRecords((dataPayload || []).length);
      }
    } catch (err) {
      console.error("Failed to fetch recipes", err);
      toast.error(errorMessage(err, "Failed to load recipes"));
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
    fetchRecipes({ page: 1, per_page: perPage });
  };

  const handleClearSearch = () => {
    setSearch("");
    setStatusFilter("");
    setCurrentPage(1);
    if (statusFilter === "") fetchRecipes({ search: "", page: 1, per_page: perPage });
  };

  const refetch = () => fetchRecipes({ page: currentPage, per_page: perPage });

  const openForm = (recipeId: number | null) => {
    setOpenRecipeId(recipeId);
    setIsFormOpen(true);
  };

  const handleDeleteSubmit = async () => {
    if (!recipeToDelete) return;

    try {
      setSubmitLoading(true);
      await api.delete(`/recipes/${recipeToDelete.id}`);
      toast.success("Recipe deleted successfully");
      setRecipeToDelete(null);
      refetch();
    } catch (err) {
      console.error("Failed to delete recipe", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to delete recipe"));
    } finally {
      setSubmitLoading(false);
    }
  };

  const columnCount = canViewCost ? 7 : 5;

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Recipes</h1>
        <p className="text-sm text-muted-foreground">The raw materials and other costs (labour, cutting, packing...) that go into one unit of each product you make.</p>
      </div>
      {tenantId && (
        <div className="flex flex-wrap items-center gap-2">
          <PermissionGuard requires="view cost type">
            <Button variant="outline" onClick={() => setIsCostTypesOpen(true)}>
              <Settings2 className="mr-1.5 h-4 w-4" /> Cost Types
            </Button>
          </PermissionGuard>
          <PermissionGuard requires="create recipe">
            <Button onClick={() => openForm(null)} className="shadow-[var(--shadow-elegant)]">
              <Plus className="mr-1.5 h-4 w-4" /> Add Recipe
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
          <p>Select a tenant from the header to view and manage its recipes.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}

      <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
        <div className="p-4 border-b border-border bg-muted/20">
          <form onSubmit={handleSearch} className="flex flex-wrap items-end gap-4">
            <div className="space-y-1.5 flex-1 min-w-[200px]">
              <Label htmlFor="filter-search" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Product, Code or SKU
              </Label>
              <Input
                id="filter-search"
                placeholder="Filter by product name, code or SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 min-w-[160px]">
              <Label htmlFor="filter-status" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Status
              </Label>
              <select
                id="filter-status"
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
                className={`${selectClass} border-input`}
              >
                <option value="">All</option>
                <option value="1">Active</option>
                <option value="0">Inactive</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <Button type="submit" className="shadow-[var(--shadow-elegant)]">
                <Search className="mr-1.5 h-4 w-4" /> Search
              </Button>
              {(search || statusFilter !== "") && (
                <Button type="button" variant="destructive" onClick={handleClearSearch}>
                  <X className="mr-1.5 h-4 w-4" /> Clear
                </Button>
              )}
            </div>
          </form>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-6 py-3 font-medium">#</th>
                <th className="px-6 py-3 font-medium">PRODUCT</th>
                <th className="px-6 py-3 font-medium">RAW MATERIALS</th>
                {canViewCost && <th className="px-6 py-3 font-medium text-right">EST. COST</th>}
                {canViewCost && <th className="px-6 py-3 font-medium text-right">SELLING</th>}
                <th className="px-6 py-3 font-medium">STATUS</th>
                <th className="px-6 py-3 font-medium text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={columnCount} className="px-6 py-12 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
                  </td>
                </tr>
              ) : recipes.length === 0 ? (
                <tr>
                  <td colSpan={columnCount} className="px-6 py-8 text-center text-muted-foreground">
                    No recipes found.
                  </td>
                </tr>
              ) : (
                recipes.map((recipe, index) => {
                  const variant = recipe.product_variant;
                  const selling = variant?.selling_price !== null && variant?.selling_price !== undefined
                    ? Number(variant.selling_price)
                    : null;
                  const materials = (recipe.items || [])
                    .map((item) => `${item.raw_material?.name ?? "?"} ${formatQty(item.quantity)} ${item.raw_material?.unit ?? ""}`.trim())
                    .join(", ");
                  return (
                    <tr key={recipe.id} className={`hover:bg-muted/30 transition-colors ${recipe.is_active ? "" : "opacity-60"}`}>
                      <td className="px-6 py-4 text-muted-foreground align-middle">
                        {(currentPage - 1) * perPage + index + 1}
                      </td>
                      <td className="px-6 py-4 align-middle">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/40">
                            {variant?.image_url ? (
                              <img src={variant.image_url} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <Package className="h-4 w-4 text-muted-foreground" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium">{variant ? variantTitle(variant) : "-"}</div>
                            <div className="text-xs text-muted-foreground font-mono">
                              {variant?.sku}
                              {variant?.deleted_at && <span className="ml-2 font-sans text-destructive">Deleted</span>}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 align-middle max-w-[320px]">
                        <div className="truncate text-muted-foreground" title={materials}>
                          <span className="font-medium text-foreground">{recipe.items_count ?? 0}</span>
                          {materials && ` · ${materials}`}
                        </div>
                      </td>
                      {canViewCost && (
                        <td className="px-6 py-4 align-middle text-right whitespace-nowrap font-medium">
                          {formatMoney(recipe.unit_cost)}
                          <div className="text-xs font-normal text-muted-foreground">
                            Other costs {formatMoney(recipe.other_cost)}
                          </div>
                        </td>
                      )}
                      {canViewCost && (
                        <td className="px-6 py-4 align-middle text-right whitespace-nowrap">
                          {selling !== null ? formatMoney(selling) : "-"}
                          {selling !== null && selling > 0 && recipe.unit_cost !== null && (
                            <div className={`text-xs ${selling - recipe.unit_cost < 0 ? "text-red-600 dark:text-red-400" : "text-green-600 dark:text-green-400"}`}>
                              {Math.round(((selling - recipe.unit_cost) / selling) * 100)}% margin
                            </div>
                          )}
                        </td>
                      )}
                      <td className="px-6 py-4 align-middle">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          recipe.is_active
                            ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                            : "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300"
                        }`}>
                          {recipe.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right align-middle">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 border border-border hover:border-blue-200 dark:hover:border-blue-800 rounded-lg transition-colors"
                            onClick={() => openForm(recipe.id)}
                            title={canEdit ? "Edit Recipe" : "View Recipe"}
                          >
                            {canEdit ? <Pencil className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </Button>
                          <PermissionGuard requires="delete recipe">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 border border-border hover:border-red-200 dark:hover:border-red-800 rounded-lg transition-colors"
                              onClick={() => setRecipeToDelete(recipe)}
                              title="Delete Recipe"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </PermissionGuard>
                        </div>
                      </td>
                    </tr>
                  );
                })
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

      <RecipeFormDialog
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        recipeId={openRecipeId}
        onSaved={refetch}
      />

      <CostTypesDialog open={isCostTypesOpen} onOpenChange={setIsCostTypesOpen} onChanged={refetch} />

      {/* Delete Confirmation */}
      <AlertDialog open={recipeToDelete !== null} onOpenChange={(open) => !open && setRecipeToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Recipe</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete the recipe for{" "}
              <strong>{recipeToDelete?.product_variant ? variantTitle(recipeToDelete.product_variant) : "this product"}</strong>?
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
    </div>
  );
}
