import { isAxiosError } from "axios";

interface ErrorBody {
  message?: string;
  errors?: Record<string, string[] | string> | string;
}

function body(err: unknown): ErrorBody | undefined {
  return isAxiosError<ErrorBody>(err) ? err.response?.data : undefined;
}

// Flattens a Laravel 422 `errors` object ({ field: [messages] }) into { field: firstMessage }.
export function fieldErrors(err: unknown): Record<string, string> {
  const errors = body(err)?.errors;
  if (!errors || typeof errors !== "object") return {};
  const result: Record<string, string> = {};
  Object.keys(errors).forEach((key) => {
    const value = errors[key];
    result[key] = Array.isArray(value) ? value[0] : String(value);
  });
  return result;
}

// Prefers the backend's own message (e.g. "Switch to a tenant before managing tenant data.")
// over the generic envelope message for intentional 4xx errors.
export function errorMessage(err: unknown, fallback: string): string {
  const data = body(err);
  if (typeof data?.errors === "string") return data.errors;
  return data?.message || fallback;
}
