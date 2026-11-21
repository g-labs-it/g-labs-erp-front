import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Download, Eye, File as FileIcon, FileText, ImageIcon, Loader2, Paperclip, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage } from "@/lib/apiErrors";
import { downloadFile, openFile } from "@/lib/pdf";
import { usePermission } from "@/hooks/usePermission";
import { formatFileSize } from "@/pages/purchases/purchases";
import { OrderAttachment, formatDate } from "./orders";
import {
  ARTWORK_ACCEPT,
  ARTWORK_MAX_PER_ORDER,
  ARTWORK_MAX_SIZE_MB,
  ARTWORK_TYPES_LABEL,
  artworkError,
  artworkKind,
  uploadOrderAttachments,
} from "./orderAttachments";

function ArtworkIcon({ name }: { name: string }) {
  const kind = artworkKind(name);
  if (kind === "image") return <ImageIcon className="h-4 w-4 shrink-0 text-blue-500" />;
  if (kind === "pdf") return <FileText className="h-4 w-4 shrink-0 text-red-500" />;
  return <FileIcon className="h-4 w-4 shrink-0 text-muted-foreground" />;
}

// Checks picked files against the type, size and count limits; shows the problem and returns null when any fails
function checkPicked(fileList: FileList | null, roomLeft: number): File[] | null {
  const files = Array.from(fileList ?? []);
  if (files.length === 0) return null;
  const problem = files.map(artworkError).find(Boolean);
  if (problem) {
    toast.error(problem);
    return null;
  }
  if (files.length > roomLeft) {
    toast.error(`An order can have up to ${ARTWORK_MAX_PER_ORDER} files. You can add ${roomLeft} more.`);
    return null;
  }
  return files;
}

interface PendingArtworksProps {
  files: File[];
  onChange: (files: File[]) => void;
}

