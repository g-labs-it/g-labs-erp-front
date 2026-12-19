import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Bot, Loader2, Mail, MessageCircle, MessageSquare, Pencil, Plug, Trash2, Truck, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { usePermission } from "@/hooks/usePermission";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";

interface Integration {
  id: number;
  provider: string;
  settings: Record<string, string> | null;
  is_active: number;
  configured_credentials: string[];
}

interface Field {
  name: string;
  label: string;
  type?: "text" | "number" | "money" | "email" | "select";
  options?: { value: string; label: string }[];
  placeholder?: string;
  defaultValue?: string;
  required?: boolean;
}

interface Provider {
  key: string;
  name: string;
  description: string;
  icon: LucideIcon;
  credentials: Field[];
  settings: Field[];
}

// Field names and required flags must match TenantIntegrationConstant (CREDENTIAL_FIELDS,
// SETTING_FIELDS, settingRules()) on the backend. Every credential is required when connecting.
const PROVIDERS: Provider[] = [
  {
    key: "KOOMBIYO",
    name: "Koombiyo Delivery",
    description: "Send dispatched orders to Koombiyo and get the waybill back.",
    icon: Truck,
    credentials: [{ name: "api_key", label: "API Key" }],
    settings: [],
  },
  {
    key: "FARDAR",
    name: "Fardar Express",
    description: "Courier fee rates for orders, and sending dispatched orders to Fardar Express.",
    icon: Truck,
    credentials: [
      { name: "client_id", label: "Client ID" },
      { name: "api_key", label: "API Key" },
    ],
    // Must match TenantIntegrationConstant::FARDAR_DEFAULT_* on the backend
    settings: [
      { name: "first_kg_fee", label: "First 1 kg Fee (Rs.)", type: "money", placeholder: "450", defaultValue: "450" },
      { name: "additional_kg_fee", label: "Each Additional kg (Rs.)", type: "money", placeholder: "125", defaultValue: "125" },
    ],
  },
  {
    key: "SMS_GATEWAY",
    name: "SMS Gateway",
    description: "Text customers when orders are placed, dispatched or delivered.",
    icon: MessageSquare,
    credentials: [
      { name: "username", label: "Username" },
      { name: "password", label: "Password" },
    ],
    settings: [{ name: "sender_mask", label: "Sender Name (Mask)", placeholder: "MYSHOP" }],
  },
  {
    key: "WHATSAPP_CLOUD",
    name: "WhatsApp Business",
    description: "Receive and answer customers' WhatsApp messages here, with the AI assistant (Meta Cloud API).",
    icon: MessageCircle,
    credentials: [
      { name: "access_token", label: "Access Token" },
      { name: "app_secret", label: "App Secret" },
      { name: "verify_token", label: "Webhook Verify Token" },
    ],
    settings: [
      { name: "phone_number_id", label: "Phone Number ID" },
      { name: "business_account_id", label: "Business Account ID" },
    ],
  },
  {
    key: "ANTHROPIC",
    name: "Claude AI",
    description: "The AI assistant that answers WhatsApp customers. Uses your own Anthropic API key and credit.",
    icon: Bot,
    credentials: [{ name: "api_key", label: "Anthropic API Key" }],
    settings: [],
  },
  {
    key: "EMAIL_SMTP",
    name: "Email (SMTP)",
    description: "Send invoices and order emails from your own mailbox.",
    icon: Mail,
    credentials: [{ name: "password", label: "Password" }],
    settings: [
      { name: "host", label: "SMTP Host", placeholder: "smtp.gmail.com", required: true },
      { name: "port", label: "Port", type: "number", placeholder: "587", defaultValue: "587", required: true },
      {
        name: "encryption",
        label: "Encryption",
        type: "select",
        defaultValue: "tls",
        required: true,
        // Must match TenantIntegrationConstant::SMTP_ENCRYPTIONS
        options: [
          { value: "tls", label: "TLS (port 587)" },
          { value: "ssl", label: "SSL (port 465)" },
          { value: "none", label: "None" },
        ],
      },
      { name: "username", label: "Username", placeholder: "shop@example.com" },
      { name: "from_address", label: "From Email", type: "email", placeholder: "shop@example.com", required: true },
      { name: "from_name", label: "From Name", placeholder: "My Shop" },
    ],
  },
];

const selectClass =
  "flex h-10 w-full rounded-md border bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

function defaultSettings(provider: Provider): Record<string, string> {
  const values: Record<string, string> = {};
  provider.settings.forEach((field) => {
    if (field.defaultValue) values[field.name] = field.defaultValue;
  });
  return values;
}

