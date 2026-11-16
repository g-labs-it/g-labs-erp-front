import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Sparkles, X } from "lucide-react";
import { formatMoney, formatQty, selectClass } from "@/pages/catalogue/catalogue";
import {
  CHARGE_ONCE,
  CUSTOMIZATIONS_MAX_PER_ITEM,
  Customization,
  CustomizationRow,
  customizationAmount,
  customizationQuantity,
  customizationRowFor,
} from "./customizations";

interface Props {
  rows: CustomizationRow[];
  // The line's quantity: per-unit customizations are charged for each unit
  itemQuantity: number;
  customizations: Customization[];
  onChange: (rows: CustomizationRow[]) => void;
  // Server errors for the line, e.g. "order_items.0.customizations"
  errorPrefix: string;
  errors: Record<string, string>;
  // The number of columns of the items table, so the row spans it
  colSpan: number;
}

// The button under a product that adds its first customization
export function AddCustomizationButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:opacity-50 disabled:no-underline"
      title="Add printing, branding or extras to this item"
    >
      <Sparkles className="h-3.5 w-3.5" /> Customize
    </button>
  );
}

// The customizations of one quotation or order line, as a row under it in the items table.
// Each one picks a customization, takes what the customer asked for and a price; per-unit ones are
// charged for every unit of the line, setup fees once.
export default function ItemCustomizations({
  rows,
  itemQuantity,
  customizations,
  onChange,
  errorPrefix,
  errors,
  colSpan,
}: Props) {
  if (rows.length === 0) return null;

  const active = customizations.filter((customization) => customization.is_active);
  const update = (key: string, changes: Partial<CustomizationRow>) =>
    onChange(rows.map((row) => (row.key === key ? { ...row, ...changes } : row)));
  const remove = (key: string) => onChange(rows.filter((row) => row.key !== key));

  const choose = (row: CustomizationRow, customizationId: number) => {
    const customization = customizations.find((c) => c.id === customizationId);
    if (!customization) return;
    // A different customization is a new line with its own defaults
    update(row.key, { ...customizationRowFor(customization), key: row.key, details: row.details });
  };

  const addRow = () => {
    if (active.length === 0) return;
    onChange([...rows, customizationRowFor(active[0])]);
  };

  return (
    <tr className="bg-muted/20">
      <td colSpan={colSpan} className="px-3 pb-3 pt-0">
        <div className="ml-12 space-y-2 border-l-2 border-primary/30 pl-3 pt-2">
          {rows.map((row, index) => {
            const field = (key: string) => errors[`${errorPrefix}.${index}.${key}`];
            // A saved line keeps a customization that has since been deactivated or deleted
            const options = active.some((c) => c.id === row.customization_id) || row.customization_id === null
              ? active
              : [{ id: row.customization_id, name: row.name } as Customization, ...active];
            const quantity = customizationQuantity(row, itemQuantity);
            return (
              <div key={row.key} className="flex flex-wrap items-start gap-2">
                <div className="w-full sm:w-48">
                  <select
                    aria-label="Customization"
                    value={row.customization_id ?? ""}
                    onChange={(e) => choose(row, Number(e.target.value))}
                    className={`${selectClass} h-8 text-xs ${field("customization_id") ? "border-red-500" : "border-input"}`}
                  >
                    {row.customization_id === null && <option value="">Select...</option>}
                    {options.map((customization) => (
                      <option key={customization.id} value={customization.id}>{customization.name}</option>
                    ))}
                  </select>
                  {field("customization_id") && <p className="text-xs text-destructive">{field("customization_id")}</p>}
                </div>
                <div className="min-w-[160px] flex-1">
                  <Input
                    className={`h-8 text-xs ${field("details") ? "border-red-500" : ""}`}
                    maxLength={255}
                    placeholder="Details, e.g. logo on front, 2 colours"
                    value={row.details}
                    onChange={(e) => update(row.key, { details: e.target.value })}
                  />
                  {field("details") && <p className="text-xs text-destructive">{field("details")}</p>}
                </div>
                <div className="w-28">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    aria-label="Price"
                    className={`h-8 text-xs ${field("unit_price") ? "border-red-500" : ""}`}
                    value={row.unit_price}
                    onChange={(e) => update(row.key, { unit_price: e.target.value })}
                  />
                  {field("unit_price") && <p className="text-xs text-destructive">{field("unit_price")}</p>}
                </div>
                <div className="w-24 pt-1.5 text-xs text-muted-foreground">
                  {row.charge_type === CHARGE_ONCE ? "once (setup)" : `× ${formatQty(quantity)}`}
                </div>
                <div className="w-24 pt-1.5 text-right text-xs font-medium">{formatMoney(customizationAmount(row, itemQuantity))}</div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-red-500 hover:text-red-600"
                  title="Remove customization"
                  onClick={() => remove(row.key)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            );
          })}
          {rows.length < CUSTOMIZATIONS_MAX_PER_ITEM && (
            <button
              type="button"
              onClick={addRow}
              disabled={active.length === 0}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" /> Add another
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
