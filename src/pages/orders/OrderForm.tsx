import { Fragment, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import CityInput from "@/components/CityInput";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Building2, Calculator, FileText, Loader2, Package, Pencil, Store, Trash2, Truck, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import PermissionGuard from "@/components/PermissionGuard";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import { ProductVariant, formatMoney, formatQty, selectClass, variantTitle } from "@/pages/catalogue/catalogue";
import SearchPicker from "./SearchPicker";
import ProductBrowsePicker from "./ProductBrowsePicker";
import DiscountInput from "./DiscountInput";
import {
  ITEM_PICK_MODES,
  ITEM_PICK_MODE_KEY,
  ItemPickMode,
  discountAmount,
  discountError,
  round2,
  savedItemPickMode,
  toNumber,
} from "./formHelpers";
import NewCustomerDialog from "./NewCustomerDialog";
import { usePermission } from "@/hooks/usePermission";
import ItemCustomizations, { AddCustomizationButton } from "@/pages/customizations/ItemCustomizations";
import {
  CustomizationRow,
  customizationPayload,
  customizationRowFor,
  customizationRowsFrom,
  customizationsTotal,
  useCustomizations,
} from "@/pages/customizations/customizations";
import CourierFeeDialog from "./CourierFeeDialog";
import OrderAttachments, { PendingArtworks } from "./OrderAttachments";
import { uploadOrderAttachments } from "./orderAttachments";
import { Quotation, canConvertQuotation } from "@/pages/quotations/quotations";
import {
  CustomerSummary,
  DELIVERY_METHOD_FARDAR,
  DELIVERY_METHOD_PICKUP,
  DeliveryOption,
  DISCOUNT_TYPE_AMOUNT,
  courierFee,
  DISCOUNT_TYPE_PERCENTAGE,
  EDITABLE_STATUSES,
  NewCustomer,
  Order,
  OrderAttachment,
  PAYMENT_METHOD_COD,
  PAYMENT_METHODS,
  PAYMENT_REFERENCE_HINTS,
  PAYMENT_TYPES,
  PAYMENT_TYPE_CASH,
  PRICE_TYPE_RETAIL,
  PRICE_TYPE_WHOLESALE,
  PRICE_TYPES,
  STATUS_CONFIRMED,
  STATUS_PENDING,
  STOCK_HOLDING_STATUSES,
  itemTitle,
} from "./orders";

interface ItemRow {
  key: string;
  id: number | null;
  product_variant_id: number;
  title: string;
  sku: string;
  image_url: string | null;
  unit: string;
  // Stock the row can draw on: current stock, plus what this order already holds
  available: number;
  // Made in-house, so it can be ordered before it's in stock (made to order)
  manufactured: boolean;
  selling_price: string | null;
  wholesale_price: string | null;
  price_type: number;
  unit_price: string;
  quantity: string;
  discount_type: number;
  discount_value: string;
  remarks: string;
  // Printing, branding and extras added to this line
  customizations: CustomizationRow[];
}

interface OrderForm {
  customer: CustomerSummary | null;
  recipient_name: string;
  recipient_phone: string;
  recipient_phone_other: string;
  delivery_method: number;
  delivery_address: string;
  city: string;
  delivery_date: string;
  payment_method: string;
  discount_type: number;
  discount_value: string;
  delivery_fee: string;
  package_weight: string;
  paid_amount: string;
  advance_payment_method: string;
  advance_reference: string;
  remarks: string;
  status: string;
}

// Most parcels are up to 1 kg, so a courier order starts there
const DEFAULT_PACKAGE_WEIGHT = 1;

const emptyForm: OrderForm = {
  customer: null,
  recipient_name: "",
  recipient_phone: "",
  recipient_phone_other: "",
  delivery_method: DELIVERY_METHOD_FARDAR,
  delivery_address: "",
  city: "",
  delivery_date: "",
  payment_method: String(PAYMENT_METHOD_COD),
  discount_type: DISCOUNT_TYPE_AMOUNT,
  discount_value: "",
  delivery_fee: "",
  package_weight: String(DEFAULT_PACKAGE_WEIGHT),
  paid_amount: "",
  advance_payment_method: String(PAYMENT_TYPE_CASH),
  advance_reference: "",
  remarks: "",
  status: String(STATUS_CONFIRMED),
};

// Create and edit page for an order: /orders/create and /orders/:orderId/edit
export default function OrderForm() {
  const params = useParams();
  const orderId = params.orderId ? Number(params.orderId) : null;
  const [searchParams] = useSearchParams();
  // /orders/create?quotation=ID fills a new order from that quotation
  const fromQuotationId = !orderId && searchParams.get("quotation") ? Number(searchParams.get("quotation")) : null;
  const navigate = useNavigate();
  const { user: authUser } = useAuth();
  const tenantId = getEffectiveTenantId(authUser);
  const backToList = () => navigate("/orders");

  const [form, setForm] = useState<OrderForm>(emptyForm);
  const [rows, setRows] = useState<ItemRow[]>([]);
  const [orderStatus, setOrderStatus] = useState<number | null>(null);
  // The quotation this new order is made from; saving the order marks it converted
  const [quotation, setQuotation] = useState<Pick<Quotation, "id" | "code"> | null>(null);
  // What is already paid on an order being edited; its payments are managed from the order details
  const [paidSoFar, setPaidSoFar] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  // Artworks: files picked on a new order are uploaded once it is saved; an edited order manages
  // its saved files directly
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [attachments, setAttachments] = useState<OrderAttachment[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);

  const [isNewCustomerOpen, setIsNewCustomerOpen] = useState(false);
  const [itemPickMode, setItemPickMode] = useState<ItemPickMode>(savedItemPickMode);
  // A customer added in the modal; it is only created when the order is saved
  const [newCustomer, setNewCustomer] = useState<NewCustomer | null>(null);
  // Fardar Express and store pickup, with Fardar's fee rates
  const [deliveryOptions, setDeliveryOptions] = useState<DeliveryOption[]>([]);
  const [isCourierFeeOpen, setIsCourierFeeOpen] = useState(false);
  const canCustomize = usePermission("view customization");
  const { customizations } = useCustomizations(Boolean(tenantId) && canCustomize);

  useEffect(() => {
    if (!tenantId) return;
    api
      .get("/orders/delivery-options")
      .then((res) => setDeliveryOptions(res.data?.data || []))
      .catch((err) => {
        console.error("Failed to load delivery options", err);
        toast.error(errorMessage(err, "Failed to load delivery options"));
      });
  }, [tenantId]);

  // A new courier order starts with the fee for the default weight, once the rates are in
  useEffect(() => {
    if (orderId) return;
    setForm((f) => withCourierFee(f));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deliveryOptions, orderId]);

  useEffect(() => {
    if (!tenantId) return;
    setErrors({});
    setNewCustomer(null);

    if (!orderId) {
      setForm(emptyForm);
      setRows([]);
      setOrderStatus(null);
      setPaidSoFar(0);
      setQuotation(null);
      setPendingFiles([]);
      if (fromQuotationId) loadQuotation(fromQuotationId);
      return;
    }

    setLoading(true);
    api
      .get(`/orders/${orderId}`)
      .then((res) => {
        const order: Order = res.data?.data;
        if (!EDITABLE_STATUSES.includes(order.status)) {
          toast.error(`A ${order.status_label.toLowerCase()} order can't be edited.`);
          backToList();
          return;
        }
        if (order.courier_waybill) {
          toast.error(`This order is booked with ${order.delivery_method_label} (waybill ${order.courier_waybill}), so it can't be edited.`);
          backToList();
          return;
        }
        const holdsStock = STOCK_HOLDING_STATUSES.includes(order.status);
        setOrderStatus(order.status);
        setPaidSoFar(Number(order.paid_amount) || 0);
        setAttachments(order.attachments || []);
        setForm({
          customer: order.customer ?? null,
          recipient_name: order.recipient_name,
          recipient_phone: order.recipient_phone,
          recipient_phone_other: order.recipient_phone_other || "",
          delivery_method: order.delivery_method,
          delivery_address: order.delivery_address || "",
          city: order.city || "",
          delivery_date: order.delivery_date || "",
          payment_method: String(order.payment_method),
          discount_type: order.discount_type,
          discount_value: Number(order.discount_value) ? String(Number(order.discount_value)) : "",
          delivery_fee: Number(order.delivery_fee) ? String(Number(order.delivery_fee)) : "",
          package_weight: order.package_weight ? String(Number(order.package_weight)) : "",
          paid_amount: "",
          advance_payment_method: String(PAYMENT_TYPE_CASH),
          advance_reference: "",
          remarks: order.remarks || "",
          status: String(order.status),
        });
        setRows((order.items || []).map((item) => ({
          key: `item-${item.id}`,
          id: item.id,
          product_variant_id: item.product_variant_id,
          title: itemTitle(item),
          sku: item.sku,
          image_url: item.product_variant?.image_url ?? null,
          unit: "",
          available: Number(item.product_variant?.stock_quantity ?? 0) + (holdsStock ? Number(item.quantity) : 0),
          manufactured: Boolean(item.product_variant?.product?.is_manufacturable),
          selling_price: item.product_variant?.selling_price ?? null,
          wholesale_price: item.product_variant?.wholesale_price ?? null,
          price_type: item.price_type,
          unit_price: String(Number(item.unit_price)),
          quantity: String(Number(item.quantity)),
          discount_type: item.discount_type,
          discount_value: Number(item.discount_value) ? String(Number(item.discount_value)) : "",
          remarks: item.remarks || "",
          customizations: customizationRowsFrom(item.customizations, true),
        })));
      })
      .catch((err) => {
        console.error("Failed to load order", err);
        toast.error(errorMessage(err, "Failed to load order"));
        backToList();
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, tenantId, fromQuotationId]);

  // Fills the new order with the quotation's customer, items, prices, discount and delivery fee
  const loadQuotation = (id: number) => {
    setLoading(true);
    api
      .get(`/quotations/${id}`)
      .then((res) => {
        const source: Quotation = res.data?.data;
        if (!canConvertQuotation(source)) {
          toast.error(`Quotation ${source.code} is ${source.status_label.toLowerCase()}, so it can't be converted.`);
          navigate("/quotations");
          return;
        }
        const customer = source.customer ?? null;
        setQuotation({ id: source.id, code: source.code });
        setForm(withCourierFee({
          ...emptyForm,
          customer,
          recipient_name: customer?.name ?? "",
          recipient_phone: customer?.phone ?? "",
          recipient_phone_other: customer?.phone_other ?? "",
          delivery_address: customer?.address ?? "",
          city: customer?.city ?? "",
          discount_type: source.discount_type,
          discount_value: Number(source.discount_value) ? String(Number(source.discount_value)) : "",
          delivery_fee: Number(source.delivery_fee) ? String(Number(source.delivery_fee)) : "",
        }));
        setRows((source.items || []).map((item) => ({
          key: `quotation-item-${item.id}`,
          id: null,
          product_variant_id: item.product_variant_id,
          title: item.variant_name ? `${item.product_name} - ${item.variant_name}` : item.product_name,
          sku: item.sku,
          image_url: item.product_variant?.image_url ?? null,
          unit: "",
          available: Number(item.product_variant?.stock_quantity ?? 0),
          manufactured: Boolean(item.product_variant?.product?.is_manufacturable),
          selling_price: item.product_variant?.selling_price ?? null,
          wholesale_price: item.product_variant?.wholesale_price ?? null,
          price_type: item.price_type,
          unit_price: String(Number(item.unit_price)),
          quantity: String(Number(item.quantity)),
          discount_type: item.discount_type,
          discount_value: Number(item.discount_value) ? String(Number(item.discount_value)) : "",
          remarks: item.remarks || "",
          // Copied as new lines of the order
          customizations: customizationRowsFrom(item.customizations, false),
        })));
      })
      .catch((err) => {
        console.error("Failed to load quotation", err);
        toast.error(errorMessage(err, "Failed to load the quotation"));
        navigate("/quotations");
      })
      .finally(() => setLoading(false));
  };

  const searchCustomers = async (term: string): Promise<CustomerSummary[]> => {
    const res = await api.get("/customers", { params: { search: term || undefined, is_active: 1, per_page: 10 } });
    return res.data?.data?.data || [];
  };

  const searchVariants = async (term: string): Promise<ProductVariant[]> => {
    const res = await api.get("/product-variants", { params: { search: term || undefined, is_active: 1, per_page: 10 } });
    return res.data?.data?.data || [];
  };

  const clearCustomerErrors = () => {
    setErrors((e) => {
      const next = { ...e };
      ["customer_id", "recipient_name", "recipient_phone", "delivery_address"].forEach((key) => delete next[key]);
      Object.keys(next).filter((key) => key.startsWith("customer.")).forEach((key) => delete next[key]);
      return next;
    });
  };

  const selectNewCustomer = (customer: NewCustomer) => {
    setNewCustomer(customer);
    setForm((f) => ({
      ...f,
      customer: null,
      recipient_name: customer.name,
      recipient_phone: customer.phone,
      recipient_phone_other: customer.phone_other,
      delivery_address: customer.address,
      city: customer.city,
    }));
    clearCustomerErrors();
  };

  const selectCustomer = (customer: CustomerSummary) => {
    setNewCustomer(null);
    setForm((f) => ({
      ...f,
      customer,
      recipient_name: customer.name,
      recipient_phone: customer.phone || "",
      recipient_phone_other: customer.phone_other || "",
      delivery_address: customer.address || "",
      city: customer.city || "",
    }));
    clearCustomerErrors();
  };

  const addVariant = (variant: ProductVariant) => {
    setRows((current) => [
      ...current,
      {
        key: `variant-${variant.id}-${Date.now()}`,
        id: null,
        product_variant_id: variant.id,
        title: variantTitle(variant),
        sku: variant.sku,
        image_url: variant.image_url,
        unit: variant.product?.unit || "",
        available: Number(variant.stock_quantity),
        manufactured: Boolean(variant.product?.is_manufacturable),
        selling_price: variant.selling_price,
        wholesale_price: variant.wholesale_price,
        price_type: PRICE_TYPE_RETAIL,
        unit_price: variant.selling_price !== null ? String(Number(variant.selling_price)) : "",
        quantity: "1",
        discount_type: DISCOUNT_TYPE_AMOUNT,
        discount_value: "",
        remarks: "",
        customizations: [],
      },
    ]);
    setErrors((e) => {
      const next = { ...e };
      delete next.order_items;
      return next;
    });
  };

  const updateRow = (key: string, changes: Partial<ItemRow>) => {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...changes } : row)));
  };

  const changePriceType = (row: ItemRow, priceType: number) => {
    const price = priceType === PRICE_TYPE_WHOLESALE ? row.wholesale_price : row.selling_price;
    updateRow(row.key, {
      price_type: priceType,
      unit_price: price !== null ? String(Number(price)) : row.unit_price,
    });
  };

  const removeRow = (key: string) => {
    setRows((current) => current.filter((row) => row.key !== key));
    // Row errors are keyed by position, so they no longer line up
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith("order_items."))));
  };

  // Out-of-stock variants can't be added, unless they're made in-house (made to order); nor can
  // one already on the order
  const unavailableReason = (variant: ProductVariant) => {
    if (rows.some((row) => row.product_variant_id === variant.id)) return "Already added";
    if (Number(variant.stock_quantity) <= 0 && !variant.product?.is_manufacturable) return "Out of stock";
    return null;
  };

  const changeItemPickMode = (mode: ItemPickMode) => {
    setItemPickMode(mode);
    try {
      localStorage.setItem(ITEM_PICK_MODE_KEY, mode);
    } catch {
      // Not remembered when storage is unavailable
    }
  };

  // Fills an empty courier delivery fee from the package weight (1 kg when none is set)
  const withCourierFee = (f: OrderForm): OrderForm => {
    const option = deliveryOptions.find((o) => o.value === f.delivery_method && o.is_courier);
    if (!option || option.first_kg_fee === undefined || option.additional_kg_fee === undefined) return f;
    if (f.delivery_fee.trim() !== "") return f;
    const weight = toNumber(f.package_weight) || DEFAULT_PACKAGE_WEIGHT;
    return {
      ...f,
      package_weight: String(weight),
      delivery_fee: String(courierFee(weight, option.first_kg_fee, option.additional_kg_fee)),
    };
  };

  const changeDeliveryMethod = (deliveryMethod: number) => {
    setForm((f) => {
      if (deliveryMethod === DELIVERY_METHOD_PICKUP) return { ...f, delivery_method: deliveryMethod, delivery_fee: "" };
      return withCourierFee({ ...f, delivery_method: deliveryMethod });
    });
    setErrors((e) => {
      const next = { ...e };
      ["delivery_address", "city", "package_weight", "delivery_method"].forEach((key) => delete next[key]);
      return next;
    });
  };

  const isCod = Number(form.payment_method) === PAYMENT_METHOD_COD;
  // The product and its customizations; the line discount is taken from both, as on the backend
  const lineGross = (row: ItemRow) =>
    round2(toNumber(row.unit_price) * toNumber(row.quantity) + customizationsTotal(row.customizations, toNumber(row.quantity)));
  const lineDiscount = (row: ItemRow) => discountAmount(row.discount_type, row.discount_value, lineGross(row));
  const lineTotal = (row: ItemRow) => round2(lineGross(row) - lineDiscount(row));
  const subtotal = round2(rows.reduce((sum, row) => sum + lineTotal(row), 0));
  const discount = discountAmount(form.discount_type, form.discount_value, subtotal);
  const isPickup = form.delivery_method === DELIVERY_METHOD_PICKUP;
  const courier = deliveryOptions.find((option) => option.value === form.delivery_method && option.is_courier);
  const hasCourierRates = courier?.first_kg_fee !== undefined && courier?.additional_kg_fee !== undefined;
  const packageWeight = toNumber(form.package_weight);
  const deliveryFee = isPickup ? 0 : toNumber(form.delivery_fee);
  const total = round2(subtotal - discount + deliveryFee);
  const paid = orderId ? paidSoFar : toNumber(form.paid_amount);
  const balance = round2(total - paid);
  const codAmount = isCod ? balance : 0;
  const deductsStock = orderId
    ? orderStatus !== null && STOCK_HOLDING_STATUSES.includes(orderStatus)
    : Number(form.status) === STATUS_CONFIRMED;

  // Confirming takes the items out of stock, so a made-to-order item short of stock means the
  // order has to wait as Pending until its production is completed
  const shortRows = deductsStock ? rows.filter((row) => toNumber(row.quantity) > row.available) : [];
  const shortManufactured = shortRows.filter((row) => row.manufactured);

  const validate = () => {
    const next: Record<string, string> = {};
    if (!form.customer && !newCustomer) next.customer_id = "Select or add a customer.";
    if (!form.recipient_name.trim()) next.recipient_name = "The recipient name is required.";
    if (!form.recipient_phone.trim()) next.recipient_phone = "The phone number is required.";
    if (!isPickup && !form.delivery_address.trim()) next.delivery_address = "The delivery address is required for courier orders.";
    if (!isPickup && !form.city.trim()) next.city = "The city is required for courier orders.";
    if (!isPickup && form.delivery_fee.trim() === "") next.delivery_fee = "Enter the delivery fee, or work it out from the weight.";
    if (!isPickup && toNumber(form.delivery_fee) < 0) next.delivery_fee = "The delivery fee can't be negative.";
    if (rows.length === 0) next.order_items = "Add at least one item.";
    rows.forEach((row, i) => {
      if (row.unit_price === "" || toNumber(row.unit_price) < 0) next[`order_items.${i}.unit_price`] = "Enter a price.";
      if (toNumber(row.quantity) <= 0) next[`order_items.${i}.quantity`] = "Enter a quantity.";
      const rowDiscountError = discountError(row.discount_type, row.discount_value, lineGross(row), "The discount can't be more than the line total.");
      if (rowDiscountError) next[`order_items.${i}.discount_value`] = rowDiscountError;
      row.customizations.forEach((line, j) => {
        if (!line.customization_id) next[`order_items.${i}.customizations.${j}.customization_id`] = "Select a customization.";
        if (line.unit_price === "" || toNumber(line.unit_price) < 0) next[`order_items.${i}.customizations.${j}.unit_price`] = "Enter a price.";
      });
    });
    const orderDiscountError = discountError(form.discount_type, form.discount_value, subtotal, "The discount can't be more than the items total.");
    if (orderDiscountError) next.discount_value = orderDiscountError;
    if (paid > total) {
      next.paid_amount = orderId
        ? `Rs. ${formatMoney(paid)} is already paid for this order, more than the new total. Delete a payment first.`
        : "The advance can't be more than the order total.";
    }
    return next;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validate();
    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      toast.error("Please fix the highlighted fields");
      return;
    }

    const payload: Record<string, unknown> = {
      ...(newCustomer
        ? {
          customer: {
            name: newCustomer.name,
            phone: newCustomer.phone,
            phone_other: newCustomer.phone_other || null,
            email: newCustomer.email || null,
            address: newCustomer.address || null,
            city: newCustomer.city || null,
            remarks: newCustomer.remarks || null,
          },
        }
        : { customer_id: form.customer?.id }),
      recipient_name: form.recipient_name.trim(),
      recipient_phone: form.recipient_phone.trim(),
      recipient_phone_other: form.recipient_phone_other.trim() || null,
      delivery_method: form.delivery_method,
      delivery_address: form.delivery_address.trim() || null,
      package_weight: !isPickup && packageWeight > 0 ? packageWeight : null,
      city: form.city.trim() || null,
      delivery_date: form.delivery_date || null,
      payment_method: Number(form.payment_method),
      discount_type: form.discount_type,
      discount_value: toNumber(form.discount_value),
      delivery_fee: deliveryFee,
      ...(orderId
        ? {}
        : {
          paid_amount: toNumber(form.paid_amount),
          advance_payment_method: toNumber(form.paid_amount) > 0 ? Number(form.advance_payment_method) : null,
          advance_reference: toNumber(form.paid_amount) > 0 ? form.advance_reference.trim() || null : null,
        }),
      remarks: form.remarks.trim() || null,
      order_items: rows.map((row) => ({
        ...(row.id ? { id: row.id } : {}),
        product_variant_id: row.product_variant_id,
        price_type: row.price_type,
        unit_price: toNumber(row.unit_price),
        quantity: toNumber(row.quantity),
        discount_type: row.discount_type,
        discount_value: toNumber(row.discount_value),
        remarks: row.remarks.trim() || null,
        customizations: customizationPayload(row.customizations),
      })),
    };
    if (!orderId) payload.status = Number(form.status);
    if (!orderId && quotation) payload.quotation_id = quotation.id;

    try {
      setSubmitLoading(true);
      if (orderId) {
        await api.put(`/orders/${orderId}`, payload);
      } else {
        const res = await api.post("/orders", payload);
        const newOrder: Order = res.data?.data;
        if (pendingFiles.length > 0) {
          setUploadingFiles(true);
          const result = await uploadOrderAttachments(newOrder.id, pendingFiles);
          setUploadingFiles(false);
          // The order is saved; failed files can be added again from its details
          if (result.failed.length > 0) {
            toast.error(
              `Order ${newOrder.code} was saved, but ${result.failed.map((failure) => failure.name).join(", ")} `
              + `couldn't be uploaded (${result.failed[0].message}). Add them from the order details.`
            );
          }
        }
      }
      toast.success(orderId
        ? "Order updated successfully"
        : quotation ? `Order created from quotation ${quotation.code}` : "Order created successfully");
      backToList();
    } catch (err) {
      console.error("Failed to save order", err);
      const serverErrors = fieldErrors(err);
      setErrors(serverErrors);
      // Problems with the new customer are fixed in its modal
      if (newCustomer && Object.keys(serverErrors).some((key) => key.startsWith("customer."))) {
        setIsNewCustomerOpen(true);
      }
      toast.error(Object.values(serverErrors)[0] || errorMessage(err, "Failed to save order"));
    } finally {
      setSubmitLoading(false);
      setUploadingFiles(false);
    }
  };

  const reloadAttachments = async () => {
    if (!orderId) return;
    try {
      const res = await api.get(`/orders/${orderId}`);
      setAttachments(res.data?.data?.attachments || []);
    } catch (err) {
      console.error("Failed to reload the files", err);
    }
  };

  const errorClass = (key: string) => (errors[key] ? "border-red-500 focus-visible:ring-red-500" : "");
  const fieldError = (key: string) => errors[key] && <p className="text-xs text-destructive">{errors[key]}</p>;

  const header = (
    <div className="flex items-center gap-4">
      <Button variant="ghost" size="icon" onClick={backToList} title="Back to orders">
        <ArrowLeft className="h-4 w-4" />
      </Button>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{orderId ? "Edit Order" : "New Order"}</h1>
        <p className="text-sm text-muted-foreground">
          {orderId ? "Change the items, delivery or payment details." : "Pick a customer, add the items and set how they'll pay."}
        </p>
      </div>
    </div>
  );

  const quotationBanner = quotation && (
    <div className="flex items-start gap-3 rounded-lg border border-purple-200 bg-purple-50 px-4 py-3 text-sm text-purple-900 dark:border-purple-800 dark:bg-purple-900/20 dark:text-purple-200">
      <FileText className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <p className="font-medium">Converting quotation {quotation.code}</p>
        <p className="text-xs opacity-80">
          The customer, items and prices come from the quotation. Check the delivery and payment details,
          then create the order. The quotation is marked converted when the order is saved.
        </p>
      </div>
    </div>
  );

  if (!tenantId) {
    return (
      <div className="space-y-6">
        {header}
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-12 text-center text-muted-foreground">
          <Building2 className="h-8 w-8" />
          <p>Select a tenant from the header to take orders.</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}
      {quotationBanner}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Customer */}
        <Card className="space-y-3 p-6 shadow-[var(--shadow-soft)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Customer <span className="text-red-500">*</span></h3>
            {!newCustomer && (
              <PermissionGuard requires="create customer">
                <Button type="button" variant="outline" size="sm" onClick={() => setIsNewCustomerOpen(true)}>
                  <UserPlus className="mr-1.5 h-4 w-4" /> New Customer
                </Button>
              </PermissionGuard>
            )}
          </div>

          {newCustomer ? (
            <div className="flex items-center justify-between gap-3 rounded-md bg-muted/30 px-3 py-2">
              <div className="text-sm">
                <span className="font-medium">{newCustomer.name}</span>
                <span className="ml-2 inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                  New
                </span>
                <span className="ml-2 text-muted-foreground">{newCustomer.phone}</span>
                <span className="ml-2 text-xs text-muted-foreground">Saved with the order</span>
                {Object.keys(errors).some((key) => key.startsWith("customer.")) && (
                  <p className="text-xs text-destructive">Some of the customer's details need fixing.</p>
                )}
              </div>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  title="Edit customer details"
                  onClick={() => setIsNewCustomerOpen(true)}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  title="Remove customer"
                  onClick={() => setNewCustomer(null)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ) : form.customer ? (
            <div className="flex items-center justify-between gap-3 rounded-md bg-muted/30 px-3 py-2">
              <div className="text-sm">
                <span className="font-medium">{form.customer.name}</span>
                <span className="ml-2 font-mono text-xs text-muted-foreground">{form.customer.code}</span>
                {form.customer.phone && <span className="ml-2 text-muted-foreground">{form.customer.phone}</span>}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                title="Change customer"
                onClick={() => setForm({ ...form, customer: null })}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <SearchPicker<CustomerSummary>
              id="order-customer"
              placeholder="Search customers by name, code or phone..."
              search={searchCustomers}
              itemKey={(customer) => customer.id}
              onSelect={selectCustomer}
              emptyText="No customers found. Add a new one."
              renderItem={(customer) => (
                <div className="flex items-center justify-between gap-3">
                  <span>
                    <span className="font-medium">{customer.name}</span>
                    <span className="ml-2 font-mono text-xs text-muted-foreground">{customer.code}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">{customer.phone}</span>
                </div>
              )}
            />
          )}
          {fieldError("customer_id")}

          {/* Delivery details */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
            <div className="space-y-2 md:col-span-3">
              <Label>Delivery Method <span className="text-red-500">*</span></Label>
              <div role="radiogroup" aria-label="Delivery method" className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:max-w-xl">
                {[
                  {
                    value: DELIVERY_METHOD_FARDAR,
                    label: deliveryOptions.find((option) => option.value === DELIVERY_METHOD_FARDAR)?.label || "Fardar Express",
                    hint: "Sent by courier to the address",
                    icon: Truck,
                  },
                  {
                    value: DELIVERY_METHOD_PICKUP,
                    label: deliveryOptions.find((option) => option.value === DELIVERY_METHOD_PICKUP)?.label || "Store Pickup",
                    hint: "The customer collects it from the shop",
                    icon: Store,
                  },
                ].map((method) => {
                  const active = form.delivery_method === method.value;
                  return (
                    <button
                      key={method.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => changeDeliveryMethod(method.value)}
                      className={`flex items-center gap-3 rounded-md border px-3 py-2 text-left transition-colors ${
                        active ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-input hover:bg-muted/50"
                      }`}
                    >
                      <method.icon className={`h-5 w-5 shrink-0 ${active ? "text-primary" : "text-muted-foreground"}`} />
                      <span>
                        <span className="block text-sm font-medium">{method.label}</span>
                        <span className="block text-xs text-muted-foreground">{method.hint}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              {fieldError("delivery_method")}
            </div>
            <div className="space-y-2">
              <Label htmlFor="recipient-name">Recipient Name <span className="text-red-500">*</span></Label>
              <Input
                id="recipient-name"
                value={form.recipient_name}
                onChange={(e) => setForm({ ...form, recipient_name: e.target.value })}
                className={errorClass("recipient_name")}
              />
              {fieldError("recipient_name")}
            </div>
            <div className="space-y-2">
              <Label htmlFor="recipient-phone">Phone <span className="text-red-500">*</span></Label>
              <Input
                id="recipient-phone"
                placeholder="0771234567"
                value={form.recipient_phone}
                onChange={(e) => setForm({ ...form, recipient_phone: e.target.value })}
                className={errorClass("recipient_phone")}
              />
              {fieldError("recipient_phone")}
            </div>
            <div className="space-y-2">
              <Label htmlFor="recipient-phone-other">Other Phone</Label>
              <Input
                id="recipient-phone-other"
                value={form.recipient_phone_other}
                onChange={(e) => setForm({ ...form, recipient_phone_other: e.target.value })}
                className={errorClass("recipient_phone_other")}
              />
              {fieldError("recipient_phone_other")}
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="delivery-address">
                Delivery Address {!isPickup && <span className="text-red-500">*</span>}
              </Label>
              <Textarea
                id="delivery-address"
                rows={2}
                value={form.delivery_address}
                onChange={(e) => setForm({ ...form, delivery_address: e.target.value })}
                className={errorClass("delivery_address")}
              />
              {fieldError("delivery_address")}
            </div>
            <div className="space-y-2">
              <Label htmlFor="city">City {!isPickup && <span className="text-red-500">*</span>}</Label>
              <CityInput
                id="city"
                value={form.city}
                onChange={(city) => setForm({ ...form, city })}
                className={errorClass("city")}
              />
              {fieldError("city")}
            </div>
            <div className="space-y-2">
              <Label htmlFor="delivery-date">{isPickup ? "Collect On" : "Deliver On"}</Label>
              <Input
                id="delivery-date"
                type="date"
                value={form.delivery_date}
                onChange={(e) => setForm({ ...form, delivery_date: e.target.value })}
                className={errorClass("delivery_date")}
              />
              <p className="text-xs text-muted-foreground">
                {isPickup ? "When the customer will come to collect it." : "For orders that must arrive on a set day."}
              </p>
              {fieldError("delivery_date")}
            </div>
          </div>
        </Card>

        {/* Items */}
        <Card className="space-y-3 p-6 shadow-[var(--shadow-soft)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold">Items <span className="text-red-500">*</span></h3>
            <div
              role="radiogroup"
              aria-label="How to add items"
              className="inline-flex h-8 items-center rounded-md border border-input bg-muted p-0.5"
            >
              {ITEM_PICK_MODES.map((mode) => {
                const active = itemPickMode === mode.value;
                return (
                  <button
                    key={mode.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    title={mode.title}
                    onClick={() => changeItemPickMode(mode.value)}
                    className={`h-full rounded px-2.5 text-xs font-semibold transition-colors ${
                      active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="max-w-2xl">
            {itemPickMode === "browse" ? (
              <ProductBrowsePicker unavailableReason={unavailableReason} onSelect={addVariant} />
            ) : (
              <SearchPicker<ProductVariant>
                id="order-item-search"
                placeholder="Add a product by name, code or SKU..."
                search={searchVariants}
                itemKey={(variant) => variant.id}
                onSelect={addVariant}
                isDisabled={(variant) => unavailableReason(variant) !== null}
                emptyText="No active products found."
                renderItem={(variant) => (
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-muted/40">
                      {variant.image_url ? (
                        <img src={variant.image_url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <Package className="h-3.5 w-3.5 text-muted-foreground" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{variantTitle(variant)}</div>
                      <div className="text-xs text-muted-foreground">
                        <span className="font-mono">{variant.sku}</span> · {formatMoney(variant.selling_price)} ·{" "}
                        {Number(variant.stock_quantity) <= 0 ? (
                          variant.product?.is_manufacturable ? (
                            <span className="font-medium text-amber-600 dark:text-amber-400">Out of stock · Made to order</span>
                          ) : (
                            <span className="font-medium text-red-600 dark:text-red-400">Out of stock</span>
                          )
                        ) : (
                          <span>{formatQty(variant.stock_quantity)} in stock</span>
                        )}
                        {rows.some((row) => row.product_variant_id === variant.id) && <span> · Already added</span>}
                      </div>
                    </div>
                  </div>
                )}
              />
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">PRODUCT</th>
                  <th className="px-3 py-2 font-medium w-[130px]">PRICE TYPE</th>
                  <th className="px-3 py-2 font-medium w-[130px]">UNIT PRICE</th>
                  <th className="px-3 py-2 font-medium w-[110px]">QTY</th>
                  <th className="px-3 py-2 font-medium w-[170px]">DISCOUNT</th>
                  <th className="px-3 py-2 font-medium w-[200px]">REMARKS</th>
                  <th className="px-3 py-2 font-medium text-right w-[120px]">TOTAL</th>
                  <th className="px-3 py-2 w-[44px]"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className={`px-3 py-8 text-center ${errors.order_items ? "text-destructive" : "text-muted-foreground"}`}>
                      {errors.order_items || "Search above to add products to the order."}
                    </td>
                  </tr>
                ) : (
                  rows.map((row, index) => {
                    const quantity = toNumber(row.quantity);
                    const shortOfStock = deductsStock && quantity > row.available;
                    return (
                      <Fragment key={row.key}>
                      <tr className="align-top">
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-muted/40">
                              {row.image_url ? (
                                <img src={row.image_url} alt="" className="h-full w-full object-cover" />
                              ) : (
                                <Package className="h-4 w-4 text-muted-foreground" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-medium">{row.title}</div>
                              <div className="text-xs text-muted-foreground">
                                <span className="font-mono">{row.sku}</span> · {formatQty(row.available)} available
                              </div>
                              {errors[`order_items.${index}.product_variant_id`] && (
                                <p className="text-xs text-destructive">{errors[`order_items.${index}.product_variant_id`]}</p>
                              )}
                              {canCustomize && row.customizations.length === 0 && (
                                <AddCustomizationButton
                                  disabled={!customizations.some((c) => c.is_active)}
                                  onClick={() => {
                                    const first = customizations.find((c) => c.is_active);
                                    if (first) updateRow(row.key, { customizations: [customizationRowFor(first)] });
                                  }}
                                />
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={row.price_type}
                            onChange={(e) => changePriceType(row, Number(e.target.value))}
                            className={`${selectClass} border-input h-9`}
                          >
                            {Object.entries(PRICE_TYPES).map(([value, label]) => (
                              <option
                                key={value}
                                value={value}
                                disabled={Number(value) === PRICE_TYPE_WHOLESALE && row.wholesale_price === null}
                              >
                                {label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            className={`h-9 ${errorClass(`order_items.${index}.unit_price`)}`}
                            value={row.unit_price}
                            onChange={(e) => updateRow(row.key, { unit_price: e.target.value })}
                          />
                          {fieldError(`order_items.${index}.unit_price`)}
                        </td>
                        <td className="px-3 py-2">
                          <Input
                            type="number"
                            min="0"
                            step="any"
                            className={`h-9 ${errorClass(`order_items.${index}.quantity`)}`}
                            value={row.quantity}
                            onChange={(e) => updateRow(row.key, { quantity: e.target.value })}
                          />
                          {errors[`order_items.${index}.quantity`] ? (
                            fieldError(`order_items.${index}.quantity`)
                          ) : shortOfStock && (
                            <p className="text-xs text-amber-600 dark:text-amber-400">Only {formatQty(row.available)} in stock</p>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <DiscountInput
                            discountType={row.discount_type}
                            discountValue={row.discount_value}
                            onChange={(changes) => updateRow(row.key, changes)}
                            size="sm"
                            invalid={!!errors[`order_items.${index}.discount_value`]}
                          />
                          {fieldError(`order_items.${index}.discount_value`)}
                        </td>
                        <td className="px-3 py-2">
                          <Input
                            className="h-9"
                            placeholder="e.g. name to print"
                            value={row.remarks}
                            onChange={(e) => updateRow(row.key, { remarks: e.target.value })}
                          />
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          <div className="font-medium leading-9">{formatMoney(lineTotal(row))}</div>
                          {lineDiscount(row) > 0 && (
                            <div className="text-xs text-muted-foreground line-through">{formatMoney(lineGross(row))}</div>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9 text-red-500 hover:text-red-600"
                            onClick={() => removeRow(row.key)}
                            title="Remove item"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                      <ItemCustomizations
                        rows={row.customizations}
                        itemQuantity={quantity}
                        customizations={customizations}
                        onChange={(lines) => updateRow(row.key, { customizations: lines })}
                        errorPrefix={`order_items.${index}.customizations`}
                        errors={errors}
                        colSpan={8}
                      />
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {rows.length > 0 && fieldError("order_items")}
        </Card>

        {/* Payment and summary */}
        <Card className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 shadow-[var(--shadow-soft)]">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              {/* What changes the total first, then how it's paid */}
              <div className="space-y-2">
                <Label htmlFor="discount">Order Discount</Label>
                <DiscountInput
                  id="discount"
                  discountType={form.discount_type}
                  discountValue={form.discount_value}
                  onChange={(changes) => setForm((f) => ({ ...f, ...changes }))}
                  invalid={!!errors.discount_value}
                />
                {fieldError("discount_value")}
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="delivery-fee">
                    Delivery Fee {!isPickup && <span className="text-red-500">*</span>}
                  </Label>
                  {!isPickup && hasCourierRates && (
                    <button
                      type="button"
                      onClick={() => setIsCourierFeeOpen(true)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      title="Work out the courier fee from the package weight"
                    >
                      <Calculator className="h-3.5 w-3.5" /> Calculate
                    </button>
                  )}
                </div>
                <Input
                  id="delivery-fee"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  disabled={isPickup}
                  value={isPickup ? "" : form.delivery_fee}
                  onChange={(e) => {
                    setForm({ ...form, delivery_fee: e.target.value });
                    if (errors.delivery_fee) setErrors((current) => ({ ...current, delivery_fee: "" }));
                  }}
                  className={errorClass("delivery_fee")}
                />
                {fieldError("delivery_fee") || (isPickup ? (
                  <p className="text-xs text-muted-foreground">No delivery fee for store pickup.</p>
                ) : packageWeight > 0 ? (
                  <p className="text-xs text-muted-foreground">Package weight: {packageWeight} kg</p>
                ) : null)}
              </div>
              <div className="space-y-2">
                <Label htmlFor="payment-method">Payment <span className="text-red-500">*</span></Label>
                <select
                  id="payment-method"
                  value={form.payment_method}
                  onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                  className={`${selectClass} border-input`}
                >
                  {Object.entries(PAYMENT_METHODS).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
              {orderId ? (
                <div className="space-y-2">
                  <Label>Paid So Far</Label>
                  <div className="flex h-10 items-center rounded-md border border-input bg-muted/40 px-3 text-sm">
                    Rs. {formatMoney(paidSoFar)}
                  </div>
                  {fieldError("paid_amount") || (
                    <p className="text-xs text-muted-foreground">Add or remove payments from the order details.</p>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="paid-amount">Advance Paid</Label>
                  <Input
                    id="paid-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={form.paid_amount}
                    onChange={(e) => setForm({ ...form, paid_amount: e.target.value })}
                    className={errorClass("paid_amount")}
                  />
                  {fieldError("paid_amount")}
                </div>
              )}
              {!orderId && toNumber(form.paid_amount) > 0 && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="advance-method">Advance Paid By <span className="text-red-500">*</span></Label>
                    <select
                      id="advance-method"
                      value={form.advance_payment_method}
                      onChange={(e) => setForm({ ...form, advance_payment_method: e.target.value })}
                      className={`${selectClass} ${errors.advance_payment_method ? "border-red-500" : "border-input"}`}
                    >
                      {Object.entries(PAYMENT_TYPES).map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                    {fieldError("advance_payment_method")}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="advance-reference">Reference</Label>
                    <Input
                      id="advance-reference"
                      maxLength={100}
                      placeholder={PAYMENT_REFERENCE_HINTS[Number(form.advance_payment_method)]}
                      value={form.advance_reference}
                      onChange={(e) => setForm({ ...form, advance_reference: e.target.value })}
                      className={errorClass("advance_reference")}
                    />
                    {fieldError("advance_reference")}
                  </div>
                </>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="order-remarks">Remarks</Label>
              <Textarea
                id="order-remarks"
                rows={2}
                placeholder="Gift wrap, card message, ..."
                value={form.remarks}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                className={errorClass("remarks")}
              />
            </div>

            {!orderId && (
              <div className="space-y-2">
                <Label htmlFor="order-status">Save As</Label>
                <select
                  id="order-status"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className={`${selectClass} border-input`}
                >
                  <option value={STATUS_CONFIRMED}>Confirmed - take items out of stock now</option>
                  <option value={STATUS_PENDING}>Pending - waiting for the customer to confirm</option>
                </select>
              </div>
            )}
          </div>

          <div className="rounded-lg border border-border bg-muted/20 p-4 text-sm space-y-2 h-fit">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Items total</span>
              <span>{formatMoney(subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                Discount{form.discount_type === DISCOUNT_TYPE_PERCENTAGE && toNumber(form.discount_value) > 0 ? ` (${toNumber(form.discount_value)}%)` : ""}
              </span>
              <span>{discount ? `- ${formatMoney(discount)}` : formatMoney(0)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Delivery fee</span>
              <span>{formatMoney(deliveryFee)}</span>
            </div>
            <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
              <span>Total</span>
              <span>{formatMoney(total)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Paid</span>
              <span>{formatMoney(paid)}</span>
            </div>
            {isCod ? (
              <div className="flex justify-between font-medium">
                <span>To collect on delivery</span>
                <span>{formatMoney(codAmount)}</span>
              </div>
            ) : (
              <div className="flex justify-between font-medium">
                <span>Balance due</span>
                <span>{formatMoney(Math.max(0, balance))}</span>
              </div>
            )}
          </div>
        </Card>

        {/* Customer artworks */}
        <Card className="p-6 shadow-[var(--shadow-soft)]">
          {orderId ? (
            <OrderAttachments orderId={orderId} attachments={attachments} onChanged={reloadAttachments} />
          ) : (
            <PendingArtworks files={pendingFiles} onChange={setPendingFiles} />
          )}
        </Card>

        {!orderId && shortManufactured.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
            <span>
              Not enough stock for {shortManufactured.map((row) => row.title).join(", ")}. Save the order as Pending,
              then create a production order from its details. It's confirmed automatically when production is completed.
            </span>
            <Button type="button" size="sm" variant="outline" onClick={() => setForm({ ...form, status: String(STATUS_PENDING) })}>
              Save as Pending
            </Button>
          </div>
        )}

        {errors.status && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{errors.status}</p>
        )}
        {errors.quotation_id && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{errors.quotation_id}</p>
        )}

        <div className="flex items-center justify-end gap-4">
          <Button type="button" variant="outline" onClick={backToList} disabled={submitLoading}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitLoading} className="shadow-[var(--shadow-elegant)]">
            {submitLoading ? (
              <>
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> {uploadingFiles ? "Uploading files..." : "Saving..."}
              </>
            ) : orderId ? (
              "Save Changes"
            ) : (
              "Create Order"
            )}
          </Button>
        </div>
      </form>

      {courier && hasCourierRates && (
        <CourierFeeDialog
          open={isCourierFeeOpen}
          onOpenChange={setIsCourierFeeOpen}
          courierName={courier.label}
          firstKgFee={courier.first_kg_fee!}
          additionalKgFee={courier.additional_kg_fee!}
          initialWeight={form.package_weight || String(DEFAULT_PACKAGE_WEIGHT)}
          onApply={(weight, fee) => {
            setForm((f) => ({ ...f, package_weight: String(weight), delivery_fee: String(fee) }));
            setErrors((current) => ({ ...current, delivery_fee: "" }));
          }}
        />
      )}

      <NewCustomerDialog
        open={isNewCustomerOpen}
        onOpenChange={setIsNewCustomerOpen}
        initial={newCustomer}
        serverErrors={Object.fromEntries(
          Object.entries(errors)
            .filter(([key]) => key.startsWith("customer."))
            .map(([key, message]) => [key.slice("customer.".length), message])
        )}
        onSave={selectNewCustomer}
      />
    </div>
  );
}
