import { formatMoney, formatQty } from "@/pages/catalogue/catalogue";
import { CHARGE_ONCE, ItemCustomization, useCombineCustomizations } from "./customizations";

// A saved line's customizations, under the product in the order details
export function ItemCustomizationList({ lines }: { lines?: ItemCustomization[] }) {
  if (!lines || lines.length === 0) return null;
  return (
    <ul className="mt-1 space-y-0.5 border-l-2 border-primary/30 pl-2 text-xs text-muted-foreground">
      {lines.map((line) => (
        <li key={line.id}>
          <span className="font-medium text-foreground">+ {line.name}</span>
          {line.details && <span> · {line.details}</span>}
          <span className="whitespace-nowrap">
            {" "}· {formatMoney(line.unit_price)}
            {line.charge_type === CHARGE_ONCE ? " once" : ` × ${formatQty(line.quantity)}`} = {formatMoney(line.amount)}
          </span>
        </li>
      ))}
    </ul>
  );
}

// How invoice and quotation PDFs show customizations: each one as its own row under the product,
// or per-unit ones folded into the product's price (setup fees stay as rows). Kept in this browser
export function PdfLayoutToggle() {
  const [combine, setCombine] = useCombineCustomizations();
  const options = [
    { value: false, label: "Itemised", title: "PDFs list each customization under its product" },
    { value: true, label: "Combined", title: "PDFs include per-unit customizations in the product's price" },
  ];
  return (
    <div className="inline-flex items-center gap-2 text-xs text-muted-foreground">
      <span>Customizations on PDFs</span>
      <div role="radiogroup" aria-label="Customizations on PDFs" className="inline-flex h-8 items-center rounded-md border border-input bg-muted p-0.5">
        {options.map((option) => {
          const active = combine === option.value;
          return (
            <button
              key={option.label}
              type="button"
              role="radio"
              aria-checked={active}
              title={option.title}
              onClick={() => setCombine(option.value)}
              className={`h-full rounded px-2.5 text-xs font-semibold transition-colors ${
                active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
