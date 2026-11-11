// Phone numbers are stored in the local 10-digit format (0771234567), see PhoneNumberHelper on the backend.

// A wa.me link that opens a WhatsApp chat with the number (94771234567), or null if it isn't a Sri Lankan mobile/landline number
export function whatsappUrl(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (/^0\d{9}$/.test(digits)) return `https://wa.me/94${digits.slice(1)}`;
  if (/^94\d{9}$/.test(digits)) return `https://wa.me/${digits}`;
  return null;
}
