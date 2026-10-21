import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { Search, Plus, Loader2, Pencil, Trash2, X } from "lucide-react";
import PermissionGuard from "@/components/PermissionGuard";
import { toast } from "sonner";
import api from "@/lib/api";

export default function Tenants() {
  const navigate = useNavigate();
  const [tenants, setTenants] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [filterPlan, setFilterPlan] = useState("");
  const [filterStatus, setFilterStatus] = useState("");

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  // Dialog open states for delete
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [tenantToDelete, setTenantToDelete] = useState<any | null>(null);

  useEffect(() => {
    fetchTenants();
  }, [currentPage, perPage]);

  const fetchTenants = async (overrideFilters?: { search?: string, plan?: string, status?: string }) => {
    try {
      setLoading(true);
      const params = {
        search: overrideFilters?.search !== undefined ? overrideFilters.search : (search || undefined),
        subscription_plan: overrideFilters?.plan !== undefined ? overrideFilters.plan : (filterPlan || undefined),
        status: overrideFilters?.status !== undefined ? overrideFilters.status : (filterStatus || undefined),
        page: currentPage,
        per_page: perPage,
      };
      const res = await api.get("/tenants", { params });
      const dataPayload = res.data?.data;
      if (dataPayload && Array.isArray(dataPayload.data)) {
        setTenants(dataPayload.data);
        setTotalPages(dataPayload.last_page || 1);
        setTotalRecords(dataPayload.total || 0);
      } else {
        setTenants(dataPayload || []);
        setTotalPages(1);
        setTotalRecords((dataPayload || []).length);
      }
    } catch (err) {
      console.error("Failed to fetch tenants", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchTenants();
  };

  const handleClearSearch = () => {
    setSearch("");
    setFilterPlan("");
    setFilterStatus("");
    setCurrentPage(1);
    fetchTenants({ search: "", plan: "", status: "" });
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

  const handleDeleteSubmit = async () => {
    if (!tenantToDelete) return;

    try {
      setSubmitLoading(true);
      await api.delete(`/tenants/${tenantToDelete.id}`);
      toast.success("Tenant deleted successfully");
      setIsDeleteOpen(false);
      setTenantToDelete(null);
      fetchTenants();
    } catch (err: any) {
      const msg = err.response?.data?.message || "Failed to delete tenant";
      toast.error(msg);
    } finally {
      setSubmitLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Tenants</h1>
          <p className="text-sm text-muted-foreground">Manage tenant businesses and their owners.</p>
        </div>
        <PermissionGuard requires="create tenant">
          <Button
            onClick={() => navigate("/admin/tenants/create")}
            className="shadow-[var(--shadow-elegant)]"
          >
            <Plus className="mr-1.5 h-4 w-4" /> Add Tenant
          </Button>
        </PermissionGuard>
      </div>

      <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
        <form onSubmit={handleSearch} className="p-4 border-b border-border flex flex-wrap items-center gap-3 bg-muted/20">
          <div className="relative flex-1 min-w-[250px] max-w-sm">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Filter by code, name, email, phone..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            value={filterPlan}
            onChange={(e) => setFilterPlan(e.target.value)}
            className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-w-[130px]"
          >
            <option value="">All Plans</option>
            <option value="FREE">Free</option>
            <option value="BASIC">Basic</option>
            <option value="PRO">Pro</option>
            <option value="ENTERPRISE">Enterprise</option>
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-w-[130px]"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="SUSPENDED">Suspended</option>
          </select>

          <div className="flex items-center gap-2">
            <Button type="submit" className="shadow-[var(--shadow-elegant)]">
              <Search className="mr-1.5 h-4 w-4" /> Search
            </Button>
            {(search || filterPlan || filterStatus) && (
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
                <th className="px-6 py-3 font-medium">EMAIL</th>
                <th className="px-6 py-3 font-medium">PHONE</th>
                <th className="px-6 py-3 font-medium">PLAN</th>
                <th className="px-6 py-3 font-medium">OWNER</th>
                <th className="px-6 py-3 font-medium">STATUS</th>
                <th className="px-6 py-3 font-medium text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-6 py-12 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
                  </td>
                </tr>
              ) : tenants.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-8 text-center text-muted-foreground">
                    No tenants found.
                  </td>
                </tr>
              ) : (
                tenants.map((tenant, index) => (
                  <tr key={tenant.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4 text-muted-foreground align-middle">
                      {(currentPage - 1) * perPage + index + 1}
                    </td>
                    <td className="px-6 py-4 font-mono text-xs text-muted-foreground align-middle">
                      {tenant.code}
                    </td>
                    <td className="px-6 py-4 font-medium align-middle">
                      <div>{tenant.name}</div>
                    </td>
                    <td className="px-6 py-4 align-middle">{tenant.email}</td>
                    <td className="px-6 py-4 align-middle text-muted-foreground whitespace-nowrap">
                      {Array.isArray(tenant.phone) ? tenant.phone.join(", ") : tenant.phone}
                    </td>
                    <td className="px-6 py-4 align-middle">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                        tenant.subscription_plan?.toLowerCase() === 'enterprise' ? 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400' :
                        tenant.subscription_plan?.toLowerCase() === 'pro' ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400' :
                        'bg-slate-100 text-slate-800 dark:bg-slate-800/50 dark:text-slate-300'
                      }`}>
                        {tenant.subscription_plan || 'basic'}
                      </span>
                    </td>
                    <td className="px-6 py-4 align-middle">
                      {tenant.owner ? (
                        <div>
                          <div className="font-medium">{tenant.owner.name}</div>
                          <div className="text-xs text-muted-foreground">{tenant.owner.email}</div>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4 align-middle">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${
                        tenant.status?.toUpperCase() === 'ACTIVE' ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400' :
                        tenant.status?.toUpperCase() === 'SUSPENDED' ? 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400' :
                        'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400'
                      }`}>
                        {tenant.status || 'ACTIVE'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right align-middle">
                      <div className="flex items-center justify-end gap-2">
                        <PermissionGuard requires="edit tenant">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 border border-border hover:border-blue-200 dark:hover:border-blue-800 rounded-lg transition-colors"
                            onClick={() => navigate(`/admin/tenants/${tenant.id}/edit`)}
                            title="Edit Tenant"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        </PermissionGuard>
                        <PermissionGuard requires="delete tenant">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 border border-border hover:border-red-200 dark:hover:border-red-800 rounded-lg transition-colors"
                            onClick={() => {
                              setTenantToDelete(tenant);
                              setIsDeleteOpen(true);
                            }}
                            title="Delete Tenant"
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

      {/* Delete Confirmation Alert */}
      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the tenant "{tenantToDelete?.name}" Its users will no longer be able to sign in.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitLoading}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDeleteSubmit();
              }}
              disabled={submitLoading}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {submitLoading ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Deleting...
                </>
              ) : (
                "Delete Tenant"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
