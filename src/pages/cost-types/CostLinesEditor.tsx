import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Trash2 } from "lucide-react";
import { formatMoney, selectClass } from "@/pages/catalogue/catalogue";
import { CostLineRow, CostType, newCostLineKey } from "./costTypes";

interface Props {
  rows: CostLineRow[];
  onChange: (rows: CostLineRow[]) => void;
  costTypes: CostType[];
  // Field errors, keyed like `${errorPrefix}.${index + errorOffset}.amount`
  errors: Record<string, string>;
  errorPrefix: string;
  errorOffset?: number;
  amountLabel: string;
  // Shows a total column of amount × multiplier (e.g. per unit × quantity)
  multiplier?: number;
  withDescription?: boolean;
  // A cost type may be used once (recipes)
  uniqueTypes?: boolean;
  maxRows: number;
  addLabel: string;
  emptyText: string;
  readOnly?: boolean;
}

// Editable table of cost lines (cost type + amount, optionally a description)
export default function CostLinesEditor({
  rows, onChange, costTypes, errors, errorPrefix, errorOffset = 0, amountLabel, multiplier,
  withDescription, uniqueTypes, maxRows, addLabel, emptyText, readOnly,
}: Props) {
  const update = (index: number, patch: Partial<CostLineRow>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const usedTypeIds = new Set(rows.map((row) => row.cost_type_id));
  const typeName = (id: number | null) => costTypes.find((type) => type.id === id)?.name ?? "Unknown cost";

  // Inactive or deleted types stay listed when a row already uses them
  const optionsFor = (row: CostLineRow) =>
    costTypes.filter((type) => (type.is_active && !type.deleted_at) || type.id === row.cost_type_id);

  const addRow = () => {
    const next = costTypes.find((type) => type.is_active && (!uniqueTypes || !usedTypeIds.has(type.id)));
    onChange([...rows, { key: newCostLineKey(), cost_type_id: next?.id ?? null, description: "", amount: "" }]);
  };

  const err = (index: number, field: string) => errors[`${errorPrefix}.${index + errorOffset}.${field}`];

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm text-left">
          <thead className="bg-muted/50 text-muted-foreground text-xs">
            <tr>
              <th className="px-4 py-2 font-medium">COST</th>
              {withDescription && <th className="px-4 py-2 font-medium">NOTE</th>}
              <th className="px-4 py-2 font-medium w-40">{amountLabel}</th>
              {multiplier !== undefined && <th className="px-4 py-2 font-medium text-right">TOTAL</th>}
              {!readOnly && <th className="px-2 py-2 w-10"></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-4 text-center text-muted-foreground">{emptyText}</td>
              </tr>
            ) : (
              rows.map((row, index) => (
                <tr key={row.key}>
                  <td className="px-4 py-2 align-top">
                    {readOnly ? (
                      <span>{typeName(row.cost_type_id)}</span>
                    ) : (
                      <select
                        value={row.cost_type_id ?? ""}
                        onChange={(e) => update(index, { cost_type_id: e.target.value ? Number(e.target.value) : null })}
                        className={`${selectClass} h-8 ${err(index, "cost_type_id") ? "border-red-500" : "border-input"}`}
                      >
                        <option value="">Select a cost...</option>
                        {optionsFor(row).map((type) => (
                          <option
                            key={type.id}
                            value={type.id}
                            disabled={uniqueTypes && type.id !== row.cost_type_id && usedTypeIds.has(type.id)}
                          >
                            {type.name}{!type.is_active ? " (inactive)" : ""}{type.deleted_at ? " (deleted)" : ""}
                          </option>
                        ))}
                      </select>
                    )}
                    {err(index, "cost_type_id") && <p className="text-xs text-destructive mt-1">{err(index, "cost_type_id")}</p>}
                  </td>
                  {withDescription && (
                    <td className="px-4 py-2 align-top">
                      {readOnly ? (
                        <span className="text-muted-foreground">{row.description || "-"}</span>
                      ) : (
                        <Input
                          className="h-8"
                          placeholder="e.g. Tuk to the cutter"
                          maxLength={255}
                          value={row.description}
                          onChange={(e) => update(index, { description: e.target.value })}
                        />
                      )}
                    </td>
                  )}
                  <td className="px-4 py-2 align-top">
                    {readOnly ? (
                      <span>{formatMoney(row.amount || 0)}</span>
                    ) : (
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        className={`h-8 ${err(index, "amount") ? "border-red-500 focus-visible:ring-red-500" : ""}`}
                        value={row.amount}
                        onChange={(e) => update(index, { amount: e.target.value })}
                      />
                    )}
                    {err(index, "amount") && <p className="text-xs text-destructive mt-1">{err(index, "amount")}</p>}
                  </td>
                  {multiplier !== undefined && (
                    <td className="px-4 py-2 align-top text-right whitespace-nowrap">
                      {formatMoney((Number(row.amount) || 0) * multiplier)}
                    </td>
                  )}
                  {!readOnly && (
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
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {!readOnly && (
        <Button type="button" variant="outline" size="sm" onClick={addRow} disabled={rows.length >= maxRows}>
          <Plus className="mr-1.5 h-4 w-4" /> {addLabel}
        </Button>
      )}
    </div>
  );
}
