import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Check, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { usePermission } from "@/hooks/usePermission";
import { RawMaterialCategory, useRawMaterialCategories } from "./rawMaterials";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Called after any change so open forms can reload their list
  onChanged?: () => void;
}

// Add, rename, deactivate and delete the tenant's raw material categories (fabric, thread, packaging...)
export default function RawMaterialCategoriesDialog({ open, onOpenChange, onChanged }: Props) {
  const canCreate = usePermission("create raw material category");
  const canEdit = usePermission("edit raw material category");
  const canDelete = usePermission("delete raw material category");
  const { categories, loading, reload } = useRawMaterialCategories(open);

  const [newName, setNewName] = useState("");
  const [names, setNames] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | "new" | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  useEffect(() => {
    setNames(Object.fromEntries(categories.map((category) => [category.id, category.name])));
  }, [categories]);

  useEffect(() => {
    if (!open) {
      setNewName("");
      setConfirmDeleteId(null);
    }
  }, [open]);

  const changed = async () => {
    await reload();
    onChanged?.();
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      setBusyId("new");
      await api.post("/raw-material-categories", { name: newName.trim() });
      toast.success(`${newName.trim()} added`);
      setNewName("");
      changed();
    } catch (err) {
      toast.error(fieldErrors(err).name || errorMessage(err, "Failed to add the raw material category"));
    } finally {
      setBusyId(null);
    }
  };

  const save = async (category: RawMaterialCategory, patch: Partial<Pick<RawMaterialCategory, "name" | "is_active">>) => {
    try {
      setBusyId(category.id);
      await api.put(`/raw-material-categories/${category.id}`, { name: category.name, is_active: category.is_active, ...patch });
      toast.success("Raw material category updated");
      changed();
    } catch (err) {
      toast.error(fieldErrors(err).name || errorMessage(err, "Failed to update the raw material category"));
      setNames((n) => ({ ...n, [category.id]: category.name }));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (category: RawMaterialCategory) => {
    try {
      setBusyId(category.id);
      await api.delete(`/raw-material-categories/${category.id}`);
      toast.success(`${category.name} deleted`);
      setConfirmDeleteId(null);
      changed();
    } catch (err) {
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to delete the raw material category"));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Raw Material Categories</DialogTitle>
          <DialogDescription>
            Group your raw materials, e.g. Fabric, Thread, Zippers, Buttons, Packaging.
          </DialogDescription>
        </DialogHeader>

        {canCreate && (
          <form onSubmit={add} className="flex gap-2">
            <Input
              placeholder="New category, e.g. Fabric"
              maxLength={100}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <Button type="submit" disabled={!newName.trim() || busyId === "new"}>
              {busyId === "new" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Plus className="mr-1.5 h-4 w-4" />}
              Add
            </Button>
          </form>
        )}

        <div className="overflow-hidden rounded-lg border border-border">
          {loading && categories.length === 0 ? (
            <div className="py-8 text-center">
              <Loader2 className="h-5 w-5 animate-spin text-primary mx-auto" />
            </div>
          ) : categories.length === 0 ? (
            <div className="px-4 py-6 text-center text-sm text-muted-foreground">No raw material categories yet.</div>
          ) : (
            <ul className="divide-y divide-border">
              {categories.map((category) => {
                const name = names[category.id] ?? category.name;
                const renamed = name.trim() !== "" && name.trim() !== category.name;
                const busy = busyId === category.id;
                return (
                  <li key={category.id} className={`flex items-center gap-2 px-3 py-2 ${category.is_active ? "" : "opacity-60"}`}>
                    {canEdit ? (
                      <Input
                        className="h-8 flex-1"
                        maxLength={100}
                        value={name}
                        onChange={(e) => setNames((n) => ({ ...n, [category.id]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && renamed) {
                            e.preventDefault();
                            save(category, { name: name.trim() });
                          }
                        }}
                      />
                    ) : (
                      <span className="flex-1 text-sm">{category.name}</span>
                    )}
                    <span className="text-xs text-muted-foreground whitespace-nowrap" title="Raw materials in this category">
                      {category.raw_materials_count ?? 0}
                    </span>
                    {canEdit && renamed && (
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-green-600" title="Save name" disabled={busy}
                        onClick={() => save(category, { name: name.trim() })}>
                        <Check className="h-4 w-4" />
                      </Button>
                    )}
                    {canEdit ? (
                      <Button size="sm" variant="outline" className="h-8" disabled={busy}
                        onClick={() => save(category, { is_active: category.is_active ? 0 : 1 })}>
                        {category.is_active ? "Active" : "Inactive"}
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">{category.is_active ? "Active" : "Inactive"}</span>
                    )}
                    {canDelete && (confirmDeleteId === category.id ? (
                      <span className="inline-flex items-center gap-1">
                        <Button size="sm" variant="destructive" className="h-8 px-2" disabled={busy} onClick={() => remove(category)}>
                          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Delete"}
                        </Button>
                        <Button size="sm" variant="ghost" className="h-8 px-2" disabled={busy} onClick={() => setConfirmDeleteId(null)}>
                          Keep
                        </Button>
                      </span>
                    ) : (
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-red-500 hover:text-red-600" title="Delete"
                        onClick={() => setConfirmDeleteId(category.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    ))}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          The number is how many raw materials are in each category. A category with raw materials can't be deleted; move
          them to another category or mark it inactive. An inactive category can't be picked for new raw materials.
        </p>
      </DialogContent>
    </Dialog>
  );
}
