import { useCallback, useEffect, useState } from "react";
import api from "@/lib/api";

// Business expense types (the API's Expense and ExpenseCategory)

export interface ExpenseCategory {
  id: number;
  name: string;
  is_active: number;
  deleted_at?: string | null;
}

export interface Expense {
  id: number;
  expense_category_id: number;
  expense_category?: ExpenseCategory | null;
  expense_date: string;
  amount: string | number;
  payment_method: number;
  payment_method_label?: string | null;
  reference: string | null;
  remarks: string | null;
  created_by?: { id: number; name: string } | null;
}

export interface ExpenseSummary {
  total: number;
  count: number;
  categories: { expense_category_id: number; name: string; total: number; count: number }[];
}

// Loads the tenant's expense categories, by name
export function useExpenseCategories(enabled: boolean) {
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/expense-categories");
      setCategories(res.data?.data || []);
    } catch (err) {
      console.error("Failed to load expense categories", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (enabled) reload();
  }, [enabled, reload]);

  return { categories, loading, reload };
}
