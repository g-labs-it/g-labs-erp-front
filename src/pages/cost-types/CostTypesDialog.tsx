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
import { CostType, useCostTypes } from "./costTypes";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Called after any change so open forms can reload their list
  onChanged?: () => void;
}

// Add, rename, deactivate and delete the tenant's cost types (labour, cutting, packing...)
export default function CostTypesDialog({ open, onOpenChange, onChanged }: Props) {
  const canCreate = usePermission("create cost type");
  const canEdit = usePermission("edit cost type");
  const canDelete = usePermission("delete cost type");
  const { costTypes, loading, reload } = useCostTypes(open);

  const [newName, setNewName] = useState("");
  const [names, setNames] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | "new" | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  useEffect(() => {
    setNames(Object.fromEntries(costTypes.map((type) => [type.id, type.name])));
  }, [costTypes]);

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
      await api.post("/cost-types", { name: newName.trim() });
      toast.success(`${newName.trim()} added`);
      setNewName("");
      changed();
    } catch (err) {
      toast.error(fieldErrors(err).name || errorMessage(err, "Failed to add the cost type"));
    } finally {
      setBusyId(null);
    }
  };

  const save = async (type: CostType, patch: Partial<Pick<CostType, "name" | "is_active">>) => {
    try {
      setBusyId(type.id);
      await api.put(`/cost-types/${type.id}`, { name: type.name, is_active: type.is_active, ...patch });
      toast.success("Cost type updated");
      changed();
    } catch (err) {
      toast.error(fieldErrors(err).name || errorMessage(err, "Failed to update the cost type"));
      setNames((n) => ({ ...n, [type.id]: type.name }));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (type: CostType) => {
    try {
      setBusyId(type.id);
      await api.delete(`/cost-types/${type.id}`);
      toast.success(`${type.name} deleted`);
      setConfirmDeleteId(null);
      changed();
    } catch (err) {
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to delete the cost type"));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Step Types</DialogTitle>
          <DialogDescription>
            The steps it takes to make your products, e.g. Cutting, Sewing, Printing, Packing. Recipes and production
            orders use them, done in-house or by a supplier. Electricity, rent and monthly salaries aren't steps; they'll
            be recorded as business expenses.
          </DialogDescription>
        </DialogHeader>

        {canCreate && (
          <form onSubmit={add} className="flex gap-2">
            <Input
              placeholder="New step, e.g. Cutting"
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
          {loading && costTypes.length === 0 ? (
            <div className="py-8 text-center">
              <Loader2 className="h-5 w-5 animate-spin text-primary mx-auto" />
            </div>
          ) : costTypes.length === 0 ? (
            <div className="px-4 py-6 text-center text-sm text-muted-foreground">No step types yet.</div>
          ) : (
            <ul className="divide-y divide-border">
              {costTypes.map((type) => {
                const name = names[type.id] ?? type.name;
                const renamed = name.trim() !== "" && name.trim() !== type.name;
                const busy = busyId === type.id;
                return (
                  <li key={type.id} className={`flex items-center gap-2 px-3 py-2 ${type.is_active ? "" : "opacity-60"}`}>
                    {canEdit ? (
                      <Input
                        className="h-8 flex-1"
                        maxLength={100}
                        value={name}
                        onChange={(e) => setNames((n) => ({ ...n, [type.id]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && renamed) {
                            e.preventDefault();
                            save(type, { name: name.trim() });
                          }
                        }}
                      />
                    ) : (
                      <span className="flex-1 text-sm">{type.name}</span>
                    )}
                    {canEdit && renamed && (
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-green-600" title="Save name" disabled={busy}
                        onClick={() => save(type, { name: name.trim() })}>
                        <Check className="h-4 w-4" />
                      </Button>
                    )}
                    {canEdit ? (
                      <Button size="sm" variant="outline" className="h-8" disabled={busy}
                        onClick={() => save(type, { is_active: type.is_active ? 0 : 1 })}>
                        {type.is_active ? "Active" : "Inactive"}
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">{type.is_active ? "Active" : "Inactive"}</span>
                    )}
                    {canDelete && (confirmDeleteId === type.id ? (
                      <span className="inline-flex items-center gap-1">
                        <Button size="sm" variant="destructive" className="h-8 px-2" disabled={busy} onClick={() => remove(type)}>
                          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Delete"}
                        </Button>
                        <Button size="sm" variant="ghost" className="h-8 px-2" disabled={busy} onClick={() => setConfirmDeleteId(null)}>
                          Keep
                        </Button>
                      </span>
                    ) : (
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-red-500 hover:text-red-600" title="Delete"
                        onClick={() => setConfirmDeleteId(type.id)}>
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
          A cost type used in a recipe can't be deleted; mark it inactive instead. Electricity, rent and raw material
          transport aren't product costs; they'll be recorded as business expenses.
        </p>
      </DialogContent>
    </Dialog>
  );
}
