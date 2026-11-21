import { useState } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { formatMoney } from "@/pages/catalogue/catalogue";
import { formatDate } from "@/pages/orders/orders";
import {
  MONEY_OUT_EXPENSE,
  MONEY_OUT_PRODUCTION_EXTRA,
  MONEY_OUT_PURCHASE_PAYMENT,
  MONEY_OUT_SUPPLIER_BILL_PAYMENT,
  MoneyOutReport as Report,
  MoneyOutRow,
} from "./reports";

interface Props {
  report: Report;
}

const SOURCE_STYLES: Record<string, string> = {
  [MONEY_OUT_EXPENSE]: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300",
  [MONEY_OUT_PURCHASE_PAYMENT]: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
  [MONEY_OUT_SUPPLIER_BILL_PAYMENT]: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300",
  [MONEY_OUT_PRODUCTION_EXTRA]: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
};

const SHORT_LABELS: Record<string, string> = {
  [MONEY_OUT_EXPENSE]: "Expense",
  [MONEY_OUT_PURCHASE_PAYMENT]: "Purchase",
  [MONEY_OUT_SUPPLIER_BILL_PAYMENT]: "Supplier Bill",
  [MONEY_OUT_PRODUCTION_EXTRA]: "Production Extra",
};

// Where a row's document opens
function documentLink(row: MoneyOutRow): string | null {
  if (!row.document_id) return null;
  if (row.source === MONEY_OUT_PURCHASE_PAYMENT) return `/purchases?view=${row.document_id}`;
  if (row.source === MONEY_OUT_SUPPLIER_BILL_PAYMENT) return `/supplier-bills?view=${row.document_id}`;
  if (row.source === MONEY_OUT_PRODUCTION_EXTRA) return `/production?view=${row.document_id}`;
  return null;
}

// Every payment going out in the period, newest first, with a card per kind that also filters the list
export default function MoneyOutReport({ report }: Props) {
  const [source, setSource] = useState("");
  const rows = source ? report.rows.filter((row) => row.source === source) : report.rows;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <button type="button" onClick={() => setSource("")} className="text-left">
          <Card className={`p-5 h-full shadow-[var(--shadow-soft)] transition-shadow hover:shadow-[var(--shadow-elegant)] ${source === "" ? "ring-2 ring-primary" : ""}`}>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">All Money Out</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight">{formatMoney(report.total)}</p>
            <p className="text-xs text-muted-foreground">{report.rows.length} payments</p>
          </Card>
        </button>
        {report.sources.map((item) => (
          <button key={item.source} type="button" onClick={() => setSource(source === item.source ? "" : item.source)} className="text-left">
            <Card className={`p-5 h-full shadow-[var(--shadow-soft)] transition-shadow hover:shadow-[var(--shadow-elegant)] ${source === item.source ? "ring-2 ring-primary" : ""}`}>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{item.label}</p>
              <p className="mt-2 text-xl font-semibold tracking-tight">{formatMoney(item.total)}</p>
              <p className="text-xs text-muted-foreground">{item.count} {item.count === 1 ? "entry" : "entries"}</p>
            </Card>
          </button>
        ))}
      </div>

      <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-6 py-3 font-medium">DATE</th>
                <th className="px-6 py-3 font-medium">KIND</th>
                <th className="px-6 py-3 font-medium">FOR</th>
                <th className="px-6 py-3 font-medium">PAID BY</th>
                <th className="px-6 py-3 font-medium">REFERENCE / NOTE</th>
                <th className="px-6 py-3 font-medium text-right">AMOUNT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-muted-foreground">No money went out in this period.</td>
                </tr>
              ) : (
                rows.map((row) => {
                  const link = documentLink(row);
                  return (
                    <tr key={row.key} className="hover:bg-muted/30 transition-colors">
                      <td className="px-6 py-3 whitespace-nowrap">{formatDate(row.date)}</td>
                      <td className="px-6 py-3">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${SOURCE_STYLES[row.source] || ""}`}>
                          {SHORT_LABELS[row.source] ?? row.source}
                        </span>
                      </td>
                      <td className="px-6 py-3">
                        <div className="font-medium">{row.title || "-"}</div>
                        {row.document_code && (
                          link ? (
                            <Link to={link} className="font-mono text-xs text-primary hover:underline">{row.document_code}</Link>
                          ) : (
                            <span className="font-mono text-xs text-muted-foreground">{row.document_code}</span>
                          )
                        )}
                      </td>
                      <td className="px-6 py-3 whitespace-nowrap">
                        {row.payment_method_label ?? <span className="text-muted-foreground">-</span>}
                      </td>
                      <td className="px-6 py-3">
                        {row.reference && <div className="font-mono text-xs">{row.reference}</div>}
                        {row.note && <div className="text-xs text-muted-foreground line-clamp-2">{row.note}</div>}
                        {!row.reference && !row.note && <span className="text-muted-foreground">-</span>}
                      </td>
                      <td className="px-6 py-3 text-right whitespace-nowrap font-medium">{formatMoney(row.amount)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <p className="px-6 py-3 text-xs text-muted-foreground border-t border-border">
          Production extra costs are listed on the day the production order started. They're part of the product cost, so
          they're here for your cash records, not counted again as expenses.
        </p>
      </Card>
    </div>
  );
}