// Artworks picked on a new order; they are uploaded once the order is saved
export function PendingArtworks({ files, onChange }: PendingArtworksProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const roomLeft = ARTWORK_MAX_PER_ORDER - files.length;

  const pick = (fileList: FileList | null) => {
    const picked = checkPicked(fileList, roomLeft);
    if (inputRef.current) inputRef.current.value = "";
    if (picked) onChange([...files, ...picked]);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <Paperclip className="h-4 w-4 text-muted-foreground" /> Artworks
        </h3>
        <input ref={inputRef} type="file" multiple accept={ARTWORK_ACCEPT} className="hidden" onChange={(e) => pick(e.target.files)} />
        {roomLeft > 0 && (
          <Button type="button" size="sm" variant="outline" onClick={() => inputRef.current?.click()}>
            <Upload className="mr-1.5 h-4 w-4" /> Add Files
          </Button>
        )}
      </div>
      {files.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-4 text-center text-sm text-muted-foreground">
          Optional. Attach the customer's artworks: {ARTWORK_TYPES_LABEL}, up to {ARTWORK_MAX_SIZE_MB} MB each.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`} className="flex items-center gap-3 px-4 py-2 text-sm">
              <ArtworkIcon name={file.name} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{file.name}</div>
                <div className="text-xs text-muted-foreground">{formatFileSize(file.size)} · uploaded when you save</div>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-red-500 hover:text-red-600"
                title="Remove file"
                onClick={() => onChange(files.filter((_, i) => i !== index))}
              >
                <X className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface OrderAttachmentsProps {
  orderId: number;
  attachments: OrderAttachment[];
  // Called after a file is uploaded or deleted, so the caller can reload the order
  onChanged: () => void;
}

// The artworks of a saved order: view, download, upload more, delete
export default function OrderAttachments({ orderId, attachments, onChanged }: OrderAttachmentsProps) {
  const canUpload = usePermission(["create order", "edit order"]);
  const canDelete = usePermission("edit order");
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const roomLeft = ARTWORK_MAX_PER_ORDER - attachments.length;
  const fileUrl = (attachment: OrderAttachment) => `/orders/${orderId}/attachments/${attachment.id}`;

  const handleFiles = async (fileList: FileList | null) => {
    const files = checkPicked(fileList, roomLeft);
    if (inputRef.current) inputRef.current.value = "";
    if (!files) return;

    setUploading(true);
    const result = await uploadOrderAttachments(orderId, files);
    setUploading(false);
    if (result.uploaded > 0) {
      toast.success(result.uploaded === 1 ? "File uploaded successfully" : `${result.uploaded} files uploaded successfully`);
      onChanged();
    }
    result.failed.forEach((failure) => toast.error(`${failure.name}: ${failure.message}`));
  };

  const viewFile = async (attachment: OrderAttachment) => {
    setBusyId(attachment.id);
    const error = await openFile(fileUrl(attachment), "Failed to open the file");
    if (error) toast.error(error);
    setBusyId(null);
  };

  const saveFile = async (attachment: OrderAttachment) => {
    setBusyId(attachment.id);
    const error = await downloadFile(fileUrl(attachment), attachment.original_name, "Failed to download the file");
    if (error) toast.error(error);
    setBusyId(null);
  };

  const deleteFile = async (attachmentId: number) => {
    try {
      setDeleting(true);
      await api.delete(`/orders/${orderId}/attachments/${attachmentId}`);
      toast.success("File deleted successfully");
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
          <Paperclip className="h-4 w-4 text-muted-foreground" /> Artworks
          {attachments.length > 0 && <span className="font-normal text-muted-foreground">({attachments.length})</span>}
        </h3>
        {canUpload && roomLeft > 0 && (
          <>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept={ARTWORK_ACCEPT}
              className="hidden"
              onChange={(e) => handleFiles(e.target.files)}
            />
            <Button type="button" size="sm" variant="outline" onClick={() => inputRef.current?.click()} disabled={uploading}>
              {uploading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Upload className="mr-1.5 h-4 w-4" />}
              {uploading ? "Uploading..." : "Upload"}
            </Button>
          </>
        )}
      </div>

      {attachments.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-4 text-center text-sm text-muted-foreground">
          No artworks yet. Upload {ARTWORK_TYPES_LABEL} files (up to {ARTWORK_MAX_SIZE_MB} MB each).
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {attachments.map((attachment) => (
            <li key={attachment.id} className="flex items-center gap-3 px-4 py-2 text-sm">
              <ArtworkIcon name={attachment.original_name} />
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  className="block max-w-full truncate text-left font-medium text-primary hover:underline disabled:opacity-60"
                  onClick={() => (attachment.is_viewable ? viewFile(attachment) : saveFile(attachment))}
                  disabled={busyId === attachment.id}
                  title={`${attachment.is_viewable ? "View" : "Download"} ${attachment.original_name}`}
                >
                  {attachment.original_name}
                </button>
                <div className="text-xs text-muted-foreground">
                  {formatFileSize(attachment.size)} · {formatDate(attachment.created_at)}
                  {attachment.created_by ? ` · ${attachment.created_by.name}` : ""}
                </div>
              </div>
              {busyId === attachment.id && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
              {confirmDeleteId === attachment.id ? (
                <span className="inline-flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    className="h-7 px-2"
                    onClick={() => deleteFile(attachment.id)}
                    disabled={deleting}
                  >
                    {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Delete"}
                  </Button>
                  <Button
                    type="button"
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
                <span className="inline-flex items-center gap-1">
                  {attachment.is_viewable && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-muted-foreground hover:text-foreground border border-border rounded-lg transition-colors"
                      title="View"
                      onClick={() => viewFile(attachment)}
                      disabled={busyId === attachment.id}
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 border border-border hover:border-blue-200 dark:hover:border-blue-800 rounded-lg transition-colors"
                    title="Download"
                    onClick={() => saveFile(attachment)}
                    disabled={busyId === attachment.id}
                  >
                    <Download className="h-4 w-4" />
                  </Button>
                  {canDelete && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 border border-border hover:border-red-200 dark:hover:border-red-800 rounded-lg transition-colors"
                      title="Delete file"
                      onClick={() => setConfirmDeleteId(attachment.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
