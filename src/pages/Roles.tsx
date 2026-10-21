import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Search, Plus, Loader2, Pencil, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { usePermission } from "@/hooks/usePermission";

export default function Roles() {
  const [roles, setRoles] = useState<any[]>([]);
  const [permissions, setPermissions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [permissionSearch, setPermissionSearch] = useState("");

  // Permissions
  const canCreateRole = usePermission("create role");
  const canEditRole = usePermission("edit role");
  const canDeleteRole = usePermission("delete role");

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
  const [addForm, setAddForm] = useState({ name: "", permissions: [] as string[] });
  const [editForm, setEditForm] = useState({ id: null as number | null, name: "", permissions: [] as string[] });
  const [roleToDelete, setRoleToDelete] = useState<any | null>(null);

  // Validation states
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    fetchRoles();
    fetchPermissions();
  }, [currentPage, perPage]);

  const fetchRoles = async (filters?: { search?: string }) => {
    try {
      setLoading(true);
      const params = {
        search: filters && filters.search !== undefined ? filters.search : (search || undefined),
        page: currentPage,
        per_page: perPage,
      };
      const res = await api.get("/roles", { params });
      const dataPayload = res.data?.data;
      if (dataPayload && Array.isArray(dataPayload.data)) {
        setRoles(dataPayload.data);
        setTotalPages(dataPayload.last_page || 1);
        setTotalRecords(dataPayload.total || 0);
      } else {
        setRoles(dataPayload || []);
        setTotalPages(1);
        setTotalRecords((dataPayload || []).length);
      }
    } catch (err) {
      console.error("Failed to fetch roles", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPermissions = async () => {
    try {
      const res = await api.get("/permissions");
      setPermissions(res.data?.data || []);
    } catch (err) {
      console.error("Failed to fetch permissions", err);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchRoles();
  };

  const handleClearSearch = () => {
    setSearch("");
    setCurrentPage(1);
    fetchRoles({ search: "" });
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

  const validateAddForm = () => {
    const errors: Record<string, string> = {};
    if (!addForm.name.trim()) {
      errors.name = "Role name is required";
    }
    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const validateEditForm = () => {
    const errors: Record<string, string> = {};
    if (!editForm.name.trim()) {
      errors.name = "Role name is required";
    }
    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateAddForm()) return;

    try {
      setSubmitLoading(true);
      await api.post("/roles", addForm);
      toast.success("Role created successfully");
      setIsAddOpen(false);
      setAddForm({ name: "", permissions: [] });
      fetchRoles();
    } catch (err: any) {
      const msg = err.response?.data?.message || "Failed to create role";
      toast.error(msg);
      if (err.response?.data?.errors) {
        setValidationErrors(err.response.data.errors);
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
      await api.put(`/roles/${editForm.id}`, {
        name: editForm.name,
        permissions: editForm.permissions,
      });
      toast.success("Role updated successfully");
      setIsEditOpen(false);
      fetchRoles();
    } catch (err: any) {
      const msg = err.response?.data?.message || "Failed to update role";
      toast.error(msg);
      if (err.response?.data?.errors) {
        setValidationErrors(err.response.data.errors);
      }
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleDeleteSubmit = async () => {
    if (!roleToDelete) return;

    try {
      setSubmitLoading(true);
      await api.delete(`/roles/${roleToDelete.id}`);
      toast.success("Role deleted successfully");
      setIsDeleteOpen(false);
      setRoleToDelete(null);
      fetchRoles();
    } catch (err: any) {
      const msg = err.response?.data?.message || "Failed to delete role";
      toast.error(msg);
    } finally {
      setSubmitLoading(false);
    }
  };

  const toggleAddPermission = (permName: string) => {
    setAddForm((prev) => {
      const exists = prev.permissions.includes(permName);
      return {
        ...prev,
        permissions: exists
          ? prev.permissions.filter((p) => p !== permName)
          : [...prev.permissions, permName],
      };
    });
  };

  const toggleEditPermission = (permName: string) => {
    setEditForm((prev) => {
      const exists = prev.permissions.includes(permName);
      return {
        ...prev,
        permissions: exists
          ? prev.permissions.filter((p) => p !== permName)
          : [...prev.permissions, permName],
      };
    });
  };

  const getPermissionGroup = (permName: string) => {
    const words = permName.split(' ');
    if (words.length > 1) {
      return words.slice(1).join(' ');
    }
    return 'other';
  };

  const filteredPermissions = permissions.filter(p => p.name.toLowerCase().includes(permissionSearch.toLowerCase()));

  const groupedPermissions = filteredPermissions.reduce((acc: any, perm: any) => {
    const group = getPermissionGroup(perm.name);
    if (!acc[group]) {
      acc[group] = [];
    }
    acc[group].push(perm);
    return acc;
  }, {});

  const handleSelectAllFilteredAdd = (checked: boolean) => {
    const allFiltered = filteredPermissions.map(p => p.name);
    setAddForm((prev) => {
      let newPerms = [...prev.permissions];
      if (checked) {
        allFiltered.forEach(p => {
          if (!newPerms.includes(p)) newPerms.push(p);
        });
      } else {
        newPerms = newPerms.filter(p => !allFiltered.includes(p));
      }
      return { ...prev, permissions: newPerms };
    });
  };

  const handleSelectAllGroupAdd = (group: string, checked: boolean) => {
    const groupPerms = groupedPermissions[group].map((p: any) => p.name);
    setAddForm((prev) => {
      let newPerms = [...prev.permissions];
      if (checked) {
        groupPerms.forEach((p: string) => {
          if (!newPerms.includes(p)) newPerms.push(p);
        });
      } else {
        newPerms = newPerms.filter((p) => !groupPerms.includes(p));
      }
      return { ...prev, permissions: newPerms };
    });
  };

  const handleSelectAllFilteredEdit = (checked: boolean) => {
    const allFiltered = filteredPermissions.map(p => p.name);
    setEditForm((prev) => {
      let newPerms = [...prev.permissions];
      if (checked) {
        allFiltered.forEach(p => {
          if (!newPerms.includes(p)) newPerms.push(p);
        });
      } else {
        newPerms = newPerms.filter(p => !allFiltered.includes(p));
      }
      return { ...prev, permissions: newPerms };
    });
  };

  const handleSelectAllGroupEdit = (group: string, checked: boolean) => {
    const groupPerms = groupedPermissions[group].map((p: any) => p.name);
    setEditForm((prev) => {
      let newPerms = [...prev.permissions];
      if (checked) {
        groupPerms.forEach((p: string) => {
          if (!newPerms.includes(p)) newPerms.push(p);
        });
      } else {
        newPerms = newPerms.filter((p) => !groupPerms.includes(p));
      }
      return { ...prev, permissions: newPerms };
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Roles</h1>
          <p className="text-sm text-muted-foreground">Manage system roles and access levels.</p>
        </div>
        <Button
          onClick={() => {
            setAddForm({ name: "", permissions: [] });
            setValidationErrors({});
            setPermissionSearch("");
            setIsAddOpen(true);
          }}
          className="shadow-[var(--shadow-elegant)]"
          disabled={!canCreateRole}
        >
          <Plus className="mr-1.5 h-4 w-4" /> Add Role
        </Button>
      </div>

      <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
        <form onSubmit={handleSearch} className="p-4 border-b border-border flex flex-wrap items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search roles..."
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
                <th className="px-6 py-3 font-medium">NAME</th>
                <th className="px-6 py-3 font-medium">PERMISSIONS</th>
                <th className="px-6 py-3 font-medium text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-6 py-12 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
                  </td>
                </tr>
              ) : roles.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-muted-foreground">
                    No roles found.
                  </td>
                </tr>
              ) : (
                roles.map((role, index) => (
                  <tr key={role.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4 text-muted-foreground align-top">
                      {(currentPage - 1) * perPage + index + 1}
                    </td>
                    <td className="px-6 py-4 font-medium capitalize align-top">{role.name}</td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1.5 max-w-2xl">
                        {role.permissions && role.permissions.length > 0 ? (
                          role.permissions.map((perm: any) => (
                            <span
                              key={perm.id}
                              className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-secondary text-secondary-foreground"
                            >
                              {perm.name}
                            </span>
                          ))
                        ) : (
                          <span className="text-muted-foreground text-xs italic">No permissions assigned</span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right align-top">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 border border-border hover:border-blue-200 dark:hover:border-blue-800 rounded-lg transition-colors"
                          disabled={!canEditRole}
                          onClick={() => {
                            const rolePerms = role.permissions ? role.permissions.map((p: any) => p.name) : [];
                            setEditForm({
                              id: role.id,
                              name: role.name || "",
                              permissions: rolePerms,
                            });
                            setValidationErrors({});
                            setPermissionSearch("");
                            setIsEditOpen(true);
                          }}
                          title="Edit Role"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 border border-border hover:border-red-200 dark:hover:border-red-800 rounded-lg transition-colors"
                          disabled={!canDeleteRole}
                          onClick={() => {
                            setRoleToDelete(role);
                            setIsDeleteOpen(true);
                          }}
                          title="Delete Role"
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

      {/* Add Role Dialog */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Add Role</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddSubmit} className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label htmlFor="add-name">
                Role Name <span className="text-red-500">*</span>
              </Label>
              <Input
                id="add-name"
                placeholder="e.g. Editor"
                value={addForm.name}
                onChange={(e) => {
                  const titleCaseName = e.target.value.replace(/\b\w/g, char => char.toUpperCase());
                  setAddForm({ ...addForm, name: titleCaseName });
                }}
                className={validationErrors.name ? "border-red-500 focus-visible:ring-red-500" : ""}
              />
              {validationErrors.name && <p className="text-xs text-destructive">{validationErrors.name}</p>}
            </div>

            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <Label>Assign Permissions</Label>
                <div className="flex items-center gap-2">
                  <div className="relative max-w-[200px]">
                    <Search className="absolute left-2 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      placeholder="Search permissions..."
                      className="pl-7 h-9 text-sm"
                      value={permissionSearch}
                      onChange={(e) => setPermissionSearch(e.target.value)}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-9"
                    onClick={() => {
                      const allSelected = filteredPermissions.every(p => addForm.permissions.includes(p.name));
                      handleSelectAllFilteredAdd(!allSelected);
                    }}
                  >
                    {filteredPermissions.every(p => addForm.permissions.includes(p.name)) && filteredPermissions.length > 0 ? "Unselect All" : "Select All"}
                  </Button>
                </div>
              </div>
              <div className="border border-border rounded-md p-5 max-h-[400px] overflow-y-auto bg-muted/10 space-y-6">
                {Object.keys(groupedPermissions).map(group => {
                  const groupPerms = groupedPermissions[group];
                  const allGroupSelected = groupPerms.every((p: any) => addForm.permissions.includes(p.name));
                  return (
                    <div key={group} className="space-y-3">
                      <div className="flex items-center justify-between border-b border-border/50 pb-2">
                        <h4 className="text-sm font-semibold capitalize text-foreground">{group}</h4>
                        <div className="flex items-center space-x-2">
                          <Checkbox
                            id={`add-group-${group}`}
                            checked={allGroupSelected}
                            onCheckedChange={(checked) => handleSelectAllGroupAdd(group, !!checked)}
                          />
                          <label htmlFor={`add-group-${group}`} className="text-xs font-medium text-muted-foreground cursor-pointer select-none">
                            Select All
                          </label>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
                        {groupPerms.map((perm: any) => (
                          <div key={perm.id} className="flex items-center space-x-2">
                            <Checkbox
                              id={`add-perm-${perm.id}`}
                              checked={addForm.permissions.includes(perm.name)}
                              onCheckedChange={() => toggleAddPermission(perm.name)}
                            />
                            <label
                              htmlFor={`add-perm-${perm.id}`}
                              className="text-sm leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer select-none capitalize"
                            >
                              {perm.name}
                            </label>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
                {Object.keys(groupedPermissions).length === 0 && (
                  <div className="text-center text-sm text-muted-foreground py-8">
                    No permissions found.
                  </div>
                )}
              </div>
            </div>

            <DialogFooter className="pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddOpen(false)}
                disabled={submitLoading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitLoading}>
                {submitLoading ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Saving...
                  </>
                ) : (
                  "Create Role"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Role Dialog */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Edit Role</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label htmlFor="edit-name">
                Role Name <span className="text-red-500">*</span>
              </Label>
              <Input
                id="edit-name"
                placeholder="e.g. Editor"
                value={editForm.name}
                onChange={(e) => {
                  const titleCaseName = e.target.value.replace(/\b\w/g, char => char.toUpperCase());
                  setEditForm({ ...editForm, name: titleCaseName });
                }}
                className={validationErrors.name ? "border-red-500 focus-visible:ring-red-500" : ""}
              />
              {validationErrors.name && <p className="text-xs text-destructive">{validationErrors.name}</p>}
            </div>

            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <Label>Assign Permissions</Label>
                <div className="flex items-center gap-2">
                  <div className="relative max-w-[200px]">
                    <Search className="absolute left-2 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      placeholder="Search permissions..."
                      className="pl-7 h-9 text-sm"
                      value={permissionSearch}
                      onChange={(e) => setPermissionSearch(e.target.value)}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-9"
                    onClick={() => {
                      const allSelected = filteredPermissions.every(p => editForm.permissions.includes(p.name));
                      handleSelectAllFilteredEdit(!allSelected);
                    }}
                  >
                    {filteredPermissions.every(p => editForm.permissions.includes(p.name)) && filteredPermissions.length > 0 ? "Unselect All" : "Select All"}
                  </Button>
                </div>
              </div>
              <div className="border border-border rounded-md p-5 max-h-[400px] overflow-y-auto bg-muted/10 space-y-6">
                {Object.keys(groupedPermissions).map(group => {
                  const groupPerms = groupedPermissions[group];
                  const allGroupSelected = groupPerms.every((p: any) => editForm.permissions.includes(p.name));
                  return (
                    <div key={group} className="space-y-3">
                      <div className="flex items-center justify-between border-b border-border/50 pb-2">
                        <h4 className="text-sm font-semibold capitalize text-foreground">{group}</h4>
                        <div className="flex items-center space-x-2">
                          <Checkbox
                            id={`edit-group-${group}`}
                            checked={allGroupSelected}
                            onCheckedChange={(checked) => handleSelectAllGroupEdit(group, !!checked)}
                          />
                          <label htmlFor={`edit-group-${group}`} className="text-xs font-medium text-muted-foreground cursor-pointer select-none">
                            Select All
                          </label>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
                        {groupPerms.map((perm: any) => (
                          <div key={perm.id} className="flex items-center space-x-2">
                            <Checkbox
                              id={`edit-perm-${perm.id}`}
                              checked={editForm.permissions.includes(perm.name)}
                              onCheckedChange={() => toggleEditPermission(perm.name)}
                            />
                            <label
                              htmlFor={`edit-perm-${perm.id}`}
                              className="text-sm leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer select-none capitalize"
                            >
                              {perm.name}
                            </label>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
                {Object.keys(groupedPermissions).length === 0 && (
                  <div className="text-center text-sm text-muted-foreground py-8">
                    No permissions found.
                  </div>
                )}
              </div>
            </div>

            <DialogFooter className="pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditOpen(false)}
                disabled={submitLoading}
              >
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

      {/* Delete Confirmation Alert */}
      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the role "{roleToDelete?.name}". Any users assigned to this role might lose their permissions.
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
                "Delete Role"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
