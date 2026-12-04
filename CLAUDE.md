# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm install         # or bun install — bun.lockb is present alongside package-lock.json; check which is current before adding deps
npm run dev           # Vite dev server on port 8080
npm run build
npm run build:dev      # production build, development mode (unminified, dev env vars)
npm run lint            # ESLint
npm run preview          # preview a production build locally

npm run test               # vitest run (single run)
npm run test:watch          # vitest watch mode
npx vitest run src/path/to/file.test.ts   # single test file
```

`VITE_API_URL` (`.env`) points at the backend API root: `http://localhost:8032/api/v1` (the `g-labs-erp-back` Sail stack, see its `CLAUDE.md`). If unset, `src/lib/api.ts` falls back to the same `http://localhost:8032/api/v1`.

Deployed on Vercel; `vercel.json` rewrites every path to `index.html` for client-side routing.

## Architecture: routing → guards → layout → pages

Everything is wired in `src/App.tsx`:

```
<QueryClientProvider> <AuthProvider> <PwaUpdatePrompt/> <TooltipProvider> <BrowserRouter>
  /login, /forgot-password, /reset-password        (public, no guard)
  <ProtectedRoute>          (auth check, redirects to /login)
    <AppLayout>              (sidebar/shell)
      <PermissionRoute requires="...">     (wraps each permission-gated route)
        / (Dashboard)  /customers  /orders (/create, /:orderId/edit)  /users  /roles  /permissions  /activity-logs
        /products  /stock (view product)  /product-categories
        /settings            (any of: view tenant setting | view tenant integration)
      /profile               (any authenticated user, not permission-gated)
  *  → NotFound
```

Add a new route by importing the page component in `App.tsx` and adding a `<Route>` inside `<AppLayout>`'s children; wrap it in `<PermissionRoute requires="...">` if it should be gated the same way the backend controller's `middleware()` gates the matching endpoint.

### Auth state

