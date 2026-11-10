import { Input } from "@/components/ui/input";
import { DISCOUNT_TYPE_AMOUNT, DISCOUNT_TYPE_PERCENTAGE } from "./orders";

interface DiscountInputProps {
  id?: string;
  discountType: number;
  discountValue: string;
  onChange: (changes: { discount_type?: number; discount_value?: string }) => void;
  // "sm" fits the item table rows, "md" the regular form fields
  size?: "sm" | "md";
  invalid?: boolean;
}

const DISCOUNT_SWITCH_OPTIONS = [
  { value: DISCOUNT_TYPE_AMOUNT, label: "Rs.", title: "Discount as an amount" },
  { value: DISCOUNT_TYPE_PERCENTAGE, label: "%", title: "Discount as a percentage" },
];

// A discount value box with a small Rs. / % switch beside it
export default function DiscountInput({ id, discountType, discountValue, onChange, size = "md", invalid = false }: DiscountInputProps) {
  const height = size === "sm" ? "h-9" : "h-10";

  return (
    <div className="flex items-center gap-1.5">
      <Input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder={discountType === DISCOUNT_TYPE_PERCENTAGE ? "0 %" : "0.00"}
        className={`${height} min-w-0 flex-1 text-right ${invalid ? "border-red-500 focus-visible:ring-red-500" : ""}`}
        value={discountValue}
        onChange={(e) => {
          // Numbers only, up to two decimals
          const value = e.target.value.replace(/[^\d.]/g, "");
          if (/^\d*\.?\d{0,2}$/.test(value)) onChange({ discount_value: value });
        }}
      />
      <div
        role="radiogroup"
        aria-label="Discount type"
        className={`${height} inline-flex shrink-0 items-center rounded-md border border-input bg-muted p-0.5`}
      >
        {DISCOUNT_SWITCH_OPTIONS.map((option) => {
          const active = discountType === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              title={option.title}
              onClick={() => !active && onChange({ discount_type: option.value })}
              className={`h-full min-w-[30px] rounded px-1.5 text-xs font-semibold transition-colors ${
                active
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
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

