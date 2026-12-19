import api from "@/lib/api";

// Must match WhatsappConversationConstant::STATUS_* on the backend
export const CHAT_STATUS = {
  BOT: 1,
  WAITING_STAFF: 2,
  WITH_STAFF: 3,
  CLOSED: 4,
} as const;

// Must match WhatsappMessageConstant::DIRECTION_* and SENDER_* on the backend
export const DIRECTION_IN = 1;
export const SENDER = { CUSTOMER: 1, BOT: 2, STAFF: 3 } as const;

// Must match WhatsappMessageConstant::STATUS_* on the backend
export const MESSAGE_STATUS = {
  RECEIVED: "received",
  SUGGESTED: "suggested",
  SENT: "sent",
  DELIVERED: "delivered",
  READ: "read",
  FAILED: "failed",
} as const;

// Must match WhatsappMessageConstant::MAX_BODY_LENGTH
export const MAX_REPLY_LENGTH = 4096;

// Must match WhatsappSettingConstant::BOT_MODE_* and INSTRUCTIONS_MAX_LENGTH
export const BOT_MODE = { OFF: 1, TRIAL: 2, LIVE: 3 } as const;
export const INSTRUCTIONS_MAX_LENGTH = 30000;

export interface WhatsappMessage {
  id: number;
  direction: number;
  sender: number;
  sender_label: string | null;
  // The sentBy relation replaces the column in the JSON
  sent_by: { id: number; name: string } | null;
  type: string;
  body: string | null;
  media_mime: string | null;
  media_name: string | null;
  media_size: number | null;
  has_media: boolean;
  is_viewable: boolean;
  status: string;
  error: string | null;
  created_at: string;
}

export interface WhatsappConversation {
  id: number;
  customer_id: number | null;
  customer: { id: number; code: string; name: string } | null;
  wa_id: string;
  phone: string;
  contact_name: string | null;
  status: number;
  status_label: string | null;
  handoff_reason: string | null;
  handoff_reason_label: string | null;
  handoff_summary: string | null;
  handed_off_at: string | null;
  // The assignedTo relation replaces the column in the JSON
  assigned_to: { id: number; name: string } | null;
  unread_count: number;
  last_message_at: string | null;
  last_inbound_at: string | null;
  reply_window_ends_at: string | null;
  can_reply: boolean;
  latest_message?: WhatsappMessage | null;
  messages?: WhatsappMessage[];
}

export interface WhatsappSummary {
  statuses: Record<string, number>;
  unread: number;
}

export function chatName(chat: WhatsappConversation): string {
  return chat.customer?.name || chat.contact_name || chat.phone;
}

export function messagePreview(message: WhatsappMessage | null | undefined): string {
  if (!message) return "";
  if (message.body) return message.body;
  if (message.type === "image") return "Photo";
  if (message.type === "document") return message.media_name || "File";
  if (message.type === "audio") return "Voice message";
  if (message.type === "video") return "Video";
  if (message.type === "location") return "Location";
  return "Message";
}

// Media needs the login token, so it is fetched as a blob rather than linked directly
export async function fetchMedia(chatId: number, messageId: number, download = false): Promise<string> {
  const res = await api.get(`/whatsapp-conversations/${chatId}/messages/${messageId}/media`, {
    params: download ? { download: 1 } : undefined,
    responseType: "blob",
  });
  return URL.createObjectURL(res.data as Blob);
}
