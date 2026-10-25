import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { usePermission } from "@/hooks/usePermission";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";

// Must match TenantSettingConstant::CURRENCIES on the backend
const CURRENCIES = ["LKR", "USD"];

interface SettingsForm {
  currency: string;
  timezone: string;
}

export default function GeneralSettingsTab() {
  const canEdit = usePermission("edit tenant setting");
  const [form, setForm] = useState<SettingsForm>({ currency: "LKR", timezone: "Asia/Colombo" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get("/tenant-settings")
      .then((res) => {
        const data = res.data?.data ?? {};
        setForm({
          currency: data.currency ?? "LKR",
          timezone: data.timezone ?? "Asia/Colombo",
        });
      })
      .catch((err) => toast.error(errorMessage(err, "Failed to load settings")))
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    try {
      setSaving(true);
      setErrors({});
      await api.put("/tenant-settings", form);
      toast.success("Settings saved");
    } catch (err) {
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err, "Failed to save settings"));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <Card className="flex justify-center p-10 shadow-[var(--shadow-soft)]">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </Card>
    );
  }

  const fieldClass = (field: string) => (errors[field] ? "border-red-500 focus-visible:ring-red-500" : "");

  return (
    <Card className="p-6 shadow-[var(--shadow-soft)]">
      <form onSubmit={handleSave} noValidate>
        <fieldset disabled={!canEdit || saving}>
          <h2 className="text-base font-semibold">Regional</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="settings-currency">Currency</Label>
              <Select
                value={form.currency}
                onValueChange={(value) => setForm({ ...form, currency: value })}
                disabled={!canEdit || saving}
              >
                <SelectTrigger id="settings-currency" className={fieldClass("currency")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CURRENCIES.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.currency && <p className="text-xs text-destructive">{errors.currency}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="settings-timezone">Timezone</Label>
              <Input
                id="settings-timezone"
                value={form.timezone}
                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                className={fieldClass("timezone")}
              />
              {errors.timezone && <p className="text-xs text-destructive">{errors.timezone}</p>}
            </div>
          </div>
        </fieldset>

        {canEdit && (
          <div className="mt-6 flex justify-end">
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Save changes
            </Button>
          </div>
        )}
      </form>
    </Card>
  );
}
