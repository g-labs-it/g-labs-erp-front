import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertTriangle, ChevronDown, ChevronUp, Plus, Split, Trash2 } from "lucide-react";
import { formatMoney, formatQty, selectClass } from "@/pages/catalogue/catalogue";
import {
  CHARGE_PER_BATCH,
  CHARGE_PER_UNIT,
  CHARGE_SALARY,
  CHARGE_TYPES,
  CostLineRow,
  CostType,
  StepSupplier,
  lineTotal,
  lineUnits,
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
  // What "Done by" shows when no supplier is picked: In-house on a production order; a recipe only
  // suggests, so it leaves the choice to the production order
  noSupplierLabel?: string;
  // Production: a QTY column and a Split button, so a per-unit step can be shared between suppliers
  // (or a supplier and in-house) at their own rates; needs `multiplier` (the batch quantity)
  withSplit?: boolean;
}

// Editable table of cost lines (cost type + amount, optionally a description)
export default function CostLinesEditor({
  rows, onChange, costTypes, errors, errorPrefix, errorOffset = 0, amountLabel, multiplier, withChargeType,
  withDescription, uniqueTypes, maxRows, addLabel, emptyText, readOnly, suppliers, noSupplierLabel = "In-house", withSplit,
}: Props) {
  const batch = multiplier ?? 0;
  const splitting = Boolean(withSplit) && multiplier !== undefined;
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

  const isPerUnit = (row: CostLineRow) => chargeOf(row) === CHARGE_PER_UNIT;
  // A per-batch line given a quantity is part of a split step (150 for one amount); without one it's
  // a setup charge and doesn't count towards the units
  const hasBatchUnits = (row: CostLineRow) => chargeOf(row) === CHARGE_PER_BATCH && !!row.quantity;
  const countsUnits = (row: CostLineRow) => isPerUnit(row) || hasBatchUnits(row);

  // Splits a per-unit line in two: this one keeps half (rounded up), a copy below takes the rest for
  // another supplier (in-house to start) at the same rate, ready to change. The copy is a new line, so
  // it must not carry the saved line's id (or its lock), or saving would overwrite the original with it
  const split = (index: number) => {
    const row = rows[index];
    const units = lineUnits(row, batch);
    const first = Math.ceil(units / 2);
    const rest = Math.round((units - first) * 1000) / 1000;
    if (rest <= 0) return;
    const { id: _savedId, locked: _locked, ...line } = row;
    const copy: CostLineRow = { ...line, key: newCostLineKey(), supplier_id: null, description: "", quantity: String(rest) };
    const next = rows.map((r, i) => (i === index ? { ...r, quantity: String(first) } : r));
    next.splice(index + 1, 0, copy);
    onChange(next);
  };

  // Per-unit steps whose lines don't cover the batch exactly, for the warning under the table
  const coverage = splitting
    ? Array.from(new Set(rows.filter(countsUnits).map((row) => row.cost_type_id)))
      .filter((typeId): typeId is number => typeId !== null)
      .map((typeId) => {
        const lines = rows.filter((row) => countsUnits(row) && row.cost_type_id === typeId);
        const covered = Math.round(lines.reduce((sum, row) => sum + lineUnits(row, batch), 0) * 1000) / 1000;
        return { typeId, covered, lines: lines.length };
      })
      .filter((step) => step.covered !== batch)
    : [];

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
              {splitting && <th className="px-4 py-2 font-medium w-28" title="Units this line covers; empty is the whole batch">QTY</th>}
              <th className="px-4 py-2 font-medium w-40">{amountLabel}</th>
              {multiplier !== undefined && <th className="px-4 py-2 font-medium text-right">TOTAL</th>}
              {!readOnly && <th className="px-2 py-2 w-24"></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-4 text-center text-muted-foreground">{emptyText}</td>
              </tr>
            ) : (
              rows.map((row, index) => {
                // A locked line (done, or on a supplier bill) keeps its values and can only be moved
                const fixed = readOnly || Boolean(row.locked);
                return (
                <tr key={row.key}>
                  <td className="px-4 py-2 align-top">
                    {fixed ? (
                      <div>
                        <span>{typeName(row.cost_type_id)}</span>
                        {row.locked && <div className="text-xs text-muted-foreground">{row.locked}</div>}
                      </div>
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
                        disabled={fixed}
                        onChange={(e) => {
                          const supplierId = e.target.value ? Number(e.target.value) : null;
                          // A supplier is paid per unit or per batch, never by salary
                          update(index, { supplier_id: supplierId, ...(supplierId && chargeOf(row) === CHARGE_SALARY ? { type: CHARGE_PER_UNIT } : {}) });
                        }}
                        className={`${selectClass} h-8 ${err(index, "supplier_id") ? "border-red-500" : "border-input"}`}
                      >
                        <option value="">{noSupplierLabel}</option>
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
                      {fixed ? (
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
                      {fixed ? (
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
                  {splitting && (
                    <td className="px-4 py-2 align-top">
                      {chargeOf(row) === CHARGE_SALARY ? (
                        <span className="text-xs text-muted-foreground">-</span>
                      ) : fixed ? (
                        <span>{isPerUnit(row) || row.quantity ? formatQty(lineUnits(row, batch)) : "-"}</span>
                      ) : (
                        <Input
                          type="number"
                          min="0"
                          step="any"
                          aria-label="Quantity"
                          // Per unit: empty is the whole batch. Per batch: only when part of a split step
                          placeholder={isPerUnit(row) ? formatQty(batch) : "Optional"}
                          title={isPerUnit(row) ? "Units this line covers; empty is the whole batch" : "Units this amount covers, when the step is split"}
                          className={`h-8 ${err(index, "quantity") ? "border-red-500 focus-visible:ring-red-500" : ""}`}
                          value={row.quantity ?? ""}
                          onChange={(e) => update(index, { quantity: e.target.value })}
                        />
                      )}
                      {err(index, "quantity") && <p className="text-xs text-destructive mt-1">{err(index, "quantity")}</p>}
                    </td>
                  )}
                  <td className="px-4 py-2 align-top">
                    {chargeOf(row) === CHARGE_SALARY ? (
                      <span className="text-xs text-muted-foreground" title="Paid by monthly salary, not a product cost">Salary</span>
                    ) : fixed ? (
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
                      {splitting && isPerUnit(row) && !row.locked && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-7"
                          title="Split between suppliers"
                          aria-label="Split between suppliers"
                          disabled={rows.length >= maxRows || lineUnits(row, batch) < 2}
                          onClick={() => split(index)}
                        >
                          <Split className="h-4 w-4" />
                        </Button>
                      )}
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
                      {!row.locked && (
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
                      )}
                    </td>
                  )}
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {coverage.map((step) => (
        <p key={step.typeId} className={`flex items-center gap-1.5 text-xs ${step.covered > batch ? "text-destructive" : "text-amber-600 dark:text-amber-400"}`}>
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          {typeName(step.typeId)}: {step.lines > 1 ? "the lines cover" : "this line covers"} {formatQty(step.covered)} of the {formatQty(batch)} being made
          {step.covered > batch ? ". Lower a quantity." : ". The rest won't be done."}
        </p>
      ))}
      {!readOnly && (
        <Button type="button" variant="outline" size="sm" onClick={addRow} disabled={rows.length >= maxRows}>
          <Plus className="mr-1.5 h-4 w-4" /> {addLabel}
        </Button>
      )}
    </div>
  );
}
