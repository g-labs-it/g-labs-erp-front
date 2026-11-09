import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { usePermission } from "@/hooks/usePermission";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";

// Must match TenantSettingConstant::CURRENCIES on the backend
const CURRENCIES = ["LKR", "USD"];

// Must match InvoiceConstant::DEFAULT_COLOR on the backend
const DEFAULT_INVOICE_COLOR = "#75C7F0";

interface SettingsForm {
  currency: string;
  timezone: string;
  invoice_bank_details: string;
  invoice_terms: string;
  invoice_color: string;
}

export default function GeneralSettingsTab() {
  const canEdit = usePermission("edit tenant setting");
  const [form, setForm] = useState<SettingsForm>({
    currency: "LKR",
    timezone: "Asia/Colombo",
    invoice_bank_details: "",
    invoice_terms: "",
    invoice_color: "",
  });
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
          invoice_bank_details: data.invoice_bank_details ?? "",
          invoice_terms: data.invoice_terms ?? "",
          invoice_color: data.invoice_color ?? "",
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
      await api.put("/tenant-settings", {
        ...form,
        invoice_bank_details: form.invoice_bank_details.trim() || null,
        invoice_terms: form.invoice_terms.trim() || null,
        invoice_color: form.invoice_color || null,
      });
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

          <h2 className="mt-8 text-base font-semibold">Invoice</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Invoices use the business logo, name, address, phone and email. These extras are optional.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="settings-invoice-bank">Bank Details</Label>
              <Textarea
                id="settings-invoice-bank"
                rows={6}
                maxLength={2000}
                placeholder={"Bank: Bank of Ceylon\nAccount No: 1234567890\nName: Your Business\nBranch: Colombo\n\nLeave a blank line between accounts."}
                value={form.invoice_bank_details}
                onChange={(e) => setForm({ ...form, invoice_bank_details: e.target.value })}
                className={fieldClass("invoice_bank_details")}
              />
              <p className="text-xs text-muted-foreground">Shown as Payment Info until the invoice is fully paid.</p>
              {errors.invoice_bank_details && (
                <p className="text-xs text-destructive">{errors.invoice_bank_details}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="settings-invoice-terms">Terms &amp; Conditions</Label>
              <Textarea
                id="settings-invoice-terms"
                rows={6}
                maxLength={2000}
                placeholder="e.g. Goods once sold are not returnable."
                value={form.invoice_terms}
                onChange={(e) => setForm({ ...form, invoice_terms: e.target.value })}
                className={fieldClass("invoice_terms")}
              />
              <p className="text-xs text-muted-foreground">Shown until the invoice is fully paid.</p>
              {errors.invoice_terms && <p className="text-xs text-destructive">{errors.invoice_terms}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="settings-invoice-color">Accent Colour</Label>
              <div className="flex items-center gap-2">
                <input
                  id="settings-invoice-color"
                  type="color"
                  value={form.invoice_color || DEFAULT_INVOICE_COLOR}
                  onChange={(e) => setForm({ ...form, invoice_color: e.target.value })}
                  className="h-10 w-14 cursor-pointer rounded-md border border-input bg-background p-1 disabled:cursor-not-allowed"
                />
                <span className="text-sm text-muted-foreground">
                  {form.invoice_color ? form.invoice_color.toUpperCase() : `Default (${DEFAULT_INVOICE_COLOR})`}
                </span>
                {form.invoice_color && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setForm({ ...form, invoice_color: "" })}>
                    Reset
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">Used for discounts on the invoice.</p>
              {errors.invoice_color && <p className="text-xs text-destructive">{errors.invoice_color}</p>}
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