export default function IntegrationsTab() {
  const canCreate = usePermission("create tenant integration");
  const canEdit = usePermission("edit tenant integration");
  const canDelete = usePermission("delete tenant integration");

  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);

  // Dialog open states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  // Form states
  const [provider, setProvider] = useState<Provider | null>(null);
  const [editing, setEditing] = useState<Integration | null>(null);
  const [credentials, setCredentials] = useState<Record<string, string>>({});
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [status, setStatus] = useState("1");
  const [integrationToDelete, setIntegrationToDelete] = useState<Integration | null>(null);

  // Validation states
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const fetchIntegrations = async () => {
    try {
      const res = await api.get("/tenant-integrations");
      setIntegrations(res.data?.data ?? []);
    } catch (err) {
      console.error("Failed to fetch integrations", err);
      toast.error(errorMessage(err, "Failed to load integrations"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIntegrations();
  }, []);

  const providerName = (key?: string) => PROVIDERS.find((p) => p.key === key)?.name ?? key;

  const openForm = (p: Provider) => {
    const current = integrations.find((i) => i.provider === p.key) ?? null;
    setProvider(p);
    setEditing(current);
    setFormErrors({});
    // Secrets never come back from the API - the inputs start empty and a blank one keeps the saved value
    setCredentials({});
    setSettings({ ...defaultSettings(p), ...(current?.settings ?? {}) });
    setStatus(current ? String(current.is_active) : "1");
    setIsFormOpen(true);
  };

  const validateForm = () => {
    if (!provider) return false;
    const errors: Record<string, string> = {};
    provider.credentials.forEach((field) => {
      const saved = editing?.configured_credentials.includes(field.name);
      if (!saved && !credentials[field.name]?.trim()) errors[`credentials.${field.name}`] = `${field.label} is required`;
    });
    provider.settings.forEach((field) => {
      const value = settings[field.name]?.trim() ?? "";
      if (field.required && !value) {
        errors[`settings.${field.name}`] = `${field.label} is required`;
      } else if (value && field.type === "email" && !/\S+@\S+\.\S+/.test(value)) {
        errors[`settings.${field.name}`] = "Invalid email format";
      } else if (
        value &&
        field.type === "number" &&
        !(Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 65535)
      ) {
        errors[`settings.${field.name}`] = `${field.label} must be between 1 and 65535`;
      } else if (value && field.type === "money" && !(Number(value) >= 0 && Number(value) <= 100000)) {
        errors[`settings.${field.name}`] = `${field.label} must be an amount between 0 and 100,000`;
      }
    });
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!provider || !validateForm()) return;

    const payload = {
      credentials,
      settings: provider.settings.length ? settings : null,
      is_active: Number(status),
    };

    try {
      setSubmitLoading(true);
      if (editing) {
        await api.put(`/tenant-integrations/${editing.id}`, payload);
        toast.success("Integration updated successfully");
      } else {
        await api.post("/tenant-integrations", { provider: provider.key, ...payload });
        toast.success("Integration created successfully");
      }
      setIsFormOpen(false);
      setCredentials({});
      fetchIntegrations();
    } catch (err) {
      console.error("Failed to save integration", err);
      toast.error(errorMessage(err, editing ? "Failed to update integration" : "Failed to create integration"));
      setFormErrors(fieldErrors(err));
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleDeleteSubmit = async () => {
    if (!integrationToDelete) return;

    try {
      setSubmitLoading(true);
      await api.delete(`/tenant-integrations/${integrationToDelete.id}`);
      toast.success("Integration deleted successfully");
      setIsDeleteOpen(false);
      setIntegrationToDelete(null);
      fetchIntegrations();
    } catch (err) {
      console.error("Failed to delete integration", err);
      toast.error(errorMessage(err, "Failed to delete integration"));
    } finally {
      setSubmitLoading(false);
    }
  };

  if (loading) {
    return (
      <Card className="flex justify-center p-10 shadow-[var(--shadow-soft)]">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </Card>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {PROVIDERS.map((p) => {
        const integration = integrations.find((i) => i.provider === p.key);
        const canConfigure = integration ? canEdit : canCreate;
        return (
          <Card key={p.key} className="flex flex-col p-5 shadow-[var(--shadow-soft)]">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                <p.icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{p.name}</p>
                  {!integration ? (
                    <Badge variant="outline">Not connected</Badge>
                  ) : integration.is_active === 1 ? (
                    <Badge className="bg-emerald-600 hover:bg-emerald-600">Active</Badge>
                  ) : (
                    <Badge variant="secondary">Inactive</Badge>
                  )}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              {integration && canDelete && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => {
                    setIntegrationToDelete(integration);
                    setIsDeleteOpen(true);
                  }}
                >
                  <Trash2 className="mr-1.5 h-4 w-4" /> Delete
                </Button>
              )}
              {canConfigure && (
                <Button variant={integration ? "outline" : "default"} size="sm" onClick={() => openForm(p)}>
                  {integration ? (
                    <>
                      <Pencil className="mr-1.5 h-4 w-4" /> Edit
                    </>
                  ) : (
                    <>
                      <Plug className="mr-1.5 h-4 w-4" /> Connect
                    </>
                  )}
                </Button>
              )}
            </div>
          </Card>
        );
      })}

      {/* Add / Edit Integration Dialog */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit" : "Add"} {provider?.name} Integration
            </DialogTitle>
          </DialogHeader>
          {provider && (
            <form onSubmit={handleFormSubmit} className="space-y-4 pt-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {provider.settings.map((field) => {
                  const key = `settings.${field.name}`;
                  const error = formErrors[key];
                  return (
                    <div key={key} className="space-y-2">
                      <Label htmlFor={`integration-setting-${field.name}`}>
                        {field.label} {field.required && <span className="text-red-500">*</span>}
                      </Label>
                      {field.type === "select" ? (
                        <select
                          id={`integration-setting-${field.name}`}
                          value={settings[field.name] ?? ""}
                          onChange={(e) => setSettings({ ...settings, [field.name]: e.target.value })}
                          className={`${selectClass} ${error ? "border-red-500 focus:ring-red-500" : "border-input"}`}
                        >
                          {field.options?.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <Input
                          id={`integration-setting-${field.name}`}
                          type={field.type === "money" ? "number" : field.type ?? "text"}
                          min={field.type === "money" ? 0 : undefined}
                          step={field.type === "money" ? "0.01" : undefined}
                          placeholder={field.placeholder}
                          value={settings[field.name] ?? ""}
                          onChange={(e) => setSettings({ ...settings, [field.name]: e.target.value })}
                          className={error ? "border-red-500 focus-visible:ring-red-500" : ""}
                        />
                      )}
                      {error && <p className="text-xs text-destructive">{error}</p>}
                    </div>
                  );
                })}

                {provider.credentials.map((field) => {
                  const key = `credentials.${field.name}`;
                  const saved = editing?.configured_credentials.includes(field.name);
                  const error = formErrors[key] ?? formErrors.credentials;
                  return (
                    <div key={key} className="space-y-2">
                      <Label htmlFor={`integration-credential-${field.name}`}>
                        {field.label} {!saved && <span className="text-red-500">*</span>}
                      </Label>
                      <Input
                        id={`integration-credential-${field.name}`}
                        type="password"
                        autoComplete="new-password"
                        placeholder={saved ? "Saved - leave blank to keep" : `Enter ${field.label.toLowerCase()}`}
                        value={credentials[field.name] ?? ""}
                        onChange={(e) => setCredentials({ ...credentials, [field.name]: e.target.value })}
                        className={error ? "border-red-500 focus-visible:ring-red-500" : ""}
                      />
                      {error && <p className="text-xs text-destructive">{error}</p>}
                    </div>
                  );
                })}

                <div className="space-y-2">
                  <Label htmlFor="integration-status">Status <span className="text-red-500">*</span></Label>
                  <select
                    id="integration-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className={`${selectClass} ${formErrors.is_active ? "border-red-500 focus:ring-red-500" : "border-input"}`}
                  >
                    <option value="1">Active</option>
                    <option value="0">Inactive</option>
                  </select>
                  {formErrors.is_active && <p className="text-xs text-destructive">{formErrors.is_active}</p>}
                </div>
              </div>

              {formErrors.provider && <p className="text-xs text-destructive">{formErrors.provider}</p>}

              <DialogFooter className="pt-4 border-t border-border">
                <Button type="button" variant="outline" onClick={() => setIsFormOpen(false)} disabled={submitLoading}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitLoading}>
                  {submitLoading ? (
                    <>
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Saving...
                    </>
                  ) : editing ? (
                    "Save Changes"
                  ) : (
                    "Create Integration"
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Integration</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete the <strong>{providerName(integrationToDelete?.provider)}</strong>{" "}
              integration? Its saved credentials will be removed. This action cannot be undone.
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
