import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Trash2 } from "lucide-react";
import { ExtraCostRow, MAX_EXTRA_COSTS, newCostLineKey } from "./costTypes";

interface Props {
  rows: ExtraCostRow[];
  onChange: (rows: ExtraCostRow[]) => void;
  // Field errors, keyed like `production_extras.${index}.amount`
  errors: Record<string, string>;
}

// The one-off costs of a production order besides its steps: a description and an amount each
export default function ExtraCostsEditor({ rows, onChange, errors }: Props) {
  const update = (index: number, patch: Partial<ExtraCostRow>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const err = (index: number, field: string) => errors[`production_extras.${index}.${field}`];

  return (
    <div className="space-y-2">
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 text-muted-foreground text-xs">
              <tr>
                <th className="px-4 py-2 font-medium">DESCRIPTION</th>
                <th className="px-4 py-2 font-medium w-44">AMOUNT</th>
                <th className="px-2 py-2 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row, index) => (
                <tr key={row.key}>
                  <td className="px-4 py-2 align-top">
                    <Input
                      className={`h-8 ${err(index, "description") ? "border-red-500 focus-visible:ring-red-500" : ""}`}
                      placeholder="e.g. Transport to the printer"
                      maxLength={255}
                      value={row.description}
                      onChange={(e) => update(index, { description: e.target.value })}
                    />
                    {err(index, "description") && <p className="text-xs text-destructive mt-1">{err(index, "description")}</p>}
                  </td>
                  <td className="px-4 py-2 align-top">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      className={`h-8 ${err(index, "amount") ? "border-red-500 focus-visible:ring-red-500" : ""}`}
                      value={row.amount}
                      onChange={(e) => update(index, { amount: e.target.value })}
                    />
                    {err(index, "amount") && <p className="text-xs text-destructive mt-1">{err(index, "amount")}</p>}
                  </td>
                  <td className="px-2 py-2 align-top">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-red-500 hover:text-red-600"
                      title="Remove"
                      onClick={() => onChange(rows.filter((_, i) => i !== index))}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={rows.length >= MAX_EXTRA_COSTS}
        onClick={() => onChange([...rows, { key: newCostLineKey(), description: "", amount: "" }])}
      >
        <Plus className="mr-1.5 h-4 w-4" /> Add Extra Cost
      </Button>
    </div>
  );
}
