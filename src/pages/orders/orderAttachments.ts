import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";

// Customer artworks on an order (OrderAttachmentConstant)
export const ARTWORK_MAX_PER_ORDER = 20;
export const ARTWORK_MAX_SIZE_MB = 20;
const ARTWORK_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "gif", "pdf", "ai", "psd", "eps", "cdr", "svg", "zip"];
export const ARTWORK_ACCEPT = ARTWORK_EXTENSIONS.map((extension) => `.${extension}`).join(",");
export const ARTWORK_TYPES_LABEL = "Images, PDF, AI, PSD, EPS, CDR, SVG or ZIP";

const extensionOf = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";

// Why a picked file can't be uploaded, or null if it can
export function artworkError(file: File): string | null {
  if (!ARTWORK_EXTENSIONS.includes(extensionOf(file.name))) return `${file.name}: upload an image, PDF, AI, PSD, EPS, CDR, SVG or ZIP file.`;
  if (file.size > ARTWORK_MAX_SIZE_MB * 1024 * 1024) return `${file.name}: each file can be up to ${ARTWORK_MAX_SIZE_MB} MB.`;
  return null;
}

// The kind of icon to show for a file name
export function artworkKind(name: string): "image" | "pdf" | "other" {
  const extension = extensionOf(name);
  if (["jpg", "jpeg", "png", "webp", "gif"].includes(extension)) return "image";
  if (extension === "pdf") return "pdf";
  return "other";
}

export interface ArtworkUploadResult {
  uploaded: number;
  // File name and why it failed
  failed: { name: string; message: string }[];
}

// Uploads files to an order one at a time, so large artworks never exceed the server's request size
// limit and one bad file doesn't stop the rest
export async function uploadOrderAttachments(orderId: number, files: File[]): Promise<ArtworkUploadResult> {
  const result: ArtworkUploadResult = { uploaded: 0, failed: [] };
  for (const file of files) {
    const data = new FormData();
    data.append("files[]", file);
    try {
      await api.post(`/orders/${orderId}/attachments`, data);
      result.uploaded += 1;
    } catch (err) {
      console.error(`Failed to upload ${file.name}`, err);
      result.failed.push({ name: file.name, message: Object.values(fieldErrors(err))[0] || errorMessage(err, "upload failed") });
    }
  }
  return result;
}
