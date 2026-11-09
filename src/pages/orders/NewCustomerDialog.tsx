import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import CityInput from "@/components/CityInput";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { NewCustomer } from "./orders";

const emptyNewCustomer: NewCustomer = {
  name: "",
  phone: "",
  phone_other: "",
  email: "",
  address: "",
  city: "",
  remarks: "",
};

interface NewCustomerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // The details to start from, when changing a new customer already on the order
  initial: NewCustomer | null;
  // Errors the server returned for the customer, keyed by field (name, phone, ...)
  serverErrors: Record<string, string>;
  onSave: (customer: NewCustomer) => void;
}

// Collects a new customer's details on the order page. Nothing is saved here: the customer is
// sent with the order and only created when the order is saved.
export default function NewCustomerDialog({ open, onOpenChange, initial, serverErrors, onSave }: NewCustomerDialogProps) {
  const [form, setForm] = useState<NewCustomer>(emptyNewCustomer);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setForm(initial ?? emptyNewCustomer);
    setErrors(serverErrors);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const validate = () => {
    const next: Record<string, string> = {};
    if (!form.name.trim()) next.name = "The name is required.";
    if (!form.phone.trim()) next.phone = "The phone number is required.";
    return next;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // The dialog is portalled, but React still bubbles submit to the order form
    e.stopPropagation();

    const validation = validate();
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;

    onSave({
      name: form.name.trim(),
      phone: form.phone.trim(),
      phone_other: form.phone_other.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
      city: form.city.trim(),
      remarks: form.remarks.trim(),
    });
    onOpenChange(false);
  };

  const errorClass = (key: string) => (errors[key] ? "border-red-500 focus-visible:ring-red-500" : "");
  const fieldError = (key: string) => errors[key] && <p className="text-xs text-destructive">{errors[key]}</p>;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New Customer</DialogTitle>
          <DialogDescription>The customer is saved together with the order.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="new-customer-name">Name <span className="text-red-500">*</span></Label>
              <Input
                id="new-customer-name"
                autoFocus
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={errorClass("name")}
              />
              {fieldError("name")}
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-customer-phone">Phone <span className="text-red-500">*</span></Label>
              <Input
                id="new-customer-phone"
                placeholder="0771234567"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className={errorClass("phone")}
              />
              {fieldError("phone")}
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-customer-phone-other">Other Phone</Label>
              <Input
                id="new-customer-phone-other"
                value={form.phone_other}
                onChange={(e) => setForm({ ...form, phone_other: e.target.value })}
                className={errorClass("phone_other")}
              />
              {fieldError("phone_other")}
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="new-customer-email">Email</Label>
              <Input
                id="new-customer-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={errorClass("email")}
              />
              {fieldError("email")}
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="new-customer-address">Address</Label>
              <Textarea
                id="new-customer-address"
                rows={2}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className={errorClass("address")}
              />
              {fieldError("address")}
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-customer-city">City</Label>
              <CityInput
                id="new-customer-city"
                value={form.city}
                onChange={(city) => setForm({ ...form, city })}
                className={errorClass("city")}
              />
              {fieldError("city")}
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="new-customer-remarks">Remarks</Label>
              <Textarea
                id="new-customer-remarks"
                rows={2}
                value={form.remarks}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                className={errorClass("remarks")}
              />
              {fieldError("remarks")}
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" className="shadow-[var(--shadow-elegant)]">
              {initial ? "Update Customer" : "Add Customer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
