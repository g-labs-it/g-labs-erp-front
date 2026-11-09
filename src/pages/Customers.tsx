import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import CityInput from "@/components/CityInput";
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
import { Search, Plus, Loader2, Pencil, Trash2, X, Building2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import PermissionGuard from "@/components/PermissionGuard";
import { format } from "date-fns";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";

interface Customer {
  id: number;
  code: string;
  name: string;
  phone: string;
  phone_other: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  remarks: string | null;
  is_active: number;
  created_at: string;
}

interface CustomerForm {
  id: number | null;
  name: string;
  phone: string;
  phone_other: string;
  email: string;
  address: string;
  city: string;
  remarks: string;
  status: string;
}

const emptyForm: CustomerForm = {
  id: null,
  name: "",
  phone: "",
  phone_other: "",
  email: "",
  address: "",
  city: "",
  remarks: "",
  status: "1",
};

const selectClass =
  "flex h-10 w-full rounded-md border bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

// Mirrors PhoneNumberHelper::normalize() on the backend: 077 123 4567, 771234567 and
// +94771234567 all become 0771234567
function normalizePhone(phone: string): string {
  const digits = phone.trim().replace(/[\s\-().]/g, "");
  const international = digits.match(/^(?:\+|00)?94(\d{9})$/);
  if (international) return `0${international[1]}`;
  if (/^\d{9}$/.test(digits) && digits[0] !== "0") return `0${digits}`;
  return digits;
}

export default function Customers() {
  const { user: authUser } = useAuth();
  const tenantId = getEffectiveTenantId(authUser);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);

  const [search, setSearch] = useState("");

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  // Dialog open states
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  // Form states
  const [addForm, setAddForm] = useState<CustomerForm>(emptyForm);
  const [addErrors, setAddErrors] = useState<Record<string, string>>({});
  const [editForm, setEditForm] = useState<CustomerForm>(emptyForm);
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);

  useEffect(() => {
    if (!tenantId) {
      setCustomers([]);
      setLoading(false);
      return;
    }
    fetchCustomers({ search, page: currentPage, per_page: perPage });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, perPage, tenantId]);

  const fetchCustomers = async (filters?: { search?: string; page?: number; per_page?: number }) => {
    try {
      setLoading(true);
      const params: Record<string, string | number> = {};
      if (filters?.search) params.search = filters.search;
      if (filters?.page) params.page = filters.page;
      if (filters?.per_page) params.per_page = filters.per_page;

      const res = await api.get("/customers", { params });
      const dataPayload = res.data?.data;

      if (dataPayload && Array.isArray(dataPayload.data) && typeof dataPayload.current_page !== "undefined") {
        setCustomers(dataPayload.data);
        setTotalPages(dataPayload.last_page || 1);
        setTotalRecords(dataPayload.total || 0);
      } else {
        setCustomers(dataPayload || []);
        setTotalPages(1);
        setTotalRecords((dataPayload || []).length);
      }
    } catch (err) {
      console.error("Failed to fetch customers", err);
      toast.error(errorMessage(err, "Failed to load customers"));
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
    fetchCustomers({ search, page: 1, per_page: perPage });
  };

  const handleClearSearch = () => {
    setSearch("");
    setCurrentPage(1);
    fetchCustomers({ search: "", page: 1, per_page: perPage });
  };

  const refetch = () => fetchCustomers({ search, page: currentPage, per_page: perPage });

  const validateForm = (form: CustomerForm) => {
    const errors: Record<string, string> = {};
    const phone = normalizePhone(form.phone);
    const phoneOther = normalizePhone(form.phone_other);
    if (!form.name.trim()) errors.name = "Name is required";
    if (!phone) {
      errors.phone = "Phone is required";
    } else if (!/^0\d{9}$/.test(phone)) {
      errors.phone = "Enter a valid 10-digit phone number (e.g. 0771234567)";
    }
    if (phoneOther && !/^0\d{9}$/.test(phoneOther)) {
      errors.phone_other = "Enter a valid 10-digit phone number (e.g. 0771234567)";
    } else if (phoneOther && phoneOther === phone) {
      errors.phone_other = "The other phone number must be different from the main one";
    }
    if (form.email.trim() && !/\S+@\S+\.\S+/.test(form.email)) errors.email = "Invalid email format";
    return errors;
  };

  const toPayload = (form: CustomerForm) => ({
    name: form.name.trim(),
    phone: normalizePhone(form.phone),
    phone_other: normalizePhone(form.phone_other) || null,
    email: form.email.trim() || null,
    address: form.address.trim() || null,
    city: form.city.trim() || null,
    remarks: form.remarks.trim() || null,
    is_active: Number(form.status),
  });

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateForm(addForm);
    setAddErrors(errors);
    if (Object.keys(errors).length > 0) return;

    try {
      setSubmitLoading(true);
      await api.post("/customers", toPayload(addForm));
      toast.success("Customer created successfully");
      setIsAddOpen(false);
      setAddForm(emptyForm);
      refetch();
    } catch (err) {
      console.error("Failed to create customer", err);
      toast.error(errorMessage(err, "Failed to create customer"));
      setAddErrors(fieldErrors(err));
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateForm(editForm);
    setEditErrors(errors);
    if (Object.keys(errors).length > 0 || !editForm.id) return;

    try {
      setSubmitLoading(true);
      await api.put(`/customers/${editForm.id}`, toPayload(editForm));
      toast.success("Customer updated successfully");
      setIsEditOpen(false);
      refetch();
    } catch (err) {
      console.error("Failed to update customer", err);
      toast.error(errorMessage(err, "Failed to update customer"));
      setEditErrors(fieldErrors(err));
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleDeleteSubmit = async () => {
    if (!customerToDelete) return;

    try {
      setSubmitLoading(true);
      await api.delete(`/customers/${customerToDelete.id}`);
      toast.success("Customer deleted successfully");
      setIsDeleteOpen(false);
      setCustomerToDelete(null);
      refetch();
    } catch (err) {
      console.error("Failed to delete customer", err);
      toast.error(errorMessage(err, "Failed to delete customer"));
    } finally {
      setSubmitLoading(false);
    }
  };

  // Add and Edit share the same fields - only the ids, state and handlers differ
  const renderFormFields = (
    prefix: string,
    form: CustomerForm,
    setForm: (form: CustomerForm) => void,
    errors: Record<string, string>
  ) => (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="space-y-2">
        <Label htmlFor={`${prefix}-name`}>Name <span className="text-red-500">*</span></Label>
        <Input
          id={`${prefix}-name`}
          placeholder="Nimal Perera"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className={errors.name ? "border-red-500 focus-visible:ring-red-500" : ""}
        />
        {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${prefix}-phone`}>Phone Number <span className="text-red-500">*</span></Label>
        <Input
          id={`${prefix}-phone`}
          placeholder="0771234567"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
          className={errors.phone ? "border-red-500 focus-visible:ring-red-500" : ""}
        />
        {errors.phone && <p className="text-xs text-destructive">{errors.phone}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${prefix}-phone-other`}>Other Phone Number</Label>
        <Input
          id={`${prefix}-phone-other`}
          placeholder="0711234567"
          value={form.phone_other}
          onChange={(e) => setForm({ ...form, phone_other: e.target.value })}
          className={errors.phone_other ? "border-red-500 focus-visible:ring-red-500" : ""}
        />
        {errors.phone_other && <p className="text-xs text-destructive">{errors.phone_other}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${prefix}-email`}>Email Address</Label>
        <Input
          id={`${prefix}-email`}
          type="email"
          placeholder="nimal@example.com"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className={errors.email ? "border-red-500 focus-visible:ring-red-500" : ""}
        />
        {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${prefix}-city`}>City</Label>
        <CityInput
          id={`${prefix}-city`}
          value={form.city}
          onChange={(city) => setForm({ ...form, city })}
          className={errors.city ? "border-red-500 focus-visible:ring-red-500" : ""}
        />
        {errors.city && <p className="text-xs text-destructive">{errors.city}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${prefix}-status`}>Status <span className="text-red-500">*</span></Label>
        <select
          id={`${prefix}-status`}
          value={form.status}
          onChange={(e) => setForm({ ...form, status: e.target.value })}
          className={`${selectClass} ${errors.is_active ? "border-red-500 focus:ring-red-500" : "border-input"}`}
        >
          <option value="1">Active</option>
          <option value="0">Inactive</option>
        </select>
        {errors.is_active && <p className="text-xs text-destructive">{errors.is_active}</p>}
      </div>

      <div className="space-y-2 md:col-span-2">
        <Label htmlFor={`${prefix}-address`}>Address</Label>
        <Textarea
          id={`${prefix}-address`}
          placeholder="No. 12, Main Street"
          value={form.address}
          onChange={(e) => setForm({ ...form, address: e.target.value })}
          className={errors.address ? "border-red-500 focus-visible:ring-red-500" : ""}
        />
        {errors.address && <p className="text-xs text-destructive">{errors.address}</p>}
      </div>

      <div className="space-y-2 md:col-span-2">
        <Label htmlFor={`${prefix}-remarks`}>Remarks</Label>
        <Textarea
          id={`${prefix}-remarks`}
          placeholder="e.g. Prefers evening delivery"
          value={form.remarks}
          onChange={(e) => setForm({ ...form, remarks: e.target.value })}
          className={errors.remarks ? "border-red-500 focus-visible:ring-red-500" : ""}
        />
        {errors.remarks && <p className="text-xs text-destructive">{errors.remarks}</p>}
      </div>
    </div>
  );

  if (!tenantId) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Customers</h1>
            <p className="text-sm text-muted-foreground">Manage your customers and their details.</p>
          </div>
        </div>
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-12 text-center text-muted-foreground">
          <Building2 className="h-8 w-8" />
          <p>Select a tenant from the header to view and manage its customers.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Customers</h1>
          <p className="text-sm text-muted-foreground">Manage your customers and their details.</p>
        </div>
        <PermissionGuard requires="create customer">
          <Button
            onClick={() => { setAddForm(emptyForm); setAddErrors({}); setIsAddOpen(true); }}
            className="shadow-[var(--shadow-elegant)]"
          >
            <Plus className="mr-1.5 h-4 w-4" /> Add Customer
          </Button>
        </PermissionGuard>
      </div>

      <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
        <form onSubmit={handleSearch} className="p-4 border-b border-border flex flex-wrap items-center gap-3 bg-muted/20">
          <div className="relative flex-1 min-w-[250px] max-w-sm">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Filter by code, name, phone, or email..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-2">
            <Button type="submit" className="shadow-[var(--shadow-elegant)]">
              <Search className="mr-1.5 h-4 w-4" /> Search
            </Button>
            {search && (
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
                <th className="px-6 py-3 font-medium">PHONE</th>
                <th className="px-6 py-3 font-medium">EMAIL</th>
                <th className="px-6 py-3 font-medium">CITY</th>
                <th className="px-6 py-3 font-medium">STATUS</th>
                <th className="px-6 py-3 font-medium">CREATED AT</th>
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
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-8 text-center text-muted-foreground">
                    No customers found.
                  </td>
                </tr>
              ) : (
                customers.map((customer, index) => (
                  <tr key={customer.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4 text-muted-foreground align-middle">
                      {(currentPage - 1) * perPage + index + 1}
                    </td>
                    <td className="px-6 py-4 font-mono text-xs text-muted-foreground align-middle">
                      {customer.code}
                    </td>
                    <td className="px-6 py-4 font-medium align-middle">
                      <div>{customer.name}</div>
                    </td>
                    <td className="px-6 py-4 align-middle text-muted-foreground whitespace-nowrap">
                      {[customer.phone, customer.phone_other].filter(Boolean).join(", ")}
                    </td>
                    <td className="px-6 py-4 align-middle">{customer.email || "-"}</td>
                    <td className="px-6 py-4 align-middle">{customer.city || "-"}</td>
                    <td className="px-6 py-4 align-middle">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${
                        customer.is_active ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400" :
                        "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400"
                      }`}>
                        {customer.is_active ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </td>
                    <td className="px-6 py-4 align-middle text-muted-foreground whitespace-nowrap">
                      {customer.created_at ? format(new Date(customer.created_at), "MMM dd, yyyy") : "-"}
                    </td>
                    <td className="px-6 py-4 text-right align-middle">
                      <div className="flex items-center justify-end gap-2">
                        <PermissionGuard requires="edit customer">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 border border-border hover:border-blue-200 dark:hover:border-blue-800 rounded-lg transition-colors"
                            onClick={() => {
                              setEditForm({
                                id: customer.id,
                                name: customer.name || "",
                                phone: customer.phone || "",
                                phone_other: customer.phone_other || "",
                                email: customer.email || "",
                                address: customer.address || "",
                                city: customer.city || "",
                                remarks: customer.remarks || "",
                                status: String(customer.is_active ?? 1),
                              });
                              setEditErrors({});
                              setIsEditOpen(true);
                            }}
                            title="Edit Customer"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        </PermissionGuard>
                        <PermissionGuard requires="delete customer">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 border border-border hover:border-red-200 dark:hover:border-red-800 rounded-lg transition-colors"
                            onClick={() => {
                              setCustomerToDelete(customer);
                              setIsDeleteOpen(true);
                            }}
                            title="Delete Customer"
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

      {/* Add Customer Dialog */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>Add New Customer</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddSubmit} className="space-y-4 pt-4">
            {renderFormFields("add", addForm, setAddForm, addErrors)}

            <DialogFooter className="pt-4 border-t border-border">
              <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)} disabled={submitLoading}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitLoading}>
                {submitLoading ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Saving...
                  </>
                ) : (
                  "Create Customer"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Customer Dialog */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>Edit Customer</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="space-y-4 pt-4">
            {renderFormFields("edit", editForm, setEditForm, editErrors)}

            <DialogFooter className="pt-4 border-t border-border">
              <Button type="button" variant="outline" onClick={() => setIsEditOpen(false)} disabled={submitLoading}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitLoading}>
                {submitLoading ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Customer</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete customer <strong>{customerToDelete?.name}</strong>? This action cannot be undone.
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
