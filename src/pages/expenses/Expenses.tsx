import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Building2, Loader2, Pencil, Plus, Search, Tags, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import PermissionGuard from "@/components/PermissionGuard";
import { usePermission } from "@/hooks/usePermission";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import { errorMessage } from "@/lib/apiErrors";
import { formatMoney, selectClass } from "@/pages/catalogue/catalogue";
import { PAYMENT_TYPES, formatDate } from "@/pages/orders/orders";
import { PERIOD_PRESETS, thisMonth } from "@/pages/reports/reports";
import ExpenseCategoriesDialog from "./ExpenseCategoriesDialog";
import ExpenseFormDialog from "./ExpenseFormDialog";
import { Expense, ExpenseSummary, useExpenseCategories } from "./expenses";

// Business expenses (/expenses): electricity, rent, salaries... Listed for a period (this month to
// start with), with the total and the biggest categories above the list
export default function Expenses() {
  const { user: authUser } = useAuth();
  const tenantId = getEffectiveTenantId(authUser);
  const canViewCategories = usePermission("view expense category");
  const { categories, reload: reloadCategories } = useExpenseCategories(Boolean(tenantId) && canViewCategories);

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [summary, setSummary] = useState<ExpenseSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [dateFrom, setDateFrom] = useState(thisMonth().from);
  const [dateTo, setDateTo] = useState(thisMonth().to);

  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!tenantId) {
      setExpenses([]);
      setLoading(false);
      return;
    }
    fetchExpenses({ page: currentPage, per_page: perPage });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, perPage, tenantId, categoryFilter, methodFilter, dateFrom, dateTo]);

  const filterParams = (term: string) => {
    const params: Record<string, string> = {};
    if (term) params.search = term;
    if (categoryFilter) params.expense_category_id = categoryFilter;
    if (methodFilter) params.payment_method = methodFilter;
    if (dateFrom) params.date_from = dateFrom;
    if (dateTo) params.date_to = dateTo;
    return params;
  };

  const fetchExpenses = async (filters: { search?: string; page?: number; per_page?: number }) => {
    try {
      setLoading(true);
      const params = filterParams(filters.search ?? search);
      const [listRes, summaryRes] = await Promise.all([
        api.get("/expenses", { params: { ...params, page: filters.page, per_page: filters.per_page } }),
        api.get("/expenses/summary", { params }),
      ]);
      const dataPayload = listRes.data?.data;
      setExpenses(dataPayload?.data || []);
      setTotalPages(dataPayload?.last_page || 1);
      setTotalRecords(dataPayload?.total || 0);
      setSummary(summaryRes.data?.data || null);
    } catch (err) {
      console.error("Failed to fetch expenses", err);
      toast.error(errorMessage(err, "Failed to load expenses"));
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
    fetchExpenses({ page: 1, per_page: perPage });
  };

  const month = thisMonth();
  const hasFilters = search || categoryFilter || methodFilter || dateFrom !== month.from || dateTo !== month.to;

  const handleClear = () => {
    const onlySearch = !categoryFilter && !methodFilter && dateFrom === month.from && dateTo === month.to;
    setSearch("");
    setCategoryFilter("");
    setMethodFilter("");
    setDateFrom(month.from);
    setDateTo(month.to);
    setCurrentPage(1);
    if (onlySearch) fetchExpenses({ search: "", page: 1, per_page: perPage });
  };

  const applyPreset = (key: string) => {
    const preset = PERIOD_PRESETS.find((p) => p.key === key);
    if (!preset) return;
    const range = preset.range();
    setDateFrom(range.from);
    setDateTo(range.to);
    setCurrentPage(1);
  };

  const refetch = () => fetchExpenses({ page: currentPage, per_page: perPage });

  const deleteExpense = async () => {
    if (!toDelete) return;
    try {
      setDeleting(true);
      await api.delete(`/expenses/${toDelete.id}`);
      toast.success("Expense deleted successfully");
      setToDelete(null);
      refetch();
    } catch (err) {
      console.error("Failed to delete the expense", err);
      toast.error(errorMessage(err, "Failed to delete the expense"));
    } finally {
      setDeleting(false);
    }
  };

  const activePreset = PERIOD_PRESETS.find((p) => {
    const range = p.range();
    return range.from === dateFrom && range.to === dateTo;
  })?.key ?? "";

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Expenses</h1>
        <p className="text-sm text-muted-foreground">
          Money spent running the business: electricity, rent, salaries. They come off the gross profit in Reports.
        </p>
      </div>
      {tenantId && (
        <div className="flex flex-wrap gap-2">
          <PermissionGuard requires="view expense category">
            <Button variant="outline" onClick={() => setCategoriesOpen(true)}>
              <Tags className="mr-1.5 h-4 w-4" /> Categories
            </Button>
          </PermissionGuard>
          <PermissionGuard requires="create expense">
            <Button onClick={() => { setEditing(null); setFormOpen(true); }} className="shadow-[var(--shadow-elegant)]">
              <Plus className="mr-1.5 h-4 w-4" /> Add Expense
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
          <p>Select a tenant from the header to view its expenses.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5 shadow-[var(--shadow-soft)]">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Total</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight">{formatMoney(summary?.total ?? 0)}</p>
          <p className="text-xs text-muted-foreground">
            {summary?.count ?? 0} {summary?.count === 1 ? "expense" : "expenses"}
            {dateFrom && dateTo ? `, ${formatDate(dateFrom)} – ${formatDate(dateTo)}` : ""}
          </p>
        </Card>
        {(summary?.categories || []).slice(0, 3).map((category) => (
          <Card key={category.expense_category_id} className="p-5 shadow-[var(--shadow-soft)]">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground truncate">{category.name}</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight">{formatMoney(category.total)}</p>
            <p className="text-xs text-muted-foreground">
              {summary && summary.total > 0 ? `${((category.total / summary.total) * 100).toFixed(0)}% of the total` : ""}
            </p>
          </Card>
        ))}
      </div>

      <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
        <div className="flex gap-1 overflow-x-auto border-b border-border px-4 pt-3">
          {PERIOD_PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => applyPreset(preset.key)}
              className={`whitespace-nowrap border-b-2 px-3 pb-2 text-sm font-medium transition-colors ${
                activePreset === preset.key
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="p-4 border-b border-border bg-muted/20">
          <form onSubmit={handleSearch} className="flex flex-wrap items-end gap-4">
            <div className="space-y-1.5 flex-1 min-w-[200px]">
              <Label htmlFor="filter-search" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Search
              </Label>
              <Input
                id="filter-search"
                placeholder="Filter by reference, remarks or category..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="space-y-1.5 min-w-[170px]">
              <Label htmlFor="filter-category" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Category
              </Label>
              <select
                id="filter-category"
                value={categoryFilter}
                onChange={(e) => { setCategoryFilter(e.target.value); setCurrentPage(1); }}
                className={`${selectClass} border-input`}
              >
                <option value="">All Categories</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5 min-w-[150px]">
              <Label htmlFor="filter-method" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Paid By
              </Label>
              <select
                id="filter-method"
                value={methodFilter}
                onChange={(e) => { setMethodFilter(e.target.value); setCurrentPage(1); }}
                className={`${selectClass} border-input`}
              >
                <option value="">Any</option>
                {Object.entries(PAYMENT_TYPES).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5 min-w-[150px]">
              <Label htmlFor="filter-date-from" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">From</Label>
              <Input id="filter-date-from" type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setCurrentPage(1); }} />
            </div>
            <div className="space-y-1.5 min-w-[150px]">
              <Label htmlFor="filter-date-to" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">To</Label>
              <Input id="filter-date-to" type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setCurrentPage(1); }} />
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit" className="shadow-[var(--shadow-elegant)]">
                <Search className="mr-1.5 h-4 w-4" /> Search
              </Button>
              {hasFilters && (
                <Button type="button" variant="destructive" onClick={handleClear}>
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
                <th className="px-6 py-3 font-medium">DATE</th>
                <th className="px-6 py-3 font-medium">CATEGORY</th>
                <th className="px-6 py-3 font-medium">PAID BY</th>
                <th className="px-6 py-3 font-medium">REFERENCE / REMARKS</th>
                <th className="px-6 py-3 font-medium text-right">AMOUNT</th>
                <th className="px-6 py-3 font-medium text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
                  </td>
                </tr>
              ) : expenses.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-muted-foreground">
                    No expenses found.
                  </td>
                </tr>
              ) : (
                expenses.map((expense, index) => (
                  <tr key={expense.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4 text-muted-foreground align-middle">{(currentPage - 1) * perPage + index + 1}</td>
                    <td className="px-6 py-4 align-middle whitespace-nowrap">{formatDate(expense.expense_date)}</td>
                    <td className="px-6 py-4 align-middle font-medium">{expense.expense_category?.name ?? "-"}</td>
                    <td className="px-6 py-4 align-middle">{expense.payment_method_label ?? "-"}</td>
                    <td className="px-6 py-4 align-middle">
                      {expense.reference && <div className="font-mono text-xs">{expense.reference}</div>}
                      {expense.remarks && <div className="text-xs text-muted-foreground line-clamp-2">{expense.remarks}</div>}
                      {!expense.reference && !expense.remarks && <span className="text-muted-foreground">-</span>}
                    </td>
                    <td className="px-6 py-4 align-middle text-right whitespace-nowrap font-medium">{formatMoney(expense.amount)}</td>
                    <td className="px-6 py-4 text-right align-middle">
                      <div className="flex items-center justify-end gap-2">
                        <PermissionGuard requires="edit expense">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 border border-border hover:border-blue-200 dark:hover:border-blue-800 rounded-lg transition-colors"
                            onClick={() => { setEditing(expense); setFormOpen(true); }}
                            title="Edit Expense"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        </PermissionGuard>
                        <PermissionGuard requires="delete expense">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 border border-border hover:border-red-200 dark:hover:border-red-800 rounded-lg transition-colors"
                            onClick={() => setToDelete(expense)}
                            title="Delete Expense"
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
              onChange={(e) => { setPerPage(Number(e.target.value)); setCurrentPage(1); }}
              className="h-8 rounded-md border border-input bg-background px-2 py-1 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value={10}>10</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-muted-foreground">Page {currentPage} of {totalPages || 1} ({totalRecords} total)</span>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1 || loading}>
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
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage >= totalPages || loading}>
                &gt;
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <ExpenseFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        expense={editing}
        categories={categories}
        onSaved={refetch}
      />

      <ExpenseCategoriesDialog
        open={categoriesOpen}
        onOpenChange={setCategoriesOpen}
        onChanged={() => {
          reloadCategories();
          refetch();
        }}
      />

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Expense</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete the {toDelete?.expense_category?.name} expense of{" "}
              <strong>{formatMoney(toDelete?.amount ?? 0)}</strong> on {toDelete ? formatDate(toDelete.expense_date) : ""}? This
              action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); deleteExpense(); }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleting}
            >
              {deleting ? <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Deleting...</> : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
