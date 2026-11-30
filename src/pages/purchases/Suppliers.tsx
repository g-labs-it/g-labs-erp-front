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
import { normalizePhone } from "@/lib/phone";
import { formatMoney } from "@/pages/catalogue/catalogue";
import { SUPPLIER_TYPES, SUPPLIER_TYPE_MANUFACTURING, SUPPLIER_TYPE_RAW_MATERIAL, SUPPLIER_TYPE_STYLES } from "./purchases";

interface Supplier {
  id: number;
  code: string;
  name: string;
  contact_person: string | null;
  phone: string | null;
  phone_other: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  remarks: string | null;
  is_active: number;
  type: number;
  type_label: string;
  created_at: string;
  // What is still owed on its received purchases and its supplier bills
  balance_due: string | null;
  // What its production steps marked done are owed but not billed yet
  unbilled_amount?: string | number | null;
}

interface SupplierForm {
  id: number | null;
  name: string;
  type: string;
  contact_person: string;
  phone: string;
  phone_other: string;
  email: string;
  address: string;
  city: string;
  remarks: string;
  status: string;
}

const emptyForm: SupplierForm = {
  id: null,
  name: "",
  type: "",
  contact_person: "",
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

export default function Suppliers() {
  const { user: authUser } = useAuth();
  const tenantId = getEffectiveTenantId(authUser);

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");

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
  const [addForm, setAddForm] = useState<SupplierForm>(emptyForm);
  const [addErrors, setAddErrors] = useState<Record<string, string>>({});
  const [editForm, setEditForm] = useState<SupplierForm>(emptyForm);
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [supplierToDelete, setSupplierToDelete] = useState<Supplier | null>(null);

  useEffect(() => {
    if (!tenantId) {
      setSuppliers([]);
      setLoading(false);
      return;
    }
    fetchSuppliers({ search, page: currentPage, per_page: perPage });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, perPage, tenantId, typeFilter]);

  const fetchSuppliers = async (filters?: { search?: string; page?: number; per_page?: number }) => {
    try {
      setLoading(true);
      const params: Record<string, string | number> = {};
      if (filters?.search) params.search = filters.search;
      if (typeFilter) params.type = typeFilter;
      if (filters?.page) params.page = filters.page;
      if (filters?.per_page) params.per_page = filters.per_page;

      const res = await api.get("/suppliers", { params });
      const dataPayload = res.data?.data;

      if (dataPayload && Array.isArray(dataPayload.data) && typeof dataPayload.current_page !== "undefined") {
        setSuppliers(dataPayload.data);
        setTotalPages(dataPayload.last_page || 1);
        setTotalRecords(dataPayload.total || 0);
      } else {
        setSuppliers(dataPayload || []);
        setTotalPages(1);
        setTotalRecords((dataPayload || []).length);
      }
    } catch (err) {
      console.error("Failed to fetch suppliers", err);
      toast.error(errorMessage(err, "Failed to load suppliers"));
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
    fetchSuppliers({ search, page: 1, per_page: perPage });
  };

  const handleClearSearch = () => {
    setSearch("");
    setTypeFilter("");
    setCurrentPage(1);
    if (!typeFilter) fetchSuppliers({ search: "", page: 1, per_page: perPage });
  };

  const refetch = () => fetchSuppliers({ search, page: currentPage, per_page: perPage });

  const validateForm = (form: SupplierForm) => {
    const errors: Record<string, string> = {};
    const phone = normalizePhone(form.phone);
    const phoneOther = normalizePhone(form.phone_other);
    if (!form.name.trim()) errors.name = "Name is required";
    if (!form.type) errors.type = "Select a supplier type";
    if (phone && !/^0\d{9}$/.test(phone)) {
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

  const toPayload = (form: SupplierForm) => ({
    name: form.name.trim(),
    type: Number(form.type),
    contact_person: form.contact_person.trim() || null,
    phone: normalizePhone(form.phone) || null,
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
      await api.post("/suppliers", toPayload(addForm));
      toast.success("Supplier created successfully");
      setIsAddOpen(false);
      setAddForm(emptyForm);
      refetch();
    } catch (err) {
      console.error("Failed to create supplier", err);
      toast.error(errorMessage(err, "Failed to create supplier"));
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
      await api.put(`/suppliers/${editForm.id}`, toPayload(editForm));
      toast.success("Supplier updated successfully");
      setIsEditOpen(false);
      refetch();
    } catch (err) {
      console.error("Failed to update supplier", err);
      toast.error(errorMessage(err, "Failed to update supplier"));
      setEditErrors(fieldErrors(err));
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleDeleteSubmit = async () => {
    if (!supplierToDelete) return;

    try {
      setSubmitLoading(true);
      await api.delete(`/suppliers/${supplierToDelete.id}`);
      toast.success("Supplier deleted successfully");
      setIsDeleteOpen(false);
      setSupplierToDelete(null);
      refetch();
    } catch (err) {
      console.error("Failed to delete supplier", err);
      toast.error(errorMessage(err, "Failed to delete supplier"));
    } finally {
      setSubmitLoading(false);
    }
  };

  // Add and Edit share the same fields - only the ids, state and handlers differ
  const renderFormFields = (
    prefix: string,
    form: SupplierForm,
    setForm: (form: SupplierForm) => void,
    errors: Record<string, string>
  ) => (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="space-y-2">
        <Label htmlFor={`${prefix}-name`}>Name <span className="text-red-500">*</span></Label>
        <Input
          id={`${prefix}-name`}
          placeholder="Lanka Packaging (Pvt) Ltd"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className={errors.name ? "border-red-500 focus-visible:ring-red-500" : ""}
        />
        {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${prefix}-type`}>Supplier Type <span className="text-red-500">*</span></Label>
        <select
          id={`${prefix}-type`}
          value={form.type}
          onChange={(e) => setForm({ ...form, type: e.target.value })}
          className={`${selectClass} ${errors.type ? "border-red-500 focus:ring-red-500" : "border-input"}`}
        >
          <option value="" disabled>Select supplier type</option>
          {Object.entries(SUPPLIER_TYPES).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        {errors.type ? (
          <p className="text-xs text-destructive">{errors.type}</p>
        ) : Number(form.type) === SUPPLIER_TYPE_MANUFACTURING && (
          <p className="text-xs text-muted-foreground">Makes products for you (outsourced manufacturing).</p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${prefix}-contact-person`}>Contact Person</Label>
        <Input
          id={`${prefix}-contact-person`}
          placeholder="Nimal Perera"
          value={form.contact_person}
          onChange={(e) => setForm({ ...form, contact_person: e.target.value })}
          className={errors.contact_person ? "border-red-500 focus-visible:ring-red-500" : ""}
        />
        {errors.contact_person && <p className="text-xs text-destructive">{errors.contact_person}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${prefix}-phone`}>Phone Number</Label>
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
          placeholder="sales@supplier.lk"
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
          placeholder="e.g. Delivers on Mondays, 30-day credit"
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
            <h1 className="text-3xl font-semibold tracking-tight">Suppliers</h1>
            <p className="text-sm text-muted-foreground">Manage the suppliers you buy stock from and what you owe them.</p>
          </div>
        </div>
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-12 text-center text-muted-foreground">
          <Building2 className="h-8 w-8" />
          <p>Select a tenant from the header to view and manage its suppliers.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Suppliers</h1>
          <p className="text-sm text-muted-foreground">Manage the suppliers you buy stock from and what you owe them.</p>
        </div>
        <PermissionGuard requires="create supplier">
          <Button
            onClick={() => { setAddForm(emptyForm); setAddErrors({}); setIsAddOpen(true); }}
            className="shadow-[var(--shadow-elegant)]"
          >
            <Plus className="mr-1.5 h-4 w-4" /> Add Supplier
          </Button>
        </PermissionGuard>
      </div>

      <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
        <form onSubmit={handleSearch} className="p-4 border-b border-border flex flex-wrap items-center gap-3 bg-muted/20">
          <div className="relative flex-1 min-w-[250px] max-w-sm">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Filter by code, name, contact, phone or email..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            aria-label="Supplier type"
            value={typeFilter}
            onChange={(e) => { setTypeFilter(e.target.value); setCurrentPage(1); }}
            className={`${selectClass} border-input w-auto min-w-[200px]`}
          >
            <option value="">All Supplier Types</option>
            {Object.entries(SUPPLIER_TYPES).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <Button type="submit" className="shadow-[var(--shadow-elegant)]">
              <Search className="mr-1.5 h-4 w-4" /> Search
            </Button>
            {(search || typeFilter) && (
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
                <th className="px-6 py-3 font-medium">CITY</th>
                <th className="px-6 py-3 font-medium">BALANCE DUE</th>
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
              ) : suppliers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-8 text-center text-muted-foreground">
                    No suppliers found.
                  </td>
                </tr>
              ) : (
                suppliers.map((supplier, index) => (
                  <tr key={supplier.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4 text-muted-foreground align-middle">
                      {(currentPage - 1) * perPage + index + 1}
                    </td>
                    <td className="px-6 py-4 font-mono text-xs text-muted-foreground align-middle">
                      {supplier.code}
                    </td>
                    <td className="px-6 py-4 font-medium align-middle">
                      <div>{supplier.name}</div>
                      <span className={`mt-1 inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${SUPPLIER_TYPE_STYLES[supplier.type] || ""}`}>
                        {supplier.type_label}
                      </span>
                      {supplier.contact_person && (
                        <div className="text-xs font-normal text-muted-foreground">{supplier.contact_person}</div>
                      )}
                    </td>
                    <td className="px-6 py-4 align-middle text-muted-foreground whitespace-nowrap">
                      {[supplier.phone, supplier.phone_other].filter(Boolean).join(", ") || "-"}
                    </td>
                    <td className="px-6 py-4 align-middle">{supplier.city || "-"}</td>
                    <td className="px-6 py-4 align-middle whitespace-nowrap">
                      {Number(supplier.balance_due) > 0 ? (
                        <span className="font-medium text-red-600 dark:text-red-400">{formatMoney(supplier.balance_due ?? 0)}</span>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                      {Number(supplier.unbilled_amount) > 0 && (
                        <div className="text-xs text-amber-600 dark:text-amber-400" title="Production steps done but not billed yet">
                          + {formatMoney(supplier.unbilled_amount ?? 0)} not billed
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 align-middle">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${
                        supplier.is_active ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400" :
                        "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400"
                      }`}>
                        {supplier.is_active ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </td>
                    <td className="px-6 py-4 align-middle text-muted-foreground whitespace-nowrap">
                      {supplier.created_at ? format(new Date(supplier.created_at), "MMM dd, yyyy") : "-"}
                    </td>
                    <td className="px-6 py-4 text-right align-middle">
                      <div className="flex items-center justify-end gap-2">
                        <PermissionGuard requires="edit supplier">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 border border-border hover:border-blue-200 dark:hover:border-blue-800 rounded-lg transition-colors"
                            onClick={() => {
                              setEditForm({
                                id: supplier.id,
                                name: supplier.name || "",
                                type: String(supplier.type ?? SUPPLIER_TYPE_RAW_MATERIAL),
                                contact_person: supplier.contact_person || "",
                                phone: supplier.phone || "",
                                phone_other: supplier.phone_other || "",
                                email: supplier.email || "",
                                address: supplier.address || "",
                                city: supplier.city || "",
                                remarks: supplier.remarks || "",
                                status: String(supplier.is_active ?? 1),
                              });
                              setEditErrors({});
                              setIsEditOpen(true);
                            }}
                            title="Edit Supplier"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        </PermissionGuard>
                        <PermissionGuard requires="delete supplier">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 border border-border hover:border-red-200 dark:hover:border-red-800 rounded-lg transition-colors"
                            onClick={() => {
                              setSupplierToDelete(supplier);
                              setIsDeleteOpen(true);
                            }}
                            title="Delete Supplier"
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

      {/* Add Supplier Dialog */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>Add New Supplier</DialogTitle>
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
                  "Create Supplier"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Supplier Dialog */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>Edit Supplier</DialogTitle>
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
            <AlertDialogTitle>Delete Supplier</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete supplier <strong>{supplierToDelete?.name}</strong>? This action cannot be undone.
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
