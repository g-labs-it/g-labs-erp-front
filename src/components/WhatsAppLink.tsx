import { MessageCircle } from "lucide-react";
import { whatsappUrl } from "@/lib/phone";

interface WhatsAppLinkProps {
  phone: string | null | undefined;
  className?: string;
}

// Opens a WhatsApp chat with the number in WhatsApp Web or the app; renders nothing for a number it can't link
export default function WhatsAppLink({ phone, className = "" }: WhatsAppLinkProps) {
  const url = whatsappUrl(phone);
  if (!url) return null;

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={`Chat on WhatsApp (${phone})`}
      aria-label={`Chat on WhatsApp with ${phone}`}
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex items-center justify-center rounded-full p-0.5 text-[#25D366] hover:bg-[#25D366]/10 hover:text-[#1da851] transition-colors align-middle ${className}`}
    >
      <MessageCircle className="h-3.5 w-3.5" />
    </a>
  );
}
