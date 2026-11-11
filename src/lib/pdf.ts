import { isAxiosError } from "axios";
import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";

// The PDF is fetched as a blob, so a JSON error body arrives as a Blob too
async function readError(err: unknown, fallback: string): Promise<string> {
  if (isAxiosError(err) && err.response?.data instanceof Blob) {
    try {
      const body = JSON.parse(await err.response.data.text());
      if (typeof body?.errors === "string") return body.errors;
      return body?.message || fallback;
    } catch {
      return fallback;
    }
  }
  return Object.values(fieldErrors(err))[0] || errorMessage(err, fallback);
}

/**
 * Opens a PDF from the API in a new tab. The API needs the auth header, so the PDF is fetched
 * as a blob. The tab is opened before any request, so the browser doesn't treat it as a pop-up;
 * `path` may be a promise, e.g. while the document is generated.
 * Resolves with an error message when it fails, or null.
 */
export async function openPdf(path: string | Promise<string>, fallbackError: string): Promise<string | null> {
  const tab = window.open("", "_blank");
  try {
    const res = await api.get(await path, { responseType: "blob" });
    const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
    if (tab) tab.location.href = url;
    else window.location.href = url;
    // Long enough for the tab to load it
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return null;
  } catch (err) {
    tab?.close();
    console.error(fallbackError, err);
    return readError(err, fallbackError);
  }
}

// Saves a PDF from the API under the given file name. Resolves with an error message when it fails, or null.
export async function downloadPdf(path: string, filename: string, fallbackError: string): Promise<string | null> {
  try {
    const res = await api.get(path, { params: { download: 1 }, responseType: "blob" });
    const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return null;
  } catch (err) {
    console.error(fallbackError, err);
    return readError(err, fallbackError);
  }
}
