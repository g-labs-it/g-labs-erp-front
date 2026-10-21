import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import api from "@/lib/api";
import { Loader2 } from "lucide-react";

const getImageUrl = (path: string) => {
  if (!path) return "";
  if (path.startsWith("http")) return path;
  const baseUrl = import.meta.env.VITE_API_URL ?? "http://localhost:8032/api/v1";
  const origin = baseUrl.replace(/\/api(\/v1)?$/, "");
  return `${origin}/storage/${path}`;
};

export default function Profile() {
  const { user, updateUser } = useAuth() as any;
  
  const [name, setName] = useState(user?.name || "");
  const [phone, setPhone] = useState((user as any)?.phone || "");
  const [address, setAddress] = useState((user as any)?.address || "");
  const [profilePicture, setProfilePicture] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(
    (user as any)?.profile_picture ? getImageUrl((user as any).profile_picture) : null
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
  const [passwordLoading, setPasswordLoading] = useState(false);

  const validateProfileForm = () => {
    const newErrors: Record<string, string> = {};
    if (!name.trim()) newErrors.name = "Name is required";
    if (!phone.trim()) {
      newErrors.phone = "Phone Number is required";
    } else if (!/^\d{10}$/.test(phone)) {
      newErrors.phone = "Phone must be exactly 10 digits";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validatePasswordForm = () => {
    const newErrors: Record<string, string> = {};
    if (!currentPassword) newErrors.current_password = "Current Password is required";
    if (!newPassword) {
      newErrors.password = "New Password is required";
    } else if (newPassword.length < 8) {
      newErrors.password = "Password must be at least 8 characters";
    }
    if (!confirmPassword) {
      newErrors.password_confirmation = "Confirm Password is required";
    } else if (newPassword !== confirmPassword) {
      newErrors.password_confirmation = "Passwords do not match";
    }
    setPasswordErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateProfileForm()) return;
    try {
      setLoading(true);
      const formData = new FormData();
      formData.append("_method", "PUT");
      formData.append("name", name);
      formData.append("phone", phone);
      if (address) {
        formData.append("address", address);
      }
      if (profilePicture) {
        formData.append("profile_picture", profilePicture);
      }

      const res = await api.post("/auth/update-profile", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });
      if (res.data?.data) {
        if (updateUser) updateUser(res.data.data);
      } else if (res.data?.user) {
        if (updateUser) updateUser(res.data.user);
      }
      toast.success("Profile updated successfully");
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update profile");
      if (err.response?.data?.errors) {
        const backendErrors: Record<string, string> = {};
        Object.keys(err.response.data.errors).forEach((key) => {
          backendErrors[key] = err.response.data.errors[key][0];
        });
        setErrors(backendErrors);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validatePasswordForm()) return;
    try {
      setPasswordLoading(true);
      await api.put("/auth/change-password", {
        current_password: currentPassword,
        password: newPassword,
        password_confirmation: confirmPassword
      });
      toast.success("Password changed successfully");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordErrors({});
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to change password");
      if (err.response?.data?.errors) {
        const backendErrors: Record<string, string> = {};
        Object.keys(err.response.data.errors).forEach((key) => {
          backendErrors[key] = err.response.data.errors[key][0];
        });
        setPasswordErrors(backendErrors);
      }
    } finally {
      setPasswordLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Profile Settings</h1>
        <p className="text-sm text-muted-foreground">Manage your account profile and password.</p>
      </div>

      <Card className="p-6 shadow-[var(--shadow-soft)]">
        <form onSubmit={handleUpdateProfile} noValidate>
          <h2 className="text-base font-semibold">General Information</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="profile-name">Full name <span className="text-red-500">*</span></Label>
              <Input 
                id="profile-name"
                value={name} 
                onChange={e => setName(e.target.value)} 
                className={errors.name ? "border-red-500 focus-visible:ring-red-500" : ""}
              />
              {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="profile-phone">Phone Number <span className="text-red-500">*</span></Label>
              <Input 
                id="profile-phone"
                value={phone} 
                onChange={e => setPhone(e.target.value)} 
                className={errors.phone ? "border-red-500 focus-visible:ring-red-500" : ""}
              />
              {errors.phone && <p className="text-xs text-destructive">{errors.phone}</p>}
            </div>

            <div className="space-y-2">
              <Label>Email</Label>
              <Input value={user?.email || ""} disabled />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="profile-address">Address</Label>
              <Textarea 
                id="profile-address"
                value={address} 
                onChange={e => setAddress(e.target.value)} 
                className={errors.address ? "border-red-500 focus-visible:ring-red-500 min-h-[100px]" : "min-h-[100px]"}
              />
              {errors.address && <p className="text-xs text-destructive">{errors.address}</p>}
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="profile-picture">Profile Picture</Label>
              <div className="flex flex-col gap-2">
                {preview && (
                  <div className="flex items-center gap-2">
                    <img
                      src={preview}
                      alt="Selected Preview"
                      className="h-12 w-12 rounded-full object-cover border border-border"
                    />
                    {profilePicture && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          setProfilePicture(null);
                          setPreview((user as any)?.profile_picture ? getImageUrl((user as any).profile_picture) : null);
                          const fileInput = document.getElementById("profile-picture") as HTMLInputElement;
                          if (fileInput) fileInput.value = "";
                        }}
                        className="h-7 px-2 text-xs"
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                )}
                <Input
                  id="profile-picture"
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setProfilePicture(file);
                    if (file) {
                      setPreview(URL.createObjectURL(file));
                    } else {
                      setPreview((user as any)?.profile_picture ? getImageUrl((user as any).profile_picture) : null);
                    }
                  }}
                  className="cursor-pointer file:text-primary file:font-semibold"
                />
              </div>
              {errors.profile_picture && <p className="text-xs text-destructive">{errors.profile_picture}</p>}
            </div>
          </div>
          <div className="mt-6 flex justify-end">
            <Button type="submit" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save changes"
              )}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="p-6 shadow-[var(--shadow-soft)]">
        <form onSubmit={handleChangePassword} noValidate>
          <h2 className="text-base font-semibold">Change Password</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="current-password">Current Password <span className="text-red-500">*</span></Label>
              <Input 
                id="current-password"
                type="password" 
                value={currentPassword} 
                onChange={e => setCurrentPassword(e.target.value)} 
                className={passwordErrors.current_password ? "border-red-500 focus-visible:ring-red-500" : ""}
              />
              {passwordErrors.current_password && <p className="text-xs text-destructive">{passwordErrors.current_password}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-password">New Password <span className="text-red-500">*</span></Label>
              <Input 
                id="new-password"
                type="password" 
                value={newPassword} 
                onChange={e => setNewPassword(e.target.value)} 
                className={passwordErrors.password ? "border-red-500 focus-visible:ring-red-500" : ""}
              />
              {passwordErrors.password && <p className="text-xs text-destructive">{passwordErrors.password}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirm Password <span className="text-red-500">*</span></Label>
              <Input 
                id="confirm-password"
                type="password" 
                value={confirmPassword} 
                onChange={e => setConfirmPassword(e.target.value)} 
                className={passwordErrors.password_confirmation ? "border-red-500 focus-visible:ring-red-500" : ""}
              />
              {passwordErrors.password_confirmation && <p className="text-xs text-destructive">{passwordErrors.password_confirmation}</p>}
            </div>
          </div>
          <div className="mt-6 flex justify-end">
            <Button type="submit" disabled={passwordLoading}>
              {passwordLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Updating...
                </>
              ) : (
                "Update Password"
              )}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

