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

/**
 * Opens any file from the API (an image or a PDF) in a new tab, with the type the API sends.
 * Like openPdf(), the tab is opened before the request so it isn't treated as a pop-up.
 * Resolves with an error message when it fails, or null.
 */
export async function openFile(path: string, fallbackError: string): Promise<string | null> {
  const tab = window.open("", "_blank");
  try {
    const res = await api.get(path, { responseType: "blob" });
    const url = URL.createObjectURL(res.data as Blob);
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

// Saves any file from the API under the given file name. Resolves with an error message when it fails, or null.
export async function downloadFile(path: string, filename: string, fallbackError: string): Promise<string | null> {
  try {
    const res = await api.get(path, { params: { download: 1 }, responseType: "blob" });
    const url = URL.createObjectURL(res.data as Blob);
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

// The hidden frame of the last printed PDF; replaced on the next print, since the print dialog may still be reading it
let printFrame: { frame: HTMLIFrameElement; url: string } | null = null;

/**
 * Opens the browser's print dialog for a PDF from the API, through a hidden frame, so nothing
 * opens in a new tab. If the browser won't print from the frame, the PDF opens in a new tab instead.
 * Resolves with an error message when it fails, or null.
 */
export async function printPdf(path: string, fallbackError: string): Promise<string | null> {
  try {
    const res = await api.get(path, { responseType: "blob" });
    const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));

    if (printFrame) {
      printFrame.frame.remove();
      URL.revokeObjectURL(printFrame.url);
    }

    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
    frame.onload = () => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
      } catch {
        window.open(url, "_blank");
      }
    };
    frame.src = url;
    document.body.appendChild(frame);
    printFrame = { frame, url };
    return null;
  } catch (err) {
    console.error(fallbackError, err);
    return readError(err, fallbackError);
  }
}
