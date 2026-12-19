import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import { usePermission } from "@/hooks/usePermission";
import { Building } from "lucide-react";
import GeneralSettingsTab from "./GeneralSettingsTab";
import IntegrationsTab from "./IntegrationsTab";
import WhatsappSettingsTab from "./WhatsappSettingsTab";
import { useSearchParams } from "react-router-dom";

export default function Settings() {
  const { user } = useAuth();
  const tenantId = getEffectiveTenantId(user);

  const canViewGeneral = usePermission("view tenant setting");
  const canViewIntegrations = usePermission("view tenant integration");
  const canViewWhatsapp = usePermission("view whatsapp setting");
  const [searchParams] = useSearchParams();

  const allowedTabs = [
    canViewGeneral && "general",
    canViewIntegrations && "integrations",
    canViewWhatsapp && "whatsapp",
  ].filter(Boolean) as string[];
  const requestedTab = searchParams.get("tab");
  const defaultTab = requestedTab && allowedTabs.includes(requestedTab) ? requestedTab : allowedTabs[0];

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Business Settings</h1>
        <p className="text-sm text-muted-foreground">
          Defaults and connected services for your business.
        </p>
      </div>

      {!tenantId ? (
        // Platform staff have no business of their own until they pick one in the header switcher
        <Card className="flex flex-col items-center gap-3 p-10 text-center shadow-[var(--shadow-soft)]">
          <Building className="h-10 w-10 text-muted-foreground" />
          <p className="font-medium">Select a tenant first</p>
          <p className="text-sm text-muted-foreground">
            Use the tenant switcher in the header to choose which business's settings to manage.
          </p>
        </Card>
      ) : (
        // Keyed on the tenant so switching tenants remounts the tabs and refetches their data
        <Tabs key={tenantId} defaultValue={defaultTab} className="space-y-4">
          <TabsList>
            {canViewGeneral && <TabsTrigger value="general">General</TabsTrigger>}
            {canViewIntegrations && <TabsTrigger value="integrations">Integrations</TabsTrigger>}
            {canViewWhatsapp && <TabsTrigger value="whatsapp">WhatsApp Bot</TabsTrigger>}
          </TabsList>
          {canViewGeneral && (
            <TabsContent value="general">
              <GeneralSettingsTab />
            </TabsContent>
          )}
          {canViewIntegrations && (
            <TabsContent value="integrations">
              <IntegrationsTab />
            </TabsContent>
          )}
          {canViewWhatsapp && (
            <TabsContent value="whatsapp">
              <WhatsappSettingsTab />
            </TabsContent>
          )}
        </Tabs>
      )}
    </div>
  );
}
