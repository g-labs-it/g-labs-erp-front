import { useEffect, useState } from "react";
import { format } from "date-fns";
import { AlertTriangle, CheckCircle2, Copy, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import api from "@/lib/api";
import { cn } from "@/lib/utils";
import { usePermission } from "@/hooks/usePermission";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { BOT_MODE, INSTRUCTIONS_MAX_LENGTH } from "@/pages/whatsapp/whatsapp";

interface WhatsappSetting {
  bot_mode: number;
  instructions: string | null;
  whatsapp_connected: boolean;
  ai_connected: boolean;
  webhook_url: string;
  default_instructions: string;
  updated_at: string | null;
  updated_by: { id: number; name: string } | null;
}

const MODES = [
  {
    value: BOT_MODE.OFF,
    label: "Off",
    description: "Every WhatsApp message goes to staff. The bot does nothing.",
  },
  {
    value: BOT_MODE.TRIAL,
    label: "Trial",
    description: "Staff answer every chat. The bot writes the reply it would send, shown only to staff, so you can check it before going live.",
  },
  {
    value: BOT_MODE.LIVE,
    label: "Live",
    description: "The bot answers customers itself and hands chats to staff when its rules say so.",
  },
];

function Connection({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      {ok
        ? <CheckCircle2 className="h-4 w-4 text-emerald-600" />
        : <XCircle className="h-4 w-4 text-destructive" />}
      <span>{label}</span>
      <span className="text-muted-foreground">{ok ? "Connected" : "Not connected"}</span>
    </div>
  );
}

export default function WhatsappSettingsTab() {
  const canEdit = usePermission("edit whatsapp setting");
  const [setting, setSetting] = useState<WhatsappSetting | null>(null);
  const [botMode, setBotMode] = useState<number>(BOT_MODE.OFF);
  const [instructions, setInstructions] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmTemplate, setConfirmTemplate] = useState(false);

  function apply(data: WhatsappSetting) {
    setSetting(data);
    setBotMode(data.bot_mode);
    setInstructions(data.instructions ?? "");
  }

  useEffect(() => {
    api.get("/whatsapp-settings")
      .then((res) => apply(res.data?.data))
      .catch((err) => toast.error(errorMessage(err, "Failed to load WhatsApp settings")))
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    try {
      setSaving(true);
      setErrors({});
      const res = await api.put("/whatsapp-settings", {
        bot_mode: botMode,
        instructions: instructions.trim() || null,
      });
      apply(res.data?.data);
      toast.success("WhatsApp settings saved");
    } catch (err) {
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err, "Failed to save WhatsApp settings"));
    } finally {
      setSaving(false);
    }
  }

  async function copyWebhook() {
    if (!setting) return;
    try {
      await navigator.clipboard.writeText(setting.webhook_url);
      toast.success("Webhook URL copied");
    } catch {
      toast.error("Copy failed. Select the URL and copy it yourself.");
    }
  }

  if (loading) {
    return (
      <Card className="flex justify-center p-10 shadow-[var(--shadow-soft)]">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </Card>
    );
  }

  if (!setting) {
    return null;
  }

  const bothConnected = setting.whatsapp_connected && setting.ai_connected;

  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-6 shadow-[var(--shadow-soft)]">
        <div>
          <h2 className="text-base font-semibold">Connections</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Connect both in the Integrations tab. The API keys are stored encrypted and never shown again.
          </p>
        </div>
        <div className="space-y-2">
          <Connection ok={setting.whatsapp_connected} label="WhatsApp Business" />
          <Connection ok={setting.ai_connected} label="Claude AI" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="whatsapp-webhook-url">Webhook URL for Meta</Label>
          <div className="flex gap-2">
            <Input id="whatsapp-webhook-url" readOnly value={setting.webhook_url} className="font-mono text-xs" />
            <Button type="button" variant="outline" onClick={copyWebhook}>
              <Copy className="mr-1.5 h-4 w-4" />Copy
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            In the Meta app's WhatsApp → Configuration, use this URL as the callback URL, enter the same
            verify token you saved in the integration, and subscribe to the <span className="font-mono">messages</span> field.
          </p>
        </div>
      </Card>

      <Card className="p-6 shadow-[var(--shadow-soft)]">
        <form onSubmit={handleSave} noValidate>
          <fieldset disabled={!canEdit || saving} className="space-y-6">
            <div className="space-y-3">
              <h2 className="text-base font-semibold">AI assistant</h2>
              {!bothConnected && (
                <div className="flex gap-2 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  Connect WhatsApp Business and Claude AI before turning on Trial or Live.
                </div>
              )}
              <RadioGroup
                value={String(botMode)}
                onValueChange={(value) => setBotMode(Number(value))}
                className="grid gap-3 sm:grid-cols-3"
              >
                {MODES.map((mode) => (
                  <Label
                    key={mode.value}
                    htmlFor={`bot-mode-${mode.value}`}
                    className={cn(
                      "flex cursor-pointer flex-col gap-1.5 rounded-lg border p-4 font-normal",
                      botMode === mode.value && "border-primary ring-1 ring-primary",
                      (!canEdit || saving) && "cursor-not-allowed opacity-70",
                    )}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <RadioGroupItem id={`bot-mode-${mode.value}`} value={String(mode.value)} />
                      {mode.label}
                    </span>
                    <span className="text-xs text-muted-foreground">{mode.description}</span>
                  </Label>
                ))}
              </RadioGroup>
              {errors.bot_mode && <p className="text-xs text-destructive">{errors.bot_mode}</p>}
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <Label htmlFor="whatsapp-instructions">Rules for the bot</Label>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Write how your business works, as you would brief a new staff member: delivery, payment,
                    what needs a person (artwork pricing, quotations, samples, complaints). Fill in every
                    [bracket] in the starter template. Prices, stock and orders come from the system, not from here.
                  </p>
                </div>
                {canEdit && (
                  <Button type="button" variant="outline" size="sm"
                    onClick={() => (instructions.trim() ? setConfirmTemplate(true) : setInstructions(setting.default_instructions))}>
                    Use starter template
                  </Button>
                )}
              </div>
              <Textarea
                id="whatsapp-instructions"
                rows={22}
                maxLength={INSTRUCTIONS_MAX_LENGTH}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className={cn("font-mono text-xs leading-relaxed", errors.instructions && "border-red-500 focus-visible:ring-red-500")}
              />
              <div className="flex justify-between gap-2 text-xs text-muted-foreground">
                <span className={errors.instructions ? "text-destructive" : ""}>
                  {errors.instructions
                    || (instructions.includes("[") ? "Some [brackets] are still to be filled in." : "")}
                </span>
                <span>{instructions.length.toLocaleString()} / {INSTRUCTIONS_MAX_LENGTH.toLocaleString()}</span>
              </div>
            </div>
          </fieldset>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">
              {setting.updated_at && setting.updated_by
                ? `Last changed by ${setting.updated_by.name} on ${format(new Date(setting.updated_at), "dd MMM yyyy, HH:mm")}`
                : ""}
            </span>
            {canEdit && (
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Save changes
              </Button>
            )}
          </div>
        </form>
      </Card>

      <AlertDialog open={confirmTemplate} onOpenChange={setConfirmTemplate}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Replace your rules?</AlertDialogTitle>
            <AlertDialogDescription>
              The rules you have written will be replaced by the starter template. Nothing is saved until you
              press Save changes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => setInstructions(setting.default_instructions)}>Replace</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
