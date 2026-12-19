import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { format, formatDistanceToNowStrict, isToday } from "date-fns";
import {
  ArrowLeft, Bot, Building, CheckCheck, Check, Clock, Copy, Download, FileText, Hand, Loader2,
  MessageCircle, RotateCcw, Search, Send, Sparkles, UserRound, X, AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import api from "@/lib/api";
import { cn } from "@/lib/utils";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { usePermission } from "@/hooks/usePermission";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import {
  CHAT_STATUS, DIRECTION_IN, MAX_REPLY_LENGTH, MESSAGE_STATUS, SENDER,
  chatName, fetchMedia, messagePreview,
  type WhatsappConversation, type WhatsappMessage, type WhatsappSummary,
} from "./whatsapp";

const PER_PAGE = 30;
const REFRESH_MS = 10000;

const TABS = [
  { value: String(CHAT_STATUS.WAITING_STAFF), label: "Needs staff" },
  { value: String(CHAT_STATUS.WITH_STAFF), label: "With staff" },
  { value: String(CHAT_STATUS.BOT), label: "Bot" },
  { value: String(CHAT_STATUS.CLOSED), label: "Closed" },
  { value: "all", label: "All" },
];

const statusStyles: Record<number, string> = {
  [CHAT_STATUS.BOT]: "bg-blue-50 text-blue-700 ring-blue-600/20",
  [CHAT_STATUS.WAITING_STAFF]: "bg-amber-50 text-amber-700 ring-amber-600/20",
  [CHAT_STATUS.WITH_STAFF]: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  [CHAT_STATUS.CLOSED]: "bg-muted text-muted-foreground ring-border",
};

function ChatStatusBadge({ chat }: { chat: WhatsappConversation }) {
  return (
    <span className={cn(
      "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
      statusStyles[chat.status],
    )}>
      {chat.status_label}
    </span>
  );
}

function listTime(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  return isToday(date) ? format(date, "HH:mm") : format(date, "dd MMM");
}

export default function WhatsappInbox() {
  const { user } = useAuth();
  const tenantId = getEffectiveTenantId(user);
  const canReply = usePermission("reply whatsapp conversation");

  const [tab, setTab] = useState(String(CHAT_STATUS.WAITING_STAFF));
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [chats, setChats] = useState<WhatsappConversation[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [loadingList, setLoadingList] = useState(true);
  const [summary, setSummary] = useState<WhatsappSummary | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const loadList = useCallback(async (pageToLoad: number, quiet = false) => {
    try {
      if (!quiet) setLoadingList(true);
      const params: Record<string, string | number> = { page: pageToLoad, per_page: PER_PAGE };
      if (tab !== "all") params.status = tab;
      if (appliedSearch) params.search = appliedSearch;
      const [listRes, summaryRes] = await Promise.all([
        api.get("/whatsapp-conversations", { params }),
        api.get("/whatsapp-conversations/summary"),
      ]);
      const payload = listRes.data?.data;
      const rows: WhatsappConversation[] = payload?.data ?? [];
      // A quiet refresh only replaces the first page, keeping any "load more" pages after it
      setChats((current) => (pageToLoad === 1
        ? (quiet ? [...rows, ...current.slice(rows.length).filter((c) => !rows.some((r) => r.id === c.id))] : rows)
        : [...current, ...rows.filter((r) => !current.some((c) => c.id === r.id))]));
      if (!quiet || pageToLoad !== 1) {
        setPage(pageToLoad);
        setLastPage(payload?.last_page ?? 1);
      }
      setSummary(summaryRes.data?.data ?? null);
    } catch (err) {
      if (!quiet) toast.error(errorMessage(err, "Failed to load WhatsApp chats"));
    } finally {
      if (!quiet) setLoadingList(false);
    }
  }, [tab, appliedSearch]);

  useEffect(() => {
    if (!tenantId) return;
    loadList(1);
    const timer = window.setInterval(() => loadList(1, true), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [tenantId, loadList]);

  if (!tenantId) {
    return (
      <Card className="flex flex-col items-center gap-3 p-10 text-center shadow-[var(--shadow-soft)]">
        <Building className="h-10 w-10 text-muted-foreground" />
        <p className="font-medium">Select a tenant first</p>
        <p className="text-sm text-muted-foreground">
          Use the tenant switcher in the header to choose which business's WhatsApp to open.
        </p>
      </Card>
    );
  }

  const count = (status: string) => (status === "all" ? null : summary?.statuses?.[status] ?? 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">WhatsApp</h1>
          <p className="text-sm text-muted-foreground">
            Customer chats. The AI assistant answers what it can and hands the rest to you here.
          </p>
        </div>
        <PermissionLink />
      </div>

      <Card className="flex h-[calc(100vh-11rem)] min-h-[520px] overflow-hidden shadow-[var(--shadow-soft)]">
        {/* Chat list */}
        <div className={cn(
          "flex w-full flex-col border-r md:w-[360px] md:shrink-0",
          selectedId !== null && "hidden md:flex",
        )}>
          <div className="space-y-3 border-b p-3">
            <Tabs value={tab} onValueChange={(value) => { setTab(value); setSelectedId(null); }}>
              <TabsList className="h-auto w-full flex-wrap justify-start">
                {TABS.map((t) => (
                  <TabsTrigger key={t.value} value={t.value} className="gap-1.5 text-xs">
                    {t.label}
                    {count(t.value) ? (
                      <span className={cn(
                        "rounded-full px-1.5 text-[10px] font-semibold",
                        t.value === String(CHAT_STATUS.WAITING_STAFF) ? "bg-amber-500 text-white" : "bg-muted-foreground/15",
                      )}>
                        {count(t.value)}
                      </span>
                    ) : null}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <form
              className="relative"
              onSubmit={(e) => { e.preventDefault(); setAppliedSearch(search.trim()); }}
            >
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, phone or customer"
                className="pl-8 pr-8"
              />
              {search && (
                <button
                  type="button"
                  className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                  onClick={() => { setSearch(""); setAppliedSearch(""); }}
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </form>
          </div>

          <div className="flex-1 overflow-y-auto">
            {loadingList ? (
              <div className="flex justify-center p-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
            ) : chats.length === 0 ? (
              <div className="flex flex-col items-center gap-2 p-10 text-center text-sm text-muted-foreground">
                <MessageCircle className="h-8 w-8" />
                No chats here.
              </div>
            ) : (
              <>
                {chats.map((chat) => (
                  <button
                    key={chat.id}
                    type="button"
                    onClick={() => setSelectedId(chat.id)}
                    className={cn(
                      "flex w-full flex-col gap-1 border-b px-4 py-3 text-left transition-colors hover:bg-muted/60",
                      selectedId === chat.id && "bg-muted",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn("truncate text-sm", chat.unread_count > 0 ? "font-semibold" : "font-medium")}>
                        {chatName(chat)}
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{listTime(chat.last_message_at)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs text-muted-foreground">
                        {chat.latest_message?.sender === SENDER.BOT && "Bot: "}
                        {chat.latest_message?.sender === SENDER.STAFF && "You: "}
                        {messagePreview(chat.latest_message)}
                      </span>
                      {chat.unread_count > 0 && (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 px-1.5 text-[10px] font-semibold text-white">
                          {chat.unread_count}
                        </span>
                      )}
                    </div>
                    {(tab === "all" || chat.handoff_reason_label) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {tab === "all" && <ChatStatusBadge chat={chat} />}
                        {chat.status === CHAT_STATUS.WAITING_STAFF && chat.handoff_reason_label && (
                          <span className="text-[11px] text-amber-700">{chat.handoff_reason_label}</span>
                        )}
                      </div>
                    )}
                  </button>
                ))}
                {page < lastPage && (
                  <div className="p-3">
                    <Button variant="outline" className="w-full" onClick={() => loadList(page + 1)}>Load more</Button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Chat */}
        <div className={cn("flex min-w-0 flex-1 flex-col", selectedId === null && "hidden md:flex")}>
          {selectedId === null ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
              <MessageCircle className="h-10 w-10" />
              Choose a chat
            </div>
          ) : (
            <ChatView
              key={selectedId}
              chatId={selectedId}
              canReply={canReply}
              onBack={() => setSelectedId(null)}
              onChanged={() => loadList(1, true)}
            />
          )}
        </div>
      </Card>
    </div>
  );
}

function PermissionLink() {
  const canViewSettings = usePermission("view whatsapp setting");
  if (!canViewSettings) return null;
  return (
    <Button variant="outline" asChild>
      <Link to="/settings?tab=whatsapp"><Bot className="mr-1.5 h-4 w-4" />Bot settings</Link>
    </Button>
  );
}

function ChatView({ chatId, canReply, onBack, onChanged }: {
  chatId: number;
  canReply: boolean;
  onBack: () => void;
  onChanged: () => void;
}) {
  const [chat, setChat] = useState<WhatsappConversation | null>(null);
  const [loading, setLoading] = useState(true);
  const [reply, setReply] = useState("");
  const [replyError, setReplyError] = useState("");
  const [sending, setSending] = useState(false);
  const [updating, setUpdating] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastMessageId = useRef<number | null>(null);

  const load = useCallback(async (quiet = false) => {
    try {
      const res = await api.get(`/whatsapp-conversations/${chatId}`);
      const data: WhatsappConversation = res.data?.data;
      setChat(data);
      if (!quiet) onChanged();
    } catch (err) {
      if (!quiet) toast.error(errorMessage(err, "Failed to load the chat"));
    } finally {
      setLoading(false);
    }
  // onChanged only refreshes the list; leaving it out keeps the timer from restarting
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId]);

  useEffect(() => {
    load();
    const timer = window.setInterval(() => load(true), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  // Scroll to the bottom when a new message arrives
  useEffect(() => {
    const last = chat?.messages?.[chat.messages.length - 1]?.id ?? null;
    if (last !== lastMessageId.current) {
      lastMessageId.current = last;
      bottomRef.current?.scrollIntoView({ block: "end" });
    }
  }, [chat]);

  async function changeStatus(status: number, success: string) {
    try {
      setUpdating(true);
      await api.put(`/whatsapp-conversations/${chatId}/status`, { status });
      toast.success(success);
      await load();
    } catch (err) {
      const errors = fieldErrors(err);
      toast.error(errors.status || errorMessage(err, "Failed to update the chat"));
    } finally {
      setUpdating(false);
    }
  }

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const body = reply.trim();
    if (!body) return;
    try {
      setSending(true);
      setReplyError("");
      await api.post(`/whatsapp-conversations/${chatId}/messages`, { body });
      setReply("");
      await load();
    } catch (err) {
      const errors = fieldErrors(err);
      setReplyError(errors.body || "");
      toast.error(errors.body || errorMessage(err, "Failed to send the reply"));
    } finally {
      setSending(false);
    }
  }

  if (loading || !chat) {
    return (
      <div className="flex flex-1 items-center justify-center">
        {loading ? <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /> : null}
      </div>
    );
  }

  const messages = chat.messages ?? [];
  const isClosed = chat.status === CHAT_STATUS.CLOSED;

  return (
    <>
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
        <Button variant="ghost" size="icon" className="md:hidden" onClick={onBack} aria-label="Back to chats">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-semibold">{chatName(chat)}</span>
            <ChatStatusBadge chat={chat} />
          </div>
          <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
            <span>{chat.phone}</span>
            {chat.contact_name && chat.customer && <span>WhatsApp: {chat.contact_name}</span>}
            {chat.customer
              ? <span>Customer {chat.customer.code}</span>
              : <span>Not a saved customer</span>}
            {chat.assigned_to && <span>With {chat.assigned_to.name}</span>}
          </div>
        </div>
        {canReply && (
          <div className="flex flex-wrap gap-2">
            {chat.status !== CHAT_STATUS.WITH_STAFF && !isClosed && (
              <Button size="sm" variant="outline" disabled={updating}
                onClick={() => changeStatus(CHAT_STATUS.WITH_STAFF, "You have taken over this chat")}>
                <Hand className="mr-1.5 h-4 w-4" />Take over
              </Button>
            )}
            {chat.status !== CHAT_STATUS.BOT && (
              <Button size="sm" variant="outline" disabled={updating}
                onClick={() => changeStatus(CHAT_STATUS.BOT, "The bot is answering this chat again")}>
                <Bot className="mr-1.5 h-4 w-4" />Give to bot
              </Button>
            )}
            {isClosed ? (
              <Button size="sm" variant="outline" disabled={updating}
                onClick={() => changeStatus(CHAT_STATUS.WITH_STAFF, "Chat opened")}>
                <RotateCcw className="mr-1.5 h-4 w-4" />Reopen
              </Button>
            ) : (
              <Button size="sm" variant="outline" disabled={updating}
                onClick={() => changeStatus(CHAT_STATUS.CLOSED, "Chat closed")}>
                <Check className="mr-1.5 h-4 w-4" />Close
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Why the bot handed over */}
      {chat.status === CHAT_STATUS.WAITING_STAFF && (chat.handoff_reason_label || chat.handoff_summary) && (
        <div className="flex gap-2 border-b bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <span className="font-medium">{chat.handoff_reason_label ?? "Needs staff"}</span>
            {chat.handed_off_at && (
              <span className="text-amber-700"> · {formatDistanceToNowStrict(new Date(chat.handed_off_at))} ago</span>
            )}
            {chat.handoff_summary && <p className="mt-0.5 text-amber-800">{chat.handoff_summary}</p>}
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 space-y-2 overflow-y-auto bg-[#efeae2] px-4 py-4 dark:bg-muted/30">
        {messages.length === 0 && (
          <p className="text-center text-sm text-muted-foreground">No messages yet.</p>
        )}
        {messages.map((message, index) => {
          const previous = messages[index - 1];
          const showDay = !previous
            || format(new Date(previous.created_at), "yyyy-MM-dd") !== format(new Date(message.created_at), "yyyy-MM-dd");
          return (
            <div key={message.id}>
              {showDay && (
                <div className="my-3 text-center">
                  <span className="rounded-md bg-white/80 px-2 py-1 text-[11px] text-muted-foreground shadow-sm dark:bg-background">
                    {isToday(new Date(message.created_at)) ? "Today" : format(new Date(message.created_at), "dd MMM yyyy")}
                  </span>
                </div>
              )}
              <MessageBubble
                chatId={chat.id}
                message={message}
                onUseSuggestion={canReply && chat.can_reply ? (text) => setReply(text) : undefined}
              />
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Reply */}
      {canReply && (
        chat.can_reply ? (
          <form onSubmit={send} className="border-t p-3">
            <div className="flex items-end gap-2">
              <Textarea
                value={reply}
                onChange={(e) => { setReply(e.target.value); setReplyError(""); }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
                }}
                rows={2}
                maxLength={MAX_REPLY_LENGTH}
                placeholder="Type a reply. Enter to send, Shift+Enter for a new line"
                className={cn("min-h-[44px] resize-none", replyError && "border-red-500 focus-visible:ring-red-500")}
                disabled={sending}
              />
              <Button type="submit" size="icon" className="h-11 w-11 shrink-0" disabled={sending || !reply.trim()}
                aria-label="Send">
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </div>
            <div className="mt-1.5 flex justify-between gap-2 text-[11px] text-muted-foreground">
              <span className={replyError ? "text-destructive" : ""}>
                {replyError || (chat.status !== CHAT_STATUS.WITH_STAFF
                  ? "Sending a reply takes this chat over from the bot."
                  : "")}
              </span>
              {chat.reply_window_ends_at && (
                <span className="flex shrink-0 items-center gap-1">
                  <Clock className="h-3 w-3" />
                  Can reply for {formatDistanceToNowStrict(new Date(chat.reply_window_ends_at))}
                </span>
              )}
            </div>
          </form>
        ) : (
          <div className="border-t bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
            WhatsApp only allows replies within 24 hours of the customer's last message.
            The customer has to message again before you can reply here.
          </div>
        )
      )}
    </>
  );
}

function MessageBubble({ chatId, message, onUseSuggestion }: {
  chatId: number;
  message: WhatsappMessage;
  onUseSuggestion?: (text: string) => void;
}) {
  const inbound = message.direction === DIRECTION_IN;
  const suggested = message.status === MESSAGE_STATUS.SUGGESTED;
  const failed = message.status === MESSAGE_STATUS.FAILED;

  return (
    <div className={cn("flex", inbound ? "justify-start" : "justify-end")}>
      <div className={cn(
        "max-w-[85%] rounded-lg px-3 py-2 text-sm shadow-sm sm:max-w-[70%]",
        inbound && "bg-white dark:bg-background",
        !inbound && !suggested && "bg-[#d9fdd3] dark:bg-emerald-950",
        suggested && "border border-dashed border-violet-400 bg-violet-50 dark:bg-violet-950/40",
      )}>
        {!inbound && (
          <div className="mb-0.5 flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
            {message.sender === SENDER.BOT
              ? <><Sparkles className="h-3 w-3" />{suggested ? "Bot suggestion (not sent)" : "Bot"}</>
              : <><UserRound className="h-3 w-3" />{message.sent_by?.name ?? "Staff"}</>}
          </div>
        )}

        {message.has_media && <MediaAttachment chatId={chatId} message={message} />}
        {!message.has_media && inbound && message.type !== "text" && message.type !== "location" && (
          <p className="italic text-muted-foreground">
            {message.error ? `${messagePreview(message)} (could not be downloaded)` : messagePreview(message)}
          </p>
        )}

        {message.body && <p className="whitespace-pre-wrap break-words">{message.body}</p>}

        <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-muted-foreground">
          {format(new Date(message.created_at), "HH:mm")}
          {!inbound && !suggested && <DeliveryTick status={message.status} />}
        </div>

        {failed && (
          <p className="mt-1 text-[11px] text-destructive">Not delivered{message.error ? `: ${message.error}` : ""}</p>
        )}
        {suggested && onUseSuggestion && message.body && (
          <Button type="button" size="sm" variant="ghost" className="mt-1 h-7 px-2 text-xs text-violet-700"
            onClick={() => onUseSuggestion(message.body ?? "")}>
            <Copy className="mr-1 h-3 w-3" />Use as reply
          </Button>
        )}
      </div>
    </div>
  );
}

function DeliveryTick({ status }: { status: string }) {
  if (status === MESSAGE_STATUS.READ) return <CheckCheck className="h-3.5 w-3.5 text-sky-500" />;
  if (status === MESSAGE_STATUS.DELIVERED) return <CheckCheck className="h-3.5 w-3.5" />;
  if (status === MESSAGE_STATUS.SENT) return <Check className="h-3.5 w-3.5" />;
  if (status === MESSAGE_STATUS.FAILED) return <AlertTriangle className="h-3.5 w-3.5 text-destructive" />;
  return null;
}

function MediaAttachment({ chatId, message }: { chatId: number; message: WhatsappMessage }) {
  const isImage = message.is_viewable && (message.media_mime ?? "").startsWith("image/");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    if (!isImage) return;
    let url: string | null = null;
    let cancelled = false;
    fetchMedia(chatId, message.id)
      .then((objectUrl) => {
        url = objectUrl;
        if (cancelled) URL.revokeObjectURL(objectUrl);
        else setImageUrl(objectUrl);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [chatId, message.id, isImage]);

  async function open(download: boolean) {
    try {
      setOpening(true);
      const url = await fetchMedia(chatId, message.id, download || !message.is_viewable);
      if (download || !message.is_viewable) {
        const link = document.createElement("a");
        link.href = url;
        link.download = message.media_name || "file";
        link.click();
      } else {
        window.open(url, "_blank", "noopener");
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to open the file"));
    } finally {
      setOpening(false);
    }
  }

  if (isImage) {
    return (
      <button type="button" onClick={() => open(false)} className="mb-1 block">
        {imageUrl
          ? <img src={imageUrl} alt={message.media_name ?? "Photo"} className="max-h-64 rounded-md object-contain" />
          : <div className="flex h-32 w-48 items-center justify-center rounded-md bg-muted"><Loader2 className="h-4 w-4 animate-spin" /></div>}
      </button>
    );
  }

  return (
    <div className="mb-1 flex items-center gap-2 rounded-md bg-black/5 px-2 py-1.5">
      <FileText className="h-5 w-5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate text-xs">{message.media_name || messagePreview(message)}</span>
      {message.is_viewable && (
        <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={opening} onClick={() => open(false)}>
          Open
        </Button>
      )}
      <Button type="button" size="icon" variant="ghost" className="h-7 w-7" disabled={opening} onClick={() => open(true)}
        aria-label="Download">
        <Download className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

