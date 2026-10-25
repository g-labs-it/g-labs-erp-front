import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Switch } from "@/components/ui/switch";
import { Search, Plus, Loader2, Pencil, Trash2, X, Key, Building2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { usePermission } from "@/hooks/usePermission";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";

const getImageUrl = (path: string) => {
  if (!path) return "";
  if (path.startsWith("http")) return path;
  const baseUrl = import.meta.env.VITE_API_URL ?? "http://localhost:8032/api/v1";
  const origin = baseUrl.replace(/\/api(\/v1)?$/, "");
  return `${origin}/storage/${path}`;
};

const statusStyles: Record<string, string> = {
  APPROVED: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  PENDING: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400",
  DELETED: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
};

// Must mirror UserConstant::PLATFORM_ROLES / TENANT_ROLES on the backend
const PLATFORM_ROLES = ["Super-Admin", "Admin"];
const TENANT_ROLES = ["Owner", "Manager", "Staff"];

export default function Users() {
  const { user: authUser } = useAuth();
  const tenantId = getEffectiveTenantId(authUser);

  const [users, setUsers] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);

  // Roles the backend accepts for a user of a tenant (or a platform user) - only a
  // Super-Admin may grant Super-Admin
  const assignableRoles = (forTenant: boolean) =>
    roles.filter((role) =>
      (forTenant ? TENANT_ROLES : PLATFORM_ROLES).includes(role.name) &&
      (role.name !== "Super-Admin" || authUser?.role?.includes("Super-Admin"))
    );
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);

  // Permissions
  const canCreateUser = usePermission("create user");
  const canEditUser = usePermission("edit user");
  const canDeleteUser = usePermission("delete user");

  // Filter states
  const [filterName, setFilterName] = useState("");
  const [filterRole, setFilterRole] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  // When on, lists platform staff (tenant_id IS NULL) instead of the selected tenant's users.
  const [showPlatformUsers, setShowPlatformUsers] = useState(false);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  // Dialog open states
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);

  // Form states
  const [addForm, setAddForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    password_confirmation: "",
    role: "",
    status: "APPROVED",
    profile_picture: null as File | null,
  });
  const [addErrors, setAddErrors] = useState<Record<string, string>>({});

  const [editForm, setEditForm] = useState({
    id: null as number | null,
    name: "",
    email: "",
    phone: "",
    role: "",
    tenant_id: null as number | null,
    status: "APPROVED",
    profile_picture: null as File | null,
  });

  const [passwordForm, setPasswordForm] = useState({
    id: null as number | null,
    password: "",
    password_confirmation: "",
  });
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});

  const [userToDelete, setUserToDelete] = useState<any>(null);

  const [addPreview, setAddPreview] = useState<string | null>(null);
  const [editPreview, setEditPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!tenantId && !showPlatformUsers) {
      setUsers([]);
      setLoading(false);
      return;
    }
    fetchUsers({ page: currentPage, per_page: perPage });
    fetchRoles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, perPage, tenantId, showPlatformUsers]);

  const fetchUsers = async (filters?: { search?: string; role?: string; status?: string; page?: number; per_page?: number }) => {
    try {
      setLoading(true);
      const params: any = {};
      if (filters?.search !== undefined) params.search = filters.search;
      if (filters?.role !== undefined) params.role = filters.role;
      if (filters?.status !== undefined) params.status = filters.status;
      if (filters?.page) params.page = filters.page;
      if (filters?.per_page) params.per_page = filters.per_page;
      if (showPlatformUsers) {
        params.platform_only = 1;
      } else if (tenantId) {
        params.tenant_id = tenantId;
      }

      const res = await api.get("/users", { params });
      const dataPayload = res.data?.data;

      if (dataPayload && Array.isArray(dataPayload.data) && typeof dataPayload.current_page !== 'undefined') {
        setUsers(dataPayload.data);
        setTotalPages(dataPayload.last_page || 1);
        setTotalRecords(dataPayload.total || 0);
      } else {
        setUsers(dataPayload || []);
        setTotalPages(1);
        setTotalRecords((dataPayload || []).length);
      }
    } catch (err) {
      console.error("Failed to fetch users", err);
      toast.error("Failed to load users");
    } finally {
      setLoading(false);
    }
  };

  const fetchRoles = async () => {
    try {
      const res = await api.get("/roles");
      setRoles(res.data?.data || []);
    } catch (err) {
      console.error("Failed to fetch roles", err);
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
    fetchUsers({ search: filterName, role: filterRole, status: filterStatus, page: 1, per_page: perPage });
  };

  const handleClear = () => {
    setFilterName("");
    setFilterRole("");
    setFilterStatus("");
    setCurrentPage(1);
    fetchUsers({ search: "", role: "", status: "", page: 1, per_page: perPage });
  };

  const validateAddForm = () => {
    const errors: Record<string, string> = {};
    if (!addForm.name.trim()) errors.name = "Name is required";
    if (!addForm.email.trim()) {
      errors.email = "Email is required";
    } else if (!/\S+@\S+\.\S+/.test(addForm.email)) {
      errors.email = "Invalid email format";
    }
    if (!addForm.phone.trim()) {
      errors.phone = "Phone is required";
    } else if (!/^\d{10}$/.test(addForm.phone)) {
      errors.phone = "Phone must be exactly 10 digits";
    }
    if (!addForm.password) {
      errors.password = "Password is required";
    } else if (addForm.password.length < 8) {
      errors.password = "Password must be at least 8 characters";
    }
    if (!addForm.password_confirmation) {
      errors.password_confirmation = "Password confirmation is required";
    } else if (addForm.password !== addForm.password_confirmation) {
      errors.password_confirmation = "Passwords do not match";
    }
    if (!addForm.role) errors.role = "Role is required";
    setAddErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const validateEditForm = () => {
    const errors: Record<string, string> = {};
    if (!editForm.name.trim()) errors.name = "Name is required";
    if (!editForm.email.trim()) {
      errors.email = "Email is required";
    } else if (!/\S+@\S+\.\S+/.test(editForm.email)) {
      errors.email = "Invalid email format";
    }
    if (!editForm.phone.trim()) {
      errors.phone = "Phone is required";
    } else if (!/^\d{10}$/.test(editForm.phone)) {
      errors.phone = "Phone must be exactly 10 digits";
    }

    if (!editForm.role) errors.role = "Role is required";
    setEditErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateAddForm()) return;

    try {
      setSubmitLoading(true);
      const formData = new FormData();
      if (tenantId) {
        formData.append("tenant_id", String(tenantId));
      }
      formData.append("name", addForm.name);
      formData.append("email", addForm.email);
      formData.append("phone", addForm.phone);
      formData.append("password", addForm.password);
      formData.append("password_confirmation", addForm.password_confirmation);
      formData.append("role", addForm.role);
      formData.append("status", addForm.status);
      if (addForm.profile_picture) {
        formData.append("profile_picture", addForm.profile_picture);
      }

      await api.post("/users", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });
      toast.success("User created successfully");
      setIsAddOpen(false);
      setAddForm({
        name: "",
        email: "",
        phone: "",
        password: "",
        password_confirmation: "",
        role: "",
        status: "APPROVED",
        profile_picture: null,
      });
      setAddPreview(null);
      fetchUsers({ search: filterName, role: filterRole, status: filterStatus, page: currentPage, per_page: perPage });
      setEditPreview(null);
    } catch (err: any) {
      console.error("Failed to create user", err);
      const msg = err.response?.data?.message || "Failed to create user";
      toast.error(msg);
      if (err.response?.data?.errors) {
        // Map backend errors if any
        const backendErrors: Record<string, string> = {};
        Object.keys(err.response.data.errors).forEach((key) => {
          backendErrors[key] = err.response.data.errors[key][0];
        });
        setAddErrors(backendErrors);
      }
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateEditForm() || !editForm.id) return;

    try {
      setSubmitLoading(true);
      const formData = new FormData();
      formData.append("_method", "PUT");
      formData.append("name", editForm.name);
      formData.append("email", editForm.email);
      formData.append("phone", editForm.phone);
      formData.append("role", editForm.role);
      formData.append("status", editForm.status);
      if (editForm.profile_picture) {
        formData.append("profile_picture", editForm.profile_picture);
      }

      await api.post(`/users/${editForm.id}`, formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });
      toast.success("User updated successfully");
      setIsEditOpen(false);
      fetchUsers({ search: filterName, role: filterRole, status: filterStatus, page: currentPage, per_page: perPage });
    } catch (err: any) {
      console.error("Failed to update user", err);
      const msg = err.response?.data?.message || "Failed to update user";
      toast.error(msg);
      if (err.response?.data?.errors) {
        const backendErrors: Record<string, string> = {};
        Object.keys(err.response.data.errors).forEach((key) => {
          backendErrors[key] = err.response.data.errors[key][0];
        });
        setEditErrors(backendErrors);
      }
    } finally {
      setSubmitLoading(false);
    }
  };

  const validatePasswordForm = () => {
    const errors: Record<string, string> = {};
    if (!passwordForm.password) {
      errors.password = "Password is required";
    } else if (passwordForm.password.length < 8) {
      errors.password = "Password must be at least 8 characters";
    }
    if (!passwordForm.password_confirmation) {
      errors.password_confirmation = "Password confirmation is required";
    } else if (passwordForm.password !== passwordForm.password_confirmation) {
      errors.password_confirmation = "Passwords do not match";
    }
    setPasswordErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validatePasswordForm() || !passwordForm.id) return;

    try {
      setSubmitLoading(true);
      await api.put(`/users/${passwordForm.id}/reset-password`, {
        password: passwordForm.password,
        password_confirmation: passwordForm.password_confirmation,
      });
      toast.success("Password changed successfully");
      setIsPasswordOpen(false);
    } catch (err: any) {
      console.error("Failed to change password", err);
      const msg = err.response?.data?.message || "Failed to change password";
      toast.error(msg);
      if (err.response?.data?.errors) {
        const backendErrors: Record<string, string> = {};
        Object.keys(err.response.data.errors).forEach((key) => {
          backendErrors[key] = err.response.data.errors[key][0];
        });
        setPasswordErrors(backendErrors);
      }
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleDeleteSubmit = async () => {
    if (!userToDelete) return;

    try {
      setSubmitLoading(true);
      await api.delete(`/users/${userToDelete.id}`);
      toast.success("User deleted successfully");
      setIsDeleteOpen(false);
      setUserToDelete(null);
      fetchUsers({ search: filterName, role: filterRole, status: filterStatus, page: currentPage, per_page: perPage });
    } catch (err: any) {
      console.error("Failed to delete user", err);
      const msg = err.response?.data?.message || "Failed to delete user";
      toast.error(msg);
    } finally {
      setSubmitLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Users</h1>
          <p className="text-sm text-muted-foreground">Manage user accounts and their roles.</p>
        </div>
        <Button
          onClick={() => { setAddErrors({}); setAddPreview(null); setIsAddOpen(true); }}
          className="shadow-[var(--shadow-elegant)]"
          disabled={!canCreateUser}
        >
          <Plus className="mr-1.5 h-4 w-4" /> Add User
        </Button>
      </div>

      <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
        <div className="p-4 border-b border-border bg-muted/20">
          <form onSubmit={handleSearch} className="flex flex-wrap items-end gap-4">
            <div className="space-y-1.5 flex-1 min-w-[200px]">
              <Label htmlFor="filter-name" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Name, Email or Phone
              </Label>
              <Input
                id="filter-name"
                placeholder="Filter by name, email, or phone..."
                value={filterName}
                onChange={(e) => setFilterName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 min-w-[180px]">
              <Label htmlFor="filter-role" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Role
              </Label>
              <select
                id="filter-role"
                value={filterRole}
                onChange={(e) => setFilterRole(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <option value="">All Roles</option>
                {roles
                  .filter((role) => role.name !== "super-admin")
                  .map((role) => (
                    <option key={role.id} value={role.name}>
                      {role.name.charAt(0).toUpperCase() + role.name.slice(1)}
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-1.5 min-w-[150px]">
              <Label htmlFor="filter-status" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Status
              </Label>
              <select
                id="filter-status"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <option value="">All Statuses</option>
                <option value="APPROVED">Approved</option>
                <option value="PENDING">Pending</option>
                <option value="DELETED">Deleted</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <Button type="submit" className="shadow-[var(--shadow-elegant)]">
                <Search className="mr-1.5 h-4 w-4" /> Search
              </Button>
              {(filterName || filterRole || filterStatus) && (
                <Button type="button" variant="destructive" onClick={handleClear}>
                  <X className="mr-1.5 h-4 w-4" /> Clear
                </Button>
              )}
            </div>
          </form>

          <div className="flex items-center gap-2 pt-3 mt-3 border-t border-border">
            <Switch
              id="show-platform-users"
              checked={showPlatformUsers}
              onCheckedChange={(checked) => { setShowPlatformUsers(checked); setCurrentPage(1); }}
            />
            <Label htmlFor="show-platform-users" className="text-sm font-normal cursor-pointer">
              Show platform users (not tied to any tenant)
            </Label>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-6 py-3 font-medium">#</th>
                <th className="px-6 py-3 font-medium">NAME</th>
                <th className="px-6 py-3 font-medium">EMAIL</th>
                <th className="px-6 py-3 font-medium">PHONE</th>
                <th className="px-6 py-3 font-medium">ROLE</th>
                <th className="px-6 py-3 font-medium">STATUS</th>
                <th className="px-6 py-3 font-medium">CREATED AT</th>
                <th className="px-6 py-3 font-medium text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
                  </td>
                </tr>
              ) : !tenantId && !showPlatformUsers ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-muted-foreground">
                    <div className="flex flex-col items-center gap-2">
                      <Building2 className="h-6 w-6" />
                      <p>Select a tenant from the header to view its users, or turn on "Show platform users" above.</p>
                    </div>
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-muted-foreground">
                    No users found.
                  </td>
                </tr>
              ) : (
                users.map((user, index) => (
                  <tr key={user.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4 text-muted-foreground">
                      {(currentPage - 1) * perPage + index + 1}
                    </td>
                    <td className="px-6 py-4 font-medium flex items-center gap-3">
                      {user.profile_picture ? (
                        <img
                          src={getImageUrl(user.profile_picture)}
                          alt={user.name}
                          className="h-8 w-8 rounded-full object-cover border border-border"
                        />
                      ) : (
                        <div className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs uppercase">
                          {user.name ? user.name.charAt(0) : "U"}
                        </div>
                      )}
                      <span>{user.name}</span>
                    </td>
                    <td className="px-6 py-4">{user.email}</td>
                    <td className="px-6 py-4 text-muted-foreground">{user.phone || "-"}</td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-secondary text-secondary-foreground capitalize">
                        {user.role || "User"}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${statusStyles[user.status] || statusStyles.PENDING
                        }`}>
                        {(user.status || "PENDING").toUpperCase()}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">
                      {user.created_at ? new Date(user.created_at).toISOString().split('T')[0] : "-"}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 border border-border hover:border-blue-200 dark:hover:border-blue-800 rounded-lg transition-colors"
                              disabled={!canEditUser}
                              onClick={() => {
                                setEditForm({
                                  id: user.id,
                                  name: user.name || "",
                                  email: user.email || "",
                                  phone: user.phone || "",
                                  role: user.role || "",
                                  tenant_id: user.tenant_id ?? null,
                                  status: user.status || "PENDING",
                                  profile_picture: null,
                                });
                                setEditPreview(null);
                                setEditErrors({});
                                setIsEditOpen(true);
                              }}
                              title="Edit User"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-amber-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-900/30 border border-border hover:border-amber-200 dark:hover:border-amber-800 rounded-lg transition-colors"
                              disabled={!canEditUser}
                              onClick={() => {
                                setPasswordForm({
                                  id: user.id,
                                  password: "",
                                  password_confirmation: "",
                                });
                                setPasswordErrors({});
                                setIsPasswordOpen(true);
                              }}
                              title="Change Password"
                            >
                              <Key className="h-4 w-4" />
                            </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 border border-border hover:border-red-200 dark:hover:border-red-800 rounded-lg transition-colors"
                            disabled={!canDeleteUser}
                            onClick={() => {
                              setUserToDelete(user);
                              setIsDeleteOpen(true);
                            }}
                            title="Delete User"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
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
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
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
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages || loading}
              >
                &gt;
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Add User Dialog */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>Add New User</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddSubmit} className="space-y-4 pt-4">
            {!tenantId && (
              <div className="flex items-start gap-2 rounded-md border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 px-3 py-2 text-sm text-amber-800 dark:text-amber-400">
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                <span>
                  No tenant is selected. This user will be created as a platform user, not tied to any tenant.
                  Select a tenant from the header first if you want to assign them to one.
                </span>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="add-name">Name <span className="text-red-500">*</span></Label>
                <Input
                  id="add-name"
                  placeholder="John Doe"
                  value={addForm.name}
                  onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
                  className={addErrors.name ? "border-red-500 focus-visible:ring-red-500" : ""}
                />
                {addErrors.name && <p className="text-xs text-destructive">{addErrors.name}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="add-phone">Phone Number <span className="text-red-500">*</span></Label>
                <Input
                  id="add-phone"
                  placeholder="1234567890"
                  value={addForm.phone}
                  onChange={(e) => setAddForm({ ...addForm, phone: e.target.value })}
                  className={addErrors.phone ? "border-red-500 focus-visible:ring-red-500" : ""}
                />
                {addErrors.phone && <p className="text-xs text-destructive">{addErrors.phone}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="add-email">Email Address <span className="text-red-500">*</span></Label>
                <Input
                  id="add-email"
                  type="email"
                  placeholder="john@example.com"
                  value={addForm.email}
                  onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                  className={addErrors.email ? "border-red-500 focus-visible:ring-red-500" : ""}
                />
                {addErrors.email && <p className="text-xs text-destructive">{addErrors.email}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="add-role">Role <span className="text-red-500">*</span></Label>
                <select
                  id="add-role"
                  value={addForm.role}
                  onChange={(e) => setAddForm({ ...addForm, role: e.target.value })}
                  className={`flex h-10 w-full rounded-md border bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${addErrors.role ? "border-red-500 focus:ring-red-500" : "border-input"
                    }`}
                >
                  <option value="">Select a role</option>
                  {assignableRoles(!!tenantId)
                    .map((role) => (
                      <option key={role.id} value={role.name}>
                        {role.name.charAt(0).toUpperCase() + role.name.slice(1)}
                      </option>
                    ))}
                </select>
                {addErrors.role && <p className="text-xs text-destructive">{addErrors.role}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="add-password">Password <span className="text-red-500">*</span></Label>
                <Input
                  id="add-password"
                  type="password"
                  placeholder="Min. 8 characters"
                  value={addForm.password}
                  onChange={(e) => setAddForm({ ...addForm, password: e.target.value })}
                  className={addErrors.password ? "border-red-500 focus-visible:ring-red-500" : ""}
                />
                {addErrors.password && <p className="text-xs text-destructive">{addErrors.password}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="add-password-confirmation">Confirm Password <span className="text-red-500">*</span></Label>
                <Input
                  id="add-password-confirmation"
                  type="password"
                  placeholder="Re-enter password"
                  value={addForm.password_confirmation}
                  onChange={(e) => setAddForm({ ...addForm, password_confirmation: e.target.value })}
                  className={addErrors.password_confirmation ? "border-red-500 focus-visible:ring-red-500" : ""}
                />
                {addErrors.password_confirmation && (
                  <p className="text-xs text-destructive">{addErrors.password_confirmation}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="add-status">Status <span className="text-red-500">*</span></Label>
                <select
                  id="add-status"
                  value={addForm.status}
                  onChange={(e) => setAddForm({ ...addForm, status: e.target.value })}
                  className={`flex h-10 w-full rounded-md border bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${addErrors.status ? "border-red-500 focus:ring-red-500" : "border-input"
                    }`}
                >
                  <option value="APPROVED">Approved</option>
                  <option value="PENDING">Pending</option>
                  <option value="DELETED">Deleted</option>
                </select>
                {addErrors.status && <p className="text-xs text-destructive">{addErrors.status}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="add-profile-picture">Profile Picture</Label>
                <div className="flex flex-col gap-2">
                  {addPreview && (
                    <div className="flex items-center gap-2">
                      <img
                        src={addPreview}
                        alt="Selected Preview"
                        className="h-12 w-12 rounded-full object-cover border border-border"
                      />
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          setAddForm({ ...addForm, profile_picture: null });
                          setAddPreview(null);
                          const fileInput = document.getElementById("add-profile-picture") as HTMLInputElement;
                          if (fileInput) fileInput.value = "";
                        }}
                        className="h-7 px-2 text-xs"
                      >
                        Remove
                      </Button>
                    </div>
                  )}
                  <Input
                    id="add-profile-picture"
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      setAddForm({ ...addForm, profile_picture: file });
                      if (file) {
                        setAddPreview(URL.createObjectURL(file));
                      } else {
                        setAddPreview(null);
                      }
                    }}
                    className="cursor-pointer file:text-primary file:font-semibold"
                  />
                </div>
                {addErrors.profile_picture && <p className="text-xs text-destructive">{addErrors.profile_picture}</p>}
              </div>
            </div>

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
                  "Create User"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>Edit User</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="space-y-4 pt-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Name <span className="text-red-500">*</span></Label>
                <Input
                  id="edit-name"
                  placeholder="John Doe"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className={editErrors.name ? "border-red-500 focus-visible:ring-red-500" : ""}
                />
                {editErrors.name && <p className="text-xs text-destructive">{editErrors.name}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-phone">Phone Number <span className="text-red-500">*</span></Label>
                <Input
                  id="edit-phone"
                  placeholder="1234567890"
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  className={editErrors.phone ? "border-red-500 focus-visible:ring-red-500" : ""}
                />
                {editErrors.phone && <p className="text-xs text-destructive">{editErrors.phone}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-email">Email Address <span className="text-red-500">*</span></Label>
                <Input
                  id="edit-email"
                  type="email"
                  placeholder="john@example.com"
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className={editErrors.email ? "border-red-500 focus-visible:ring-red-500" : ""}
                />
                {editErrors.email && <p className="text-xs text-destructive">{editErrors.email}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-role">Role <span className="text-red-500">*</span></Label>
                <select
                  id="edit-role"
                  value={editForm.role}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                  className={`flex h-10 w-full rounded-md border bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${editErrors.role ? "border-red-500 focus:ring-red-500" : "border-input"
                    }`}
                >
                  <option value="">Select a role</option>
                  {assignableRoles(!!editForm.tenant_id)
                    .map((role) => (
                      <option key={role.id} value={role.name}>
                        {role.name.charAt(0).toUpperCase() + role.name.slice(1)}
                      </option>
                    ))}
                </select>
                {editErrors.role && <p className="text-xs text-destructive">{editErrors.role}</p>}
              </div>



              <div className="space-y-2">
                <Label htmlFor="edit-status">Status <span className="text-red-500">*</span></Label>
                <select
                  id="edit-status"
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  className={`flex h-10 w-full rounded-md border bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${editErrors.status ? "border-red-500 focus:ring-red-500" : "border-input"
                    }`}
                >
                  <option value="APPROVED">Approved</option>
                  <option value="PENDING">Pending</option>
                  <option value="DELETED">Deleted</option>
                </select>
                {editErrors.status && <p className="text-xs text-destructive">{editErrors.status}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-profile-picture">Profile Picture</Label>
                <div className="flex flex-col gap-2">
                  {editPreview ? (
                    <div className="flex items-center gap-2">
                      <img
                        src={editPreview}
                        alt="New Selected Preview"
                        className="h-12 w-12 rounded-full object-cover border border-border"
                      />
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          setEditForm({ ...editForm, profile_picture: null });
                          setEditPreview(null);
                          const fileInput = document.getElementById("edit-profile-picture") as HTMLInputElement;
                          if (fileInput) fileInput.value = "";
                        }}
                        className="h-7 px-2 text-xs"
                      >
                        Remove
                      </Button>
                    </div>
                  ) : (
                    users.find((u) => u.id === editForm.id)?.profile_picture && (
                      <div className="flex items-center gap-2">
                        <img
                          src={getImageUrl(users.find((u) => u.id === editForm.id).profile_picture)}
                          alt="Current Profile"
                          className="h-12 w-12 rounded-full object-cover border border-border"
                        />
                        <span className="text-xs text-muted-foreground">Current avatar</span>
                      </div>
                    )
                  )}
                  <Input
                    id="edit-profile-picture"
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      setEditForm({ ...editForm, profile_picture: file });
                      if (file) {
                        setEditPreview(URL.createObjectURL(file));
                      } else {
                        setEditPreview(null);
                      }
                    }}
                    className="cursor-pointer file:text-primary file:font-semibold"
                  />
                </div>
                {editErrors.profile_picture && <p className="text-xs text-destructive">{editErrors.profile_picture}</p>}
              </div>
            </div>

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


      {/* Password Reset Dialog */}
      <Dialog open={isPasswordOpen} onOpenChange={setIsPasswordOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Change Password</DialogTitle>
          </DialogHeader>
          <form onSubmit={handlePasswordSubmit} className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label htmlFor="reset-password">New Password <span className="text-red-500">*</span></Label>
              <Input
                id="reset-password"
                type="password"
                placeholder="Min. 8 characters"
                value={passwordForm.password}
                onChange={(e) => setPasswordForm({ ...passwordForm, password: e.target.value })}
                className={passwordErrors.password ? "border-red-500 focus-visible:ring-red-500" : ""}
              />
              {passwordErrors.password && <p className="text-xs text-destructive">{passwordErrors.password}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="reset-password-confirmation">Confirm New Password <span className="text-red-500">*</span></Label>
              <Input
                id="reset-password-confirmation"
                type="password"
                placeholder="Re-enter password"
                value={passwordForm.password_confirmation}
                onChange={(e) => setPasswordForm({ ...passwordForm, password_confirmation: e.target.value })}
                className={passwordErrors.password_confirmation ? "border-red-500 focus-visible:ring-red-500" : ""}
              />
              {passwordErrors.password_confirmation && (
                <p className="text-xs text-destructive">{passwordErrors.password_confirmation}</p>
              )}
            </div>
            <DialogFooter className="pt-4 border-t border-border">
              <Button type="button" variant="outline" onClick={() => setIsPasswordOpen(false)} disabled={submitLoading}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitLoading}>
                {submitLoading ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Saving...
                  </>
                ) : (
                  "Change Password"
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
            <AlertDialogTitle>Delete User</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete user <strong>{userToDelete?.name}</strong>? This action cannot be undone.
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
