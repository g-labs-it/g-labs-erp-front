import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FileText, ImageIcon, Loader2, Paperclip, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { openFile } from "@/lib/pdf";
import { usePermission } from "@/hooks/usePermission";
import { formatDate } from "@/pages/orders/orders";
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_MAX_PER_PURCHASE,
  ATTACHMENT_MAX_SIZE_MB,
  PurchaseAttachment,
  attachmentError,
  formatFileSize,
  uploadPurchaseAttachments,
} from "./purchases";

interface PurchaseAttachmentsProps {
  purchaseId: number;
  attachments: PurchaseAttachment[];
  // Called after a file is uploaded or deleted, so the caller can reload the purchase
  onChanged: () => void;
}

// The scanned supplier invoices of a saved purchase: view, upload more, delete
export default function PurchaseAttachments({ purchaseId, attachments, onChanged }: PurchaseAttachmentsProps) {
  const canUpload = usePermission(["create purchase", "edit purchase"]);
  const canDelete = usePermission("edit purchase");
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [openingId, setOpeningId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const roomLeft = ATTACHMENT_MAX_PER_PURCHASE - attachments.length;

  const handleFiles = async (fileList: FileList | null) => {
    const files = Array.from(fileList ?? []);
    if (inputRef.current) inputRef.current.value = "";
    if (files.length === 0) return;

    const problem = files.map(attachmentError).find(Boolean);
    if (problem) {
      toast.error(problem);
      return;
    }
    if (files.length > roomLeft) {
      toast.error(`A purchase can have up to ${ATTACHMENT_MAX_PER_PURCHASE} files. You can add ${roomLeft} more.`);
      return;
    }

    try {
      setUploading(true);
      await uploadPurchaseAttachments(purchaseId, files);
      toast.success(files.length === 1 ? "File uploaded" : `${files.length} files uploaded`);
      onChanged();
    } catch (err) {
      console.error("Failed to upload files", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to upload files"));
    } finally {
      setUploading(false);
    }
  };

  const viewFile = async (attachment: PurchaseAttachment) => {
    setOpeningId(attachment.id);
    const error = await openFile(`/purchases/${purchaseId}/attachments/${attachment.id}`, "Failed to open the file");
    if (error) toast.error(error);
    setOpeningId(null);
  };

  const deleteFile = async (attachmentId: number) => {
    try {
      setDeleting(true);
      await api.delete(`/purchases/${purchaseId}/attachments/${attachmentId}`);
      toast.success("File deleted");
      setConfirmDeleteId(null);
      onChanged();
    } catch (err) {
      console.error("Failed to delete the file", err);
      toast.error(errorMessage(err, "Failed to delete the file"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <Paperclip className="h-4 w-4 text-muted-foreground" /> Supplier Invoice
        </h3>
        {canUpload && roomLeft > 0 && (
          <>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept={ATTACHMENT_ACCEPT}
              className="hidden"
              onChange={(e) => handleFiles(e.target.files)}
            />
            <Button size="sm" variant="outline" onClick={() => inputRef.current?.click()} disabled={uploading}>
              {uploading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Upload className="mr-1.5 h-4 w-4" />}
              Upload
            </Button>
          </>
        )}
      </div>

      {attachments.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-4 text-center text-sm text-muted-foreground">
          No scanned invoice yet. Upload JPG, PNG, WebP or PDF files (up to {ATTACHMENT_MAX_SIZE_MB} MB each).
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {attachments.map((attachment) => {
            const isPdf = attachment.mime_type === "application/pdf";
            return (
              <li key={attachment.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                {isPdf ? (
                  <FileText className="h-4 w-4 shrink-0 text-red-500" />
                ) : (
                  <ImageIcon className="h-4 w-4 shrink-0 text-blue-500" />
                )}
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    className="block max-w-full truncate text-left font-medium text-primary hover:underline disabled:opacity-60"
                    onClick={() => viewFile(attachment)}
                    disabled={openingId === attachment.id}
                    title={`View ${attachment.original_name}`}
                  >
                    {attachment.original_name}
                  </button>
                  <div className="text-xs text-muted-foreground">
                    {formatFileSize(attachment.size)} · {formatDate(attachment.created_at)}
                    {attachment.created_by ? ` · ${attachment.created_by.name}` : ""}
                  </div>
                </div>
                {openingId === attachment.id && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                {canDelete && (
                  confirmDeleteId === attachment.id ? (
                    <span className="inline-flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="destructive"
                        className="h-7 px-2"
                        onClick={() => deleteFile(attachment.id)}
                        disabled={deleting}
                      >
                        {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Delete"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2"
                        onClick={() => setConfirmDeleteId(null)}
                        disabled={deleting}
                      >
                        Keep
                      </Button>
                    </span>
                  ) : (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-red-500 hover:text-red-600"
                      title="Delete file"
                      onClick={() => setConfirmDeleteId(attachment.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
