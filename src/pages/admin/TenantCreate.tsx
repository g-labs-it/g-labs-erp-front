import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";

export default function TenantCreate() {
  const navigate = useNavigate();
  const [submitLoading, setSubmitLoading] = useState(false);

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone1: "",
    phone2: "",
    city: "",
    address: "",
    subscription_plan: "BASIC",
    status: "PENDING",
    remarks: "",
    owner_name: "",
    owner_email: "",
    owner_phone: "",
    password: "",
    password_confirmation: "",
  });

  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [profilePictureFile, setProfilePictureFile] = useState<File | null>(null);

  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  const validateForm = () => {
    const errors: Record<string, string> = {};
    if (!form.name.trim()) errors.name = "Company Name is required";
    if (!form.phone1.trim()) errors.phone1 = "At least one company phone is required";
    if (!form.subscription_plan) errors.subscription_plan = "Subscription Plan is required";
    if (!form.status) errors.status = "Status is required";
    if (!form.owner_name.trim()) errors.owner_name = "Owner Name is required";
    if (!form.owner_phone.trim()) {
      errors.owner_phone = "Owner Phone is required";
    } else if (!/^\d{10}$/.test(form.owner_phone.trim())) {
      errors.owner_phone = "Owner Phone must be 10 digits";
    }
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) errors.email = "Invalid email format";
    
    if (!form.owner_email.trim()) {
      errors.owner_email = "Owner Email is required";
    } else if (!/^\S+@\S+\.\S+$/.test(form.owner_email)) {
      errors.owner_email = "Invalid email format";
    }

    if (!form.password) {
      errors.password = "Password is required";
    } else if (form.password.length < 8) {
      errors.password = "Password must be at least 8 characters";
    }
    if (form.password !== form.password_confirmation) {
      errors.password_confirmation = "Passwords do not match";
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) {
      return;
    }
    
    try {
      setSubmitLoading(true);

      const formData = new FormData();
      formData.append("name", form.name);
      if (form.email) formData.append("email", form.email);
      
      if (form.phone1) formData.append("phone[]", form.phone1);
      if (form.phone2) formData.append("phone[]", form.phone2);
      if (!form.phone1 && !form.phone2) {
        formData.append("phone[]", "");
      }
      
      if (form.city) formData.append("city", form.city);
      if (form.address) formData.append("address", form.address);
      formData.append("subscription_plan", form.subscription_plan);
      if (form.remarks) formData.append("remarks", form.remarks);
      
      formData.append("owner_name", form.owner_name);
      if (form.owner_email) formData.append("owner_email", form.owner_email);
      formData.append("owner_phone", form.owner_phone);
      formData.append("password", form.password);
      formData.append("password_confirmation", form.password_confirmation);
      formData.append("status", form.status);

      if (logoFile) formData.append("logo", logoFile);
      if (profilePictureFile) formData.append("profile_picture", profilePictureFile);

      await api.post("/tenants", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      
      toast.success("Tenant created successfully");
      navigate("/admin/tenants");
    } catch (err: any) {
      const msg = err.response?.data?.message || "Failed to create tenant";
      toast.error(msg);
      if (err.response?.data?.errors) {
        const errors: Record<string, string> = {};
        Object.keys(err.response.data.errors).forEach(key => {
          errors[key] = err.response.data.errors[key][0];
        });
        setValidationErrors(errors);
      }
    } finally {
      setSubmitLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate("/admin/tenants")}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Add New Tenant</h1>
          <p className="text-sm text-muted-foreground">Create a new tenant business and its owner account.</p>
        </div>
      </div>

      <Card className="p-6 shadow-[var(--shadow-soft)]">
        <form onSubmit={handleSubmit} className="space-y-8">
          
          <div className="space-y-4">
            <h3 className="text-lg font-medium border-b pb-2">Tenant Details</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              <div className="space-y-2">
                <Label htmlFor="name">Company Name <span className="text-red-500">*</span></Label>
                <Input
                  id="name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className={validationErrors.name ? "border-red-500" : ""}
                />
                {validationErrors.name && <p className="text-xs text-destructive">{validationErrors.name}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Company Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className={validationErrors.email ? "border-red-500" : ""}
                />
                {validationErrors.email && <p className="text-xs text-destructive">{validationErrors.email}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone1">Company Phone 1 <span className="text-red-500">*</span></Label>
                <Input
                  id="phone1"
                  value={form.phone1}
                  onChange={(e) => setForm({ ...form, phone1: e.target.value })}
                  className={validationErrors.phone1 ? "border-red-500" : ""}
                />
                {validationErrors.phone1 && <p className="text-xs text-destructive">{validationErrors.phone1}</p>}
                {validationErrors["phone.0"] && <p className="text-xs text-destructive">{validationErrors["phone.0"]}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone2">Company Phone 2 (Optional)</Label>
                <Input
                  id="phone2"
                  value={form.phone2}
                  onChange={(e) => setForm({ ...form, phone2: e.target.value })}
                  className={validationErrors["phone.1"] ? "border-red-500" : ""}
                />
                {validationErrors["phone.1"] && <p className="text-xs text-destructive">{validationErrors["phone.1"]}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="city">City</Label>
                <Input
                  id="city"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className={validationErrors.city ? "border-red-500" : ""}
                />
                {validationErrors.city && <p className="text-xs text-destructive">{validationErrors.city}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="subscription_plan">Subscription Plan <span className="text-red-500">*</span></Label>
                <select
                  id="subscription_plan"
                  value={form.subscription_plan}
                  onChange={(e) => setForm({ ...form, subscription_plan: e.target.value })}
                  className={`flex h-10 w-full rounded-md border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${validationErrors.subscription_plan ? "border-red-500" : "border-input"}`}
                >
                  <option value="FREE">Free</option>
                  <option value="BASIC">Basic</option>
                  <option value="PRO">Pro</option>
                  <option value="ENTERPRISE">Enterprise</option>
                </select>
                {validationErrors.subscription_plan && <p className="text-xs text-destructive">{validationErrors.subscription_plan}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="status">Status <span className="text-red-500">*</span></Label>
                <select
                  id="status"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className={`flex h-10 w-full rounded-md border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${validationErrors.status ? "border-red-500" : "border-input"}`}
                >
                  <option value="PENDING">Pending</option>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="SUSPENDED">Suspended</option>
                </select>
                {validationErrors.status && <p className="text-xs text-destructive">{validationErrors.status}</p>}
              </div>

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="address">Address</Label>
                <Textarea
                  id="address"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className={validationErrors.address ? "border-red-500" : ""}
                />
                {validationErrors.address && <p className="text-xs text-destructive">{validationErrors.address}</p>}
              </div>

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="remarks">Remarks</Label>
                <Textarea
                  id="remarks"
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                  className={validationErrors.remarks ? "border-red-500" : ""}
                />
                {validationErrors.remarks && <p className="text-xs text-destructive">{validationErrors.remarks}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="logo">Company Logo (JPEG/PNG)</Label>
                <Input
                  id="logo"
                  type="file"
                  accept="image/jpeg, image/png, image/jpg"
                  onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
                  className={validationErrors.logo ? "border-red-500" : ""}
                />
                {validationErrors.logo && <p className="text-xs text-destructive">{validationErrors.logo}</p>}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-lg font-medium border-b pb-2">Owner Details</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              <div className="space-y-2">
                <Label htmlFor="owner_name">Owner Name <span className="text-red-500">*</span></Label>
                <Input
                  id="owner_name"
                  value={form.owner_name}
                  onChange={(e) => setForm({ ...form, owner_name: e.target.value })}
                  className={validationErrors.owner_name ? "border-red-500" : ""}
                />
                {validationErrors.owner_name && <p className="text-xs text-destructive">{validationErrors.owner_name}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="owner_email">Owner Email <span className="text-red-500">*</span></Label>
                <Input
                  id="owner_email"
                  type="email"
                  value={form.owner_email}
                  onChange={(e) => setForm({ ...form, owner_email: e.target.value })}
                  className={validationErrors.owner_email ? "border-red-500" : ""}
                />
                {validationErrors.owner_email && <p className="text-xs text-destructive">{validationErrors.owner_email}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="owner_phone">Owner Phone <span className="text-red-500">*</span></Label>
                <Input
                  id="owner_phone"
                  value={form.owner_phone}
                  onChange={(e) => setForm({ ...form, owner_phone: e.target.value })}
                  className={validationErrors.owner_phone ? "border-red-500" : ""}
                />
                {validationErrors.owner_phone && <p className="text-xs text-destructive">{validationErrors.owner_phone}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="profile_picture">Profile Picture (JPEG/PNG)</Label>
                <Input
                  id="profile_picture"
                  type="file"
                  accept="image/jpeg, image/png, image/jpg"
                  onChange={(e) => setProfilePictureFile(e.target.files?.[0] || null)}
                  className={validationErrors.profile_picture ? "border-red-500" : ""}
                />
                {validationErrors.profile_picture && <p className="text-xs text-destructive">{validationErrors.profile_picture}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password <span className="text-red-500">*</span></Label>
                <Input
                  id="password"
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className={validationErrors.password ? "border-red-500" : ""}
                />
                {validationErrors.password && <p className="text-xs text-destructive">{validationErrors.password}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password_confirmation">Confirm Password <span className="text-red-500">*</span></Label>
                <Input
                  id="password_confirmation"
                  type="password"
                  value={form.password_confirmation}
                  onChange={(e) => setForm({ ...form, password_confirmation: e.target.value })}
                  className={validationErrors.password_confirmation ? "border-red-500" : ""}
                />
                {validationErrors.password_confirmation && <p className="text-xs text-destructive">{validationErrors.password_confirmation}</p>}
              </div>
              
            </div>
          </div>

          <div className="flex items-center justify-end gap-4 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate("/admin/tenants")}
              disabled={submitLoading}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitLoading} className="shadow-[var(--shadow-elegant)]">
              {submitLoading ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Saving...
                </>
              ) : (
                "Create Tenant"
              )}
            </Button>
          </div>

        </form>
      </Card>
    </div>
  );
}
