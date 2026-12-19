import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/context/AuthContext";
import PwaUpdatePrompt from "@/components/PwaUpdatePrompt";
import AppLayout from "@/components/layout/AppLayout";
import ProtectedRoute from "@/components/ProtectedRoute";
import PermissionRoute from "@/components/PermissionRoute";
import Dashboard from "./pages/Dashboard.tsx";
import Settings from "./pages/settings/Settings.tsx";
import Login from "./pages/Login.tsx";
import NotFound from "./pages/NotFound.tsx";
import Users from "./pages/Users.tsx";
import Customers from "./pages/Customers.tsx";
import WhatsappInbox from "./pages/whatsapp/WhatsappInbox.tsx";
import Products from "./pages/catalogue/Products.tsx";
import ProductCategories from "./pages/catalogue/ProductCategories.tsx";
import Stock from "./pages/catalogue/Stock.tsx";
import Orders from "./pages/orders/Orders.tsx";
import OrderForm from "./pages/orders/OrderForm.tsx";
import Invoices from "./pages/invoices/Invoices.tsx";
import Quotations from "./pages/quotations/Quotations.tsx";
import QuotationForm from "./pages/quotations/QuotationForm.tsx";
import Suppliers from "./pages/purchases/Suppliers.tsx";
import Purchases from "./pages/purchases/Purchases.tsx";
import SupplierBills from "./pages/supplier-bills/SupplierBills.tsx";
import Expenses from "./pages/expenses/Expenses.tsx";
import Reports from "./pages/reports/Reports.tsx";
import PurchaseForm from "./pages/purchases/PurchaseForm.tsx";
import RawMaterials from "./pages/raw-materials/RawMaterials.tsx";
import Recipes from "./pages/recipes/Recipes.tsx";
import Customizations from "./pages/customizations/Customizations.tsx";
import ProductionOrders from "./pages/production/ProductionOrders.tsx";
import ProductionForm from "./pages/production/ProductionForm.tsx";
import Roles from "./pages/Roles.tsx";
import Permissions from "./pages/Permissions.tsx";
import ActivityLogs from "./pages/ActivityLogs.tsx";
import Profile from "./pages/Profile.tsx";
import ForgotPassword from "./pages/ForgotPassword.tsx";
import ResetPassword from "./pages/ResetPassword.tsx";
import Tenants from "./pages/admin/Tenants.tsx";
import TenantCreate from "./pages/admin/TenantCreate.tsx";
import TenantEdit from "./pages/admin/TenantEdit.tsx";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <PwaUpdatePrompt />
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            {/* Public */}
            <Route path="/login" element={<Login />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            {/* Protected — wrapped in AppLayout */}
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route element={<PermissionRoute requires="view dashboard" />}>
                  <Route path="/" element={<Dashboard />} />
                </Route>
                <Route element={<PermissionRoute requires="view customer" />}>
                  <Route path="/customers" element={<Customers />} />
                </Route>
                <Route element={<PermissionRoute requires="view whatsapp conversation" />}>
                  <Route path="/whatsapp" element={<WhatsappInbox />} />
                </Route>
                <Route element={<PermissionRoute requires="view order" />}>
                  <Route path="/orders" element={<Orders />} />
                </Route>
                <Route element={<PermissionRoute requires="create order" />}>
                  <Route path="/orders/create" element={<OrderForm />} />
                </Route>
                <Route element={<PermissionRoute requires="edit order" />}>
                  <Route path="/orders/:orderId/edit" element={<OrderForm />} />
                </Route>
                <Route element={<PermissionRoute requires="view quotation" />}>
                  <Route path="/quotations" element={<Quotations />} />
                </Route>
                <Route element={<PermissionRoute requires="create quotation" />}>
                  <Route path="/quotations/create" element={<QuotationForm />} />
                </Route>
                <Route element={<PermissionRoute requires="edit quotation" />}>
                  <Route path="/quotations/:quotationId/edit" element={<QuotationForm />} />
                </Route>
                <Route element={<PermissionRoute requires="view customization" />}>
                  <Route path="/customizations" element={<Customizations />} />
                </Route>
                <Route element={<PermissionRoute requires="view raw material" />}>
                  <Route path="/raw-materials" element={<RawMaterials />} />
                </Route>
                <Route element={<PermissionRoute requires="view recipe" />}>
                  <Route path="/recipes" element={<Recipes />} />
                </Route>
                <Route element={<PermissionRoute requires="view production order" />}>
                  <Route path="/production" element={<ProductionOrders />} />
                </Route>
                <Route element={<PermissionRoute requires="create production order" />}>
                  <Route path="/production/create" element={<ProductionForm />} />
                </Route>
                <Route element={<PermissionRoute requires="edit production order" />}>
                  <Route path="/production/:productionOrderId/edit" element={<ProductionForm />} />
                </Route>
                <Route element={<PermissionRoute requires="view supplier" />}>
                  <Route path="/suppliers" element={<Suppliers />} />
                </Route>
                <Route element={<PermissionRoute requires="view supplier bill" />}>
                  <Route path="/supplier-bills" element={<SupplierBills />} />
                </Route>
                <Route element={<PermissionRoute requires="view expense" />}>
                  <Route path="/expenses" element={<Expenses />} />
                </Route>
                <Route element={<PermissionRoute requires="view profit report" />}>
                  <Route path="/reports" element={<Reports />} />
                </Route>
                <Route element={<PermissionRoute requires="view purchase" />}>
                  <Route path="/purchases" element={<Purchases />} />
                </Route>
                <Route element={<PermissionRoute requires="create purchase" />}>
                  <Route path="/purchases/create" element={<PurchaseForm />} />
                </Route>
                <Route element={<PermissionRoute requires="edit purchase" />}>
                  <Route path="/purchases/:purchaseId/edit" element={<PurchaseForm />} />
                </Route>
                <Route element={<PermissionRoute requires="view invoice" />}>
                  <Route path="/invoices" element={<Invoices />} />
                </Route>
                <Route element={<PermissionRoute requires="view product" />}>
                  <Route path="/products" element={<Products />} />
                  <Route path="/stock" element={<Stock />} />
                </Route>
                <Route element={<PermissionRoute requires="view product category" />}>
                  <Route path="/product-categories" element={<ProductCategories />} />
                </Route>
                <Route element={<PermissionRoute requires="view user" />}>
                  <Route path="/users" element={<Users />} />
                </Route>
                <Route element={<PermissionRoute requires="view role" />}>
                  <Route path="/roles" element={<Roles />} />
                </Route>
                <Route element={<PermissionRoute requires="view permission" />}>
                  <Route path="/permissions" element={<Permissions />} />
                </Route>
                <Route element={<PermissionRoute requires="view activity log" />}>
                  <Route path="/activity-logs" element={<ActivityLogs />} />
                </Route>
                <Route element={<PermissionRoute requires="view tenant" platformOnly />}>
                  <Route path="/admin/tenants" element={<Tenants />} />
                </Route>
                <Route element={<PermissionRoute requires="create tenant" platformOnly />}>
                  <Route path="/admin/tenants/create" element={<TenantCreate />} />
                </Route>
                <Route element={<PermissionRoute requires="edit tenant" platformOnly />}>
                  <Route path="/admin/tenants/:id/edit" element={<TenantEdit />} />
                </Route>
                <Route element={<PermissionRoute requires={["view tenant setting", "view tenant integration", "view whatsapp setting"]} />}>
                  <Route path="/settings" element={<Settings />} />
                </Route>
                <Route path="/profile" element={<Profile />} />
              </Route>
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
