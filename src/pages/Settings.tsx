import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";

export default function Settings() {
  const { user } = useAuth();

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">Manage your account and workspace preferences.</p>
      </div>

      <Card className="p-6 shadow-[var(--shadow-soft)]">
        <h2 className="text-base font-semibold">Profile</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="space-y-2"><Label>Full name</Label><Input value={user?.name || ""} disabled /></div>
          <div className="space-y-2"><Label>Email</Label><Input value={user?.email || ""} disabled /></div>
          <div className="space-y-2"><Label>Role</Label><Input defaultValue="Administrator" disabled /></div>
          <div className="space-y-2"><Label>Timezone</Label><Input defaultValue="UTC-08:00 Pacific" disabled /></div>
        </div>
      </Card>

      <div className="flex justify-end"><Button disabled>Save changes</Button></div>
    </div>
  );
}
