/** wa.me link with a pre-filled message. The owner still taps "send" in WhatsApp. Safe in client components. */
export function waLink(wa: string, text: string): string {
  return `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
}
