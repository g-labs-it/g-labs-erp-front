import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { formatMoney, selectClass } from "@/pages/catalogue/catalogue";
import {
  CHARGE_PER_UNIT,
  CHARGE_SALARY,
  CHARGE_TYPES,
  CostLineRow,
  CostType,
  StepSupplier,
  lineTotal,
  newCostLineKey,
} from "./costTypes";

interface Props {
  rows: CostLineRow[];
  onChange: (rows: CostLineRow[]) => void;
  costTypes: CostType[];
  // Field errors, keyed like `${errorPrefix}.${index + errorOffset}.amount`
  errors: Record<string, string>;
  errorPrefix: string;
  errorOffset?: number;
  amountLabel: string;
  // Shows a total column: a per-unit amount × multiplier (the quantity), a per-batch amount as it is
  multiplier?: number;
  // A "Charged" column choosing per unit or per batch for each row
  withChargeType?: boolean;
  withDescription?: boolean;
  // A cost type may be used once (recipes; once per unit and once per batch with withChargeType)
  uniqueTypes?: boolean;
  maxRows: number;
  addLabel: string;
  emptyText: string;
  readOnly?: boolean;
  // A "Done by" column where a step can be given to a supplier (none: in-house)
  suppliers?: StepSupplier[];
}

// Editable table of cost lines (cost type + amount, optionally a description)
export default function CostLinesEditor({
  rows, onChange, costTypes, errors, errorPrefix, errorOffset = 0, amountLabel, multiplier, withChargeType,
  withDescription, uniqueTypes, maxRows, addLabel, emptyText, readOnly, suppliers,
}: Props) {
  // Inactive suppliers stay listed when a row already uses them
  const supplierOptions = (row: CostLineRow) =>
    (suppliers || []).filter((supplier) => supplier.is_active !== 0 || supplier.id === row.supplier_id);
  const update = (index: number, patch: Partial<CostLineRow>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  // Swaps a row with the one above (-1) or below (1); rows are saved in this order
  const move = (index: number, step: -1 | 1) => {
    const target = index + step;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  // A cost type is taken once per charge type
  const chargeOf = (row: CostLineRow) => row.type ?? CHARGE_PER_UNIT;
  const usedBy = (typeId: number, row: CostLineRow) =>
    rows.some((other) => other !== row && other.cost_type_id === typeId && chargeOf(other) === chargeOf(row));
  const usedTypeIds = new Set(rows.filter((row) => chargeOf(row) === CHARGE_PER_UNIT).map((row) => row.cost_type_id));
  const typeName = (id: number | null) => costTypes.find((type) => type.id === id)?.name ?? "Unknown cost";

  // Inactive or deleted types stay listed when a row already uses them
  const optionsFor = (row: CostLineRow) =>
    costTypes.filter((type) => (type.is_active && !type.deleted_at) || type.id === row.cost_type_id);

  const addRow = () => {
    const next = costTypes.find((type) => type.is_active && (!uniqueTypes || !usedTypeIds.has(type.id)));
    onChange([...rows, { key: newCostLineKey(), cost_type_id: next?.id ?? null, description: "", amount: "", type: CHARGE_PER_UNIT }]);
  };

  const err = (index: number, field: string) => errors[`${errorPrefix}.${index + errorOffset}.${field}`];

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm text-left">
          <thead className="bg-muted/50 text-muted-foreground text-xs">
            <tr>
              <th className="px-4 py-2 font-medium">STEP</th>
              {suppliers && <th className="px-4 py-2 font-medium w-48">DONE BY</th>}
              {withDescription && <th className="px-4 py-2 font-medium">NOTE</th>}
              {withChargeType && <th className="px-4 py-2 font-medium w-32">CHARGED</th>}
              <th className="px-4 py-2 font-medium w-40">{amountLabel}</th>
              {multiplier !== undefined && <th className="px-4 py-2 font-medium text-right">TOTAL</th>}
              {!readOnly && <th className="px-2 py-2 w-24"></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-4 text-center text-muted-foreground">{emptyText}</td>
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
                        <option value="">Select a step...</option>
                        {optionsFor(row).map((type) => (
                          <option
                            key={type.id}
                            value={type.id}
                            disabled={uniqueTypes && type.id !== row.cost_type_id && usedBy(type.id, row)}
                          >
                            {type.name}{!type.is_active ? " (inactive)" : ""}{type.deleted_at ? " (deleted)" : ""}
                          </option>
                        ))}
                      </select>
                    )}
                    {err(index, "cost_type_id") && <p className="text-xs text-destructive mt-1">{err(index, "cost_type_id")}</p>}
                  </td>
                  {suppliers && (
                    <td className="px-4 py-2 align-top">
                      <select
                        aria-label="Done by"
                        value={row.supplier_id ?? ""}
                        disabled={readOnly}
                        onChange={(e) => {
                          const supplierId = e.target.value ? Number(e.target.value) : null;
                          // A supplier is paid per unit or per batch, never by salary
                          update(index, { supplier_id: supplierId, ...(supplierId && chargeOf(row) === CHARGE_SALARY ? { type: CHARGE_PER_UNIT } : {}) });
                        }}
                        className={`${selectClass} h-8 ${err(index, "supplier_id") ? "border-red-500" : "border-input"}`}
                      >
                        <option value="">In-house</option>
                        {supplierOptions(row).map((supplier) => (
                          <option key={supplier.id} value={supplier.id}>
                            {supplier.name}{supplier.is_active === 0 ? " (inactive)" : ""}
                          </option>
                        ))}
                      </select>
                      {err(index, "supplier_id") && <p className="text-xs text-destructive mt-1">{err(index, "supplier_id")}</p>}
                    </td>
                  )}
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
                  {withChargeType && (
                    <td className="px-4 py-2 align-top">
                      {readOnly ? (
                        <span>{CHARGE_TYPES[chargeOf(row)]}</span>
                      ) : (
                        <select
                          aria-label="Charged"
                          value={chargeOf(row)}
                          onChange={(e) => {
                            const type = Number(e.target.value);
                            update(index, { type, ...(type === CHARGE_SALARY ? { amount: "0" } : {}) });
                          }}
                          className={`${selectClass} h-8 ${err(index, "type") ? "border-red-500" : "border-input"}`}
                        >
                          {Object.entries(CHARGE_TYPES).map(([value, label]) => (
                            // Salary is only for in-house steps
                            <option key={value} value={value} disabled={Number(value) === CHARGE_SALARY && Boolean(row.supplier_id)}>
                              {label}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                  )}
                  <td className="px-4 py-2 align-top">
                    {chargeOf(row) === CHARGE_SALARY ? (
                      <span className="text-xs text-muted-foreground" title="Paid by monthly salary, not a product cost">Salary</span>
                    ) : readOnly ? (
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
                    {err(index, "type") && <p className="text-xs text-destructive mt-1">{err(index, "type")}</p>}
                  </td>
                  {multiplier !== undefined && (
                    <td className="px-4 py-2 align-top text-right whitespace-nowrap">
                      {formatMoney(lineTotal(row, multiplier))}
                    </td>
                  )}
                  {!readOnly && (
                    <td className="px-2 py-2 align-top whitespace-nowrap">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-7"
                        title="Move up"
                        aria-label="Move up"
                        disabled={index === 0}
                        onClick={() => move(index, -1)}
                      >
                        <ChevronUp className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-7"
                        title="Move down"
                        aria-label="Move down"
                        disabled={index === rows.length - 1}
                        onClick={() => move(index, 1)}
                      >
                        <ChevronDown className="h-4 w-4" />
                      </Button>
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