`AuthContext` (`src/context/AuthContext.tsx`) is the single source of truth. On login it POSTs `/auth/login`, reads `data.data.token` / `data.data.user` from the backend response envelope, then stores the bearer token under `localStorage["g_labs_erp_access_token"]` and the user payload under `localStorage["g_labs_erp_user"]`. If no stored user exists, it falls back to a local `parseJwt()` that base64-decodes the token — **no signature verification happens client-side** (and Sanctum tokens aren't JWTs anyway); the trust boundary is the backend, this is display-only. `useAuth()` exposes `{ token, user, login, logout, updateUser, isAuthenticated }`.

`AuthUser` shape (must match what `AuthService::login` attaches to the user on the backend):

```ts
interface AuthUser {
  email: string;
  name: string;
  sub: number;
  role?: string[];
  all_permissions?: string[];
}
```

### Permission checks

`usePermission(permission: string | string[])` / `checkPermission(user, permission)` (`src/hooks/usePermission.ts`) check `user.all_permissions` (an array means "any of"). `Super-Admin` in `user.role` short-circuits to always-allowed — this mirrors the backend's `Gate::before` bypass, so keep both in sync.

- `<PermissionGuard requires="..." fallback={...}>` — conditionally render UI inline (e.g. hide an action button).
- `<PermissionRoute requires="...">` — gate an entire route; on failure it toasts an error (sonner) and redirects to `/`.
- `AppSidebar` nav items carry a `permission` field filtered with `checkPermission`; parent groups list the union of their children's permissions.

Permission strings must exactly match the `"<action> <entity words>"` strings declared in the backend controller's `HasMiddleware::middleware()` and seeded in `RolePermissionSeeder` (e.g. `view user`, `delete role`, `view activity log`, `view dashboard`) — when adding a new backend permission, add the matching guard here in the same change.

### API client

`src/lib/api.ts` exports a single configured `axios` instance — always import and use this, never call `axios` directly, so token attachment and 401 handling stay consistent:

- Request interceptor: attaches `Authorization: Bearer <token>` from `localStorage["g_labs_erp_access_token"]`.
- Response interceptor: on a `401`, clears both `localStorage` keys and hard-redirects to `/login` (unless already there).

Backend responses are wrapped as `{ status, message, data, timestamp }`; validation failures are 422 with `{ status: "failed", errors: { field: [...] } }`. List endpoints return a plain array when `per_page` is omitted and a Laravel paginator (`data.data`, `data.total`, …) when it's sent.

Pages call `api` directly with local `useState`/`useEffect` state; a `QueryClientProvider` is mounted but pages don't currently use `useQuery`/`useMutation`.

### UI components

- `src/components/ui/` — shadcn/ui primitives (Radix-based), generated per `components.json`. Treat as vendored: prefer composing/wrapping over editing generated files directly.
- `src/components/` — app components (`StatusBadge`, `PermissionGuard`, `PermissionRoute`, `ProtectedRoute`, `NavLink`, `PwaUpdatePrompt`, `CityInput`) and `src/components/layout/` for the app shell (`AppLayout`, `AppSidebar`).
- `CityInput` is the city field for addresses (orders, customers): it searches `GET /cities?search=` as you type (debounced; up to 10 matches) and suggests them, but any text is allowed.
- `src/pages/` — route-level views; each CRUD page (`Users`, `Roles`, `Permissions`) is self-contained (list, search, add/edit dialogs, delete confirm).
- Icons from `lucide-react`; toasts via `sonner`; forms use `react-hook-form` + `zod` where validated; PDF export via `jspdf` + `jspdf-autotable`.
- Path alias `@/*` → `src/*` (see `vite.config.ts` / `vitest.config.ts` / `tsconfig.*.json`) — always import via `@/...`, not relative `../../` chains.

### PWA

`vite-plugin-pwa` is configured in `vite.config.ts` (`registerType: "autoUpdate"`, manifest name "G Labs IT Solutions"). The service worker is **disabled in dev** (`devOptions.enabled: false`), so PWA behaviour only shows up in `build` + `preview`. Runtime caching: `NetworkFirst` for `/api/` requests, `CacheFirst` for images and Google Fonts. `<PwaUpdatePrompt />` is mounted at the app root (in `App.tsx`, above the router) and surfaces update notifications when a new service worker is ready.

### Business settings (`src/pages/settings/`)

`Settings.tsx` is a tabbed page: General (`/tenant-settings`, currency, timezone and the optional invoice bank details, terms and accent colour; blanks are sent as `null`) and Integrations (`/tenant-integrations`). Each tab only shows with its `view …` permission. Platform staff who haven't picked a tenant in the header switcher get a "Select a tenant first" card instead, and the tabs are keyed on the effective tenant id, so switching tenants refetches. The provider list and field names in `IntegrationsTab.tsx` must match `TenantIntegrationConstant` on the backend. The API never returns saved secrets (only `configured_credentials`), so credential inputs start empty and a blank input keeps the saved value. `src/lib/apiErrors.ts` has `fieldErrors()` / `errorMessage()` for reading 422 field errors and the backend's intentional 4xx message (`errors` as a string).

### Catalogue (`src/pages/catalogue/`)

`Products`, `ProductCategories` and `Stock` pages, with shared types, constants and formatters in `catalogue.ts`. Its constants must match `ProductConstant` and `StockMovementConstant` on the backend.

- A product is Purchased, Manufactured or both (`is_purchasable` / `is_manufacturable`, two checkboxes in `ProductFormDialog`, at least one). `ProductSourceBadges` shows them in the Products and Stock lists, whose Source filter sends one of the two flags (`PRODUCT_SOURCE_FILTERS`).
- `ProductFormDialog` edits a product, its options and its variants in one form. The variant table is derived from the options (every combination) minus the combinations removed by hand. Rows are keyed by the lower-cased values, so typed prices survive option edits. It saves in one multipart request; an edit is sent as `POST` with `_method=PUT`.
- Backend field errors for rows come back as `product_variants.<i>.<field>`, where `<i>` is the row's position in the submitted list (the visible rows), and are shown under that cell.
- Stock only changes through the Stock page (stock in, adjustment); quantities can be fractional (units like m or kg), so format them with `formatQty()`.
- **Batches** (`ProductBatch`, `BATCH_STATUS_*` in `catalogue.ts`, must match `ProductBatchConstant`): product stock is kept in batches at their own cost (a production order, a purchase line, a stock in, ...). The Stock list's Batches button opens `BatchesDialog` (`view stock movement`): the variant's batches oldest first (`GET /product-batches`, In stock or All), with source (linked to `/production?view=` or `/purchases?view=`), received date and age (amber past 90 days while holding stock), in, left, unit cost and value (`canViewCost`), status and remarks. Users with `create stock movement` tick open batches (not one still being made in an in-progress production order, not costed and uncosted together, at most `MAX_BATCH_MERGE`) and Merge them (`POST /product-batches/merge` with optional remarks) into one batch at their average cost. The Update Stock dialog's Batch select (adjustments only) sends `product_batch_id`: removing defaults to the oldest batch (or "Oldest first (automatic)"), adding defaults to a new batch at the average cost or goes back into a chosen batch; a Stock In always starts a new batch. The stock history shows each movement's batch. `OrderProfitSection` lists the batches each sold item came from.
- **Average cost** (`average_cost` on variants and raw materials, `unit_cost` on movements, `landed_cost` on purchase items) is shown only to users with `view purchase` (`canViewCost`), the same people who see purchase costs: an Avg Cost column on the Stock and Raw Materials lists, a Unit Cost column in the stock history, an optional Unit Cost on Stock In (the new batch's cost), an opening unit cost when adding a variant or raw material, and the landed cost under a purchase line's unit cost when it differs. Others never send a cost, so their stock-ins leave the average as it is. The API still returns these fields to everyone.

### Orders (`src/pages/orders/`)

`Orders` (list with status tabs, search, payment and date filters), `OrderForm` (a full page at `/orders/create` and `/orders/:orderId/edit`, gated by `create order` / `edit order`; it sends you back to the list if the order is no longer editable), `NewCustomerDialog` (the order page's "New Customer" modal; it only collects the details, which are sent as `customer` with the order and saved with it, and server `customer.*` errors reopen it) and `OrderDetailsDialog` (items, totals, history and the status buttons). Types and constants are in `orders.ts`, and its constants and `STATUS_TRANSITIONS` must match `OrderConstant` on the backend.

- The form picks a customer (or adds one inline) and products through `SearchPicker`, a debounced search box over `/customers` and `/product-variants`. Choosing a customer fills the delivery fields, which stay editable.
- Items are added in one of two ways, switched above the items table (choice kept in `localStorage`): **Search** finds any variant by name, code or SKU (`/product-variants`), and **By Product** (`ProductBrowsePicker`) finds a product (`/products`), loads it (`/products/{id}`), then picks a value per option until one variant matches. Both disable out-of-stock variants and ones already on the order (`unavailableReason` in `OrderForm`). Each line and the order itself take a discount as Rs. or % (`DiscountInput` in `OrderForm.tsx`); the preview mirrors `OrderService::discountAmount()`.
- Delivery is Fardar Express or Store Pickup. For Fardar the delivery fee is required; the "Calculate" link by its label opens `CourierFeeDialog`, which takes the package weight and fills the fee with `courierFee()` (`orders.ts`) from the rates in `GET /orders/delivery-options`. The fee can still be typed over. Pickup disables the fee (the backend saves it as 0). Status buttons use `transitionsFor()` so a pickup order is "Mark Collected" instead of dispatched. Fardar's rates are set in Settings → Integrations (`first_kg_fee`, `additional_kg_fee`). The details dialog shows the waybill, or a "Book with Fardar Express" button (`POST /orders/{id}/book-courier`) for confirmed / in production / ready courier orders. Until a courier order has a waybill, the buttons for `COURIER_BOOKING_REQUIRED_STATUSES` (ready to dispatch, dispatched, delivered) are disabled with a hint to book first; the backend enforces the same rule. City is required for courier orders. Payments: on a new order, Advance Paid plus "Advance Paid By" (`PAYMENT_TYPES`: Cash, Bank Transfer, Card, Cheque) and a reference are saved as the first payment; when editing, the form only shows "Paid So Far". The details dialog lists the payments, adds one with `AddPaymentDialog` (`create order payment`; the amount starts at the balance) and deletes one with an inline confirm (`delete order payment`). A prepaid order shows "Balance due" until payments cover it. Once a COD order is booked with the courier (`paymentsLockedByCourier()`), Add Payment is disabled in the list and the details, and payments can't be deleted. `canEditOrder()` (pending or confirmed, and not booked) decides where Edit shows; the edit page sends a booked order back to the list.
- Totals shown in the form are only a preview; the backend recalculates them. Row errors come back as `order_items.<i>.<field>`, where `<i>` is the row's position.
- **Printing labels:** each order row has a checkbox and the header box ticks the whole page. The ticked IDs live in a `Set` that survives paging, filters and tabs (cleared when the tenant changes), so orders from any number of pages can be printed together. A bar above the table shows the count, Clear and Print Labels (`printOrderLabels()` in `orders.ts`, up to `LABELS_MAX_PER_PRINT`, matching the backend). `printPdf()` in `src/lib/pdf.ts` loads the PDF into a hidden iframe and opens the print dialog, falling back to a new tab if the browser refuses.
- Edit and delete buttons only show for the statuses the backend allows (`EDITABLE_STATUSES`, `DELETABLE_STATUSES`). Status changes go through `PUT /orders/{id}/status` and are gated by `update order status`.

### Invoices (`src/pages/invoices/`)

An order gets at most one invoice (`INV-xxxxx`). `InvoiceButton` sits in the order list's action column and in the details dialog: with an invoice it opens the PDF (`view invoice`); without one it generates it (`POST /orders/{id}/invoice`, `create invoice`, not for cancelled or returned orders) and then opens it. `Invoices.tsx` (`/invoices`, `view invoice`) lists them with search, payment status and issue-date filters, opens the order details, and views or downloads the PDF. The PDF (`GET /invoices/{id}/pdf`) needs the auth header, so `invoices.ts` fetches it as a blob into an object URL; `openInvoicePdf()` opens the tab before the request so it isn't blocked as a pop-up, and reads JSON errors out of the Blob. The PDF is drawn from the order's current details, so there is nothing to refresh after a payment.

### Quotations (`src/pages/quotations/`)

`Quotations.tsx` (`/quotations`, `view quotation`) lists them with status tabs, search and date filters. The status badge is a menu for draft / sent / accepted / rejected (`edit quotation`); expired quotations show their valid-until date in red. Row actions: view and download the PDF, Convert to Order (`create order`, for draft, sent or accepted), edit and delete (not once converted). `QuotationForm.tsx` (`/quotations/create`, `/quotations/:quotationId/edit`) is the order form without delivery and payment: customer (existing or new), valid until, items (stock is shown but not enforced), discount, optional delivery fee and internal remarks. Convert to Order opens `/orders/create?quotation=ID`; `OrderForm` loads the quotation, fills the customer, recipient, items, prices, discount and delivery fee, shows a banner and sends `quotation_id`, and the backend marks the quotation converted. An order made from a quotation shows "from QUO-…" under its code in the order and invoice lists and in the order details title; `QuotationLink` opens that quotation's PDF (plain text without `view quotation`). The order and quotation forms share `orders/DiscountInput.tsx` and `orders/formHelpers.ts` (money helpers and the item pick mode). PDFs are fetched through `src/lib/pdf.ts` (`openPdf()` / `downloadPdf()`), which invoices use too.

### Customizations (`src/pages/customizations/`)

Printing, branding and extras (screen print, DTF, embossing, an extra loop) that can go on any product. `Customizations.tsx` (`/customizations`, `view customization`, under Catalogue in the sidebar) lists, adds, edits and deletes them: name, charged Per Unit or Once (Setup), default price, cost (`view purchase` users only; others send back the saved cost), remarks, status. `customizations.ts` has the types and constants (match `CustomizationConstant`), `useCustomizations()`, and the form helpers: `CustomizationRow`, `customizationRowsFrom()` (`keepIds` false when a quotation is converted, so the order gets new lines), `customizationsTotal()` and `customizationPayload()`.
- **Order and quotation forms:** a "Customize" link under each product (`AddCustomizationButton`) adds its first customization; `ItemCustomizations` renders a row under the item with a customization select (active ones, plus the line's own if it's since been deactivated), details, price, quantity (the item's, or "once") and amount. The line preview's gross includes them, so the line discount is taken from both, as on the backend. Errors map from `<items>.<i>.customizations.<j>.<field>`.
- **Display:** `ItemCustomizationList` shows them under the product in the order details. `PdfLayoutToggle` (Invoices and Quotations page headers, and the order details when it has customizations) picks Itemised or Combined for the PDFs. The choice is kept in `localStorage` (`useCombineCustomizations()`), and `pdfPath()` adds `?combine=1` to every invoice and quotation PDF request.

### Purchasing (`src/pages/purchases/`)

Sidebar: **Purchases** is its own link; Suppliers and Supplier Bills are under the **Supplier** group. `Suppliers.tsx` (`/suppliers`, `view supplier`) is the Customers page with a supplier type (Raw Material or Manufacturing Supplier, `SUPPLIER_TYPES` in `purchases.ts`, shown as a badge and filterable), an optional phone, a contact person and a Balance Due column (`balance_due` from the API: purchases and supplier bills; `unbilled_amount` shows below it as "not billed"). `Purchases.tsx` (`/purchases`, `view purchase`) lists purchases with status tabs, search, payment status and purchase-date filters; `PurchaseDetailsDialog` shows the supplier, items, totals and supplier payments, and the status buttons from `PURCHASE_TRANSITIONS` (Mark Ordered, Receive Stock, Cancel Purchase, with a note on what happens to stock; cancel is disabled while the purchase has payments). `PurchaseForm.tsx` (`/purchases/create`, `/purchases/:purchaseId/edit`) picks a raw material supplier (the search sends `type`) and items: a Products / Raw Materials switch above the picker chooses between purchasable variants (search or browse, like orders; `ProductBrowsePicker` takes `filters={{ is_purchasable: 1 }}`) and raw materials (`/raw-materials` search). A line sends `product_variant_id` or `raw_material_id`, and raw material lines show a "Raw material" badge and their unit here and in the details dialog. It takes a unit cost and quantity per line, a discount and delivery charges; a new purchase is saved as Draft, Ordered or Received ("Save & Receive Stock", needs `update purchase status`). Types and constants are in `purchases.ts` and must match `PurchaseConstant` on the backend. Scanned supplier invoices: the New Purchase form collects files and uploads them (`uploadPurchaseAttachments()` in `purchases.ts`) right after the purchase is created; if that fails the purchase stays saved and a toast says to add them from the details. `PurchaseAttachments` (used in the details dialog and on the edit page) lists, views (`openFile()` in `src/lib/pdf.ts`, which opens any API file in a new tab), uploads and deletes them; the list shows a paperclip with the file count. `orders/AddPaymentDialog` is shared by orders and purchases: pass `paymentsUrl` and `documentLabel`. `normalizePhone()` and `whatsappUrl()` live in `src/lib/phone.ts`.

Dashboard (`src/pages/Dashboard.tsx`, `/`): loads `GET /dashboard` (types in `pages/dashboard/dashboard.ts`) and shows only the sections the API returns: stat tiles (customers and orders, each with this month's count, new today, to confirm, to prepare, due in 3 days in red when any, in production, low stock), `DashboardProfit` (this month, `view profit report`), a 30-day sales bar chart (`dashboard/SalesTrendChart.tsx`, recharts, one series so no legend, hover tooltip with amount and order count), open orders by status, orders and production due in 3 days (red rows, opening the order dialog or `/production?view=ID`), recent orders, top products this month (`/reports/product-profit`, `view profit report`) and low stock raw materials. Due-soon rules: `COLLECTION_ALERT_DAYS`, `COLLECTION_ALERT_STATUSES`, `daysUntil()`, `dueLabel()` and `isOrderCollectionDue()` in `orders.ts`; `isCollectionDue()` in `production.ts`. The orders and production lists highlight those rows red and show the collect or deliver date.

Order artworks: `PendingArtworks` (in `orders/OrderAttachments.tsx`) collects files on the New Order form, and they are uploaded right after the order is created; failed files leave the order saved, with a toast saying to add them from the details. `OrderAttachments` (order details dialog and edit page) lists, views (only `is_viewable` files: images and PDFs), downloads (`downloadFile()` in `src/lib/pdf.ts`), uploads and deletes them. `uploadOrderAttachments()` in `orders/orderAttachments.ts` sends one file per request, so large files don't hit the server's request size limit; the limits there must match `OrderAttachmentConstant`. The orders list shows a paperclip with `attachments_count`.

### Raw materials (`src/pages/raw-materials/`)

A separate module from products. `RawMaterials.tsx` (`/raw-materials`, `view raw material`, its own sidebar entry) lists them with search and a low-stock filter (`is_low_stock` rows are red with a warning icon), adds and edits them in a dialog (opening stock only when adding; unit starts unselected; category is a select of active categories, plus the material's own if inactive), manages categories with the Categories button (`RawMaterialCategoriesDialog.tsx`, add / rename / active toggle / delete, with a count of raw materials in each; `useRawMaterialCategories` in `rawMaterials.ts`), updates stock (Stock In or Adjustment, `create raw material movement`) and shows the stock history, like the Stock page does for variants. Types and movement constants are in `rawMaterials.ts` and must match `RawMaterialMovementConstant` on the backend.

### Supplier bills (`src/pages/supplier-bills/`)

`SupplierBills.tsx` (`/supplier-bills`, `view supplier bill`, sidebar Supplier → Supplier Bills) lists bills (`MB-xxxxx`) with Active / Cancelled tabs, search, supplier, payment and date filters, a Print button (`openPdf()`) and Delete for cancelled bills. `?new=<supplierId>` opens a new bill for that supplier and `?view=<id>` opens one. `NewSupplierBillDialog` picks a manufacturing supplier, loads `GET /supplier-bills/unbilled`, groups the steps by production order (all ticked; "Untick this order" for a per-order bill) and posts the ticked `production_order_cost_ids` with the date and remarks. `SupplierBillDetailsDialog` shows the supplier, the steps, total / paid / balance and payments, with Print / PDF, Add Payment (`AddPaymentDialog` on `/supplier-bills/{id}/payments`), delete payment and Cancel Bill (disabled while it has payments). Types are in `supplierBills.ts` and must match `SupplierBillConstant`.

### Expenses (`src/pages/expenses/`)

`Expenses.tsx` (`/expenses`, `view expense`, its own sidebar link) lists business expenses for a period (period tabs from `PERIOD_PRESETS` in `reports/reports.ts`, This Month to start with, or two dates), with search, category and paid-by filters, cards for the total and the three biggest categories (`GET /expenses/summary`), and add / edit (`ExpenseFormDialog`: category, date, amount, paid by from `PAYMENT_TYPES`, reference, remarks) and delete. `ExpenseCategoriesDialog` (a copy of the Step Types dialog, `view|create|edit|delete expense category`) opens from the Categories button. Types and `useExpenseCategories()` are in `expenses.ts`.

### Reports (`src/pages/reports/`)

`Reports.tsx` (`/reports`, `view profit report`, sidebar link) has four tabs (`?tab=products|money-out|stock`): `ProfitLossReport` (cards, then sales → cost of sales → gross profit → expenses by category → net profit, with a warning when sold items had no cost), `ProductProfitReport` (sortable by profit, sales, margin, quantity; search), `MoneyOutReport` (cards per kind that filter the list; rows link to `/purchases?view=`, `/supplier-bills?view=`, `/production?view=`) and `StockValueReport` (products / raw materials at average cost). Periods come from `PERIOD_PRESETS` or two dates. `OrderProfitSection` (in the order details, closed until opened) shows an order's profit, marked "est." before it holds stock. `DashboardProfit` shows this month's sales, gross profit, expenses and net profit on the dashboard. Types, `formatPercent()` and `profitClass()` are in `reports.ts`. `Purchases.tsx` also opens `?view=<id>`.

### Recipes

`src/pages/recipes/`: `Recipes.tsx` (`/recipes`, `view recipe`, its own sidebar entry under Raw Materials) lists one recipe per manufactured variant with its raw materials and, for `view purchase` users, the estimated unit cost (`unit_cost` from the API), other costs and margin against the selling price. `RecipeFormDialog` adds, edits or, without `edit recipe`, shows a recipe read-only: a manufactured-variant picker (`/product-variants?is_manufacturable=1`), raw material lines with a quantity per unit, one "Production Steps" `CostLinesEditor` table in order, with `withChargeType` (a Charged column: Per unit / Per batch / Salary, `CHARGE_TYPES` in `costTypes.ts`, sent as `type` 1 / 2 / 3) and a "Done by" column (`useStepSuppliers()` in `costTypes.ts`); a cost type at most once per charge type, status and remarks, a live cost and margin summary worked out from the raw materials' `average_cost`, and "Copy from another recipe", which copies the lines, steps and costs. The production form fills its steps table from the recipe, in order, with each step's charge type and supplier. Types and `RECIPE_MAX_ITEMS` are in `recipes.ts` and must match `RecipeConstant`.

### Cost types (`src/pages/cost-types/`)

`costTypes.ts` has the types, `useCostTypes(enabled)` (loads `GET /cost-types`) and the max line counts (match `CostTypeConstant`). `CostTypesDialog` ("Step Types") adds, renames, (de)activates and deletes step types; it opens from a "Step Types" button on the Recipes page header and beside the steps tables in the recipe and production forms. `CostLinesEditor` is the shared steps table used by both forms: step, Done by, Charged (`CHARGE_TYPES`: Per unit, Per batch, Salary; Salary is in-house only and has no amount), amount (+ note, + total). `ExtraCostsEditor` is the production form's extra costs table (description + amount, sent as `production_extras`). Costs are only shown to `view purchase` users; others keep and resend what was loaded.

### Production (`src/pages/production/`)

`ProductionOrders.tsx` (`/production`, `view production order`, sidebar entry under Recipes) lists production orders (`MFG-xxxxx`) with search, status, made-by (`method`) and planned-date filters, a Made By column (In-house or the manufacturer) and the received quantity. For `view purchase` users it also shows the unit cost once an order is completed. `ProductionForm.tsx` is a page, like the order form: `/production/create` (`create production order`) and `/production/:productionOrderId/edit` (`edit production order`, drafts only). After saving it goes back to `/production?view=<id>`, which opens that order's details. It adds or edits a **draft**:
- Picking a manufactured variant fills the raw materials and cost lines from its recipe (`/recipes?product_variant_id=`).
- "Production Steps" (cost users only) is one table in order: step, Done by, Charged (Per unit × quantity, Per batch once, or Salary at no cost), a note, an amount and its total (`lineTotal()` in `costTypes.ts`), sent as `production_costs` (`type` 1 / 2 / 3), so a 422 on `production_costs.<i>` is row `i`. "Extra Costs" below it are one-off costs that aren't steps (transport to a supplier).
- Lines hold the total for the batch and follow the quantity until one is typed over (`per_unit` / `touched`).
- Each line shows the stock on hand and flags a shortage.
- There's an optional link to a pending, confirmed or in-production customer order, and an estimated cost (cost users only).
- The table passes `suppliers` to `CostLinesEditor`, which adds a "Done by" column: In-house, or an active manufacturing supplier (`GET /suppliers?type=2&is_active=1`; a supplier already on the draft stays listed). Choosing a supplier on a Salary row switches it to Per unit. Each line sends `supplier_id`. With `withSplit` (production only) it adds a QTY column and a Split button: a per-unit step can be shared between suppliers (or a supplier and in-house), e.g. 300 split into 150 + 150 at each one's rate. An empty QTY on a per-unit line means the whole batch (the line follows the quantity; a line loaded with the batch quantity stays empty). A per-batch line takes an optional QTY: given, it is part of the split (e.g. 150 for one amount) and counts towards the step; empty, it is a setup charge and doesn't. `lineUnits()` / `lineTotal()` in `costTypes.ts` cost a line on its own units. Under the table an amber warning names a step whose lines cover less than the batch, a red one more (the API refuses that, 422 on `production_costs.N.quantity`). Each line sends `quantity` (null for the whole batch). `ProductionSteps` shows "150 of 300" on a split line, and its Mark Done dialog allows up to the line's units.
- A new order can be saved as a draft, or with `update production order status` also as "Save & Start" or "Save & Complete".

Made to order:
- **Order form:** out-of-stock **manufactured** variants can be added to an order (labelled "Made to order"; `unavailableReason` in `OrderForm`). When a new Confirmed order is short of them, a banner suggests "Save as Pending".
- **Order details:** `OrderProductionSection` lists the order's production orders. It has a "Make N" button per manufactured item not yet fully planned, which opens `/production/create?order_id=&product_variant_id=&quantity=` (the page loads the order and the variant and fills in the recipe).
- Both production dialogs toast the API's `order_note`, e.g. "Order ORD-00012 is ready to dispatch."

`ProductionDetailsDialog` shows the batch (received of ordered, with a progress bar), who made it (in-house, with steps by which suppliers), the linked order, the raw materials (at their cost when they left stock, with any returned) and the cost summary (each line at `currentCostAmount()`, with its supplier; returned materials, value into stock, loss when completed short). Its buttons:
- The status buttons from `PRODUCTION_TRANSITIONS` (Start Production, Complete / Start & Complete, Cancel Production), each with a note on what happens to stock (`productionStockNote()`). Completing an order in progress with units still to come offers "Receive N & Complete" or "Complete Short" (`receive_remaining: false`). Cancel is disabled while supplier payments exist.
- "Receive Products" / "Record Finished Units" (`ProductionReceiveDialog`, in progress): quantity, date, delivery note no., remarks. Receiving the rest completes the order.
- "Return Unused Materials" (`ProductionReturnDialog`, in progress or completed): a quantity per raw material, up to what is left to return.
- `ProductionSteps` lists every production step (in-house or by a supplier) with Mark Done (quantity for per-unit steps, date) and Undo while in progress (not once billed), the bill each supplier step is on (opens `/supplier-bills?view=<id>`), and per supplier owed / billed with a "Bill" button (opens `/supplier-bills?new=<supplierId>`). `ProductionReceipts` lists the receipts (delete while in progress) and the material returns. Cancel is disabled while a step is on a supplier bill.
- The list's Made By column and filter come from the steps' suppliers (`stepSupplierNames()`). Types and constants are in `production.ts` and must match `ProductionOrderConstant`.

## Adding a new CRUD page

There's no scaffolding command on the frontend (unlike the backend's `make:crud`) — follow the shape of an existing page (e.g. `src/pages/Roles.tsx`) when adding a new one:

1. Add a page component under `src/pages/`.
2. Add its `<Route>` in `App.tsx`, wrapped in `<PermissionRoute requires="view <entity words>">` matching the backend's permission string for that resource.
3. Call the backend through the shared `api` instance (`src/lib/api.ts`) against the matching `/<entity-kebab-plural>` endpoint (base URL already includes `/api/v1`).
4. Add a sidebar entry in `AppSidebar`'s nav items with the matching `permission`, and gate create/edit/delete buttons with `<PermissionGuard>`.

## Testing

Vitest + Testing Library, jsdom environment, `globals: true`, setup file at `src/test/setup.ts`. Test files must match `src/**/*.{test,spec}.{ts,tsx}`. `src/test/example.test.ts` is a placeholder — replace or extend rather than treating it as required boilerplate to preserve.

## Commit style

Conventional Commits with a scope matching the module/feature area, e.g.:

```
feat(users): add user management page - Create Users CRUD interface with search and role filter. - Gate actions with PermissionGuard. - Register protected /users route and sidebar entry.
```

```
fix(auth): clear stored user on 401
```

Prefer `feat(<module>): <summary>` / `fix(<module>): <summary>`.
