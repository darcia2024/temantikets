import { redirect } from "next/navigation";
import { SubmitButton } from "@/components/submit-button";

async function go(formData: FormData) {
  "use server";
  const code = String(formData.get("kode") ?? "")
    .trim()
    .toUpperCase();
  redirect(`/lacak/${encodeURIComponent(code || "-")}`);
}

/** The order code box, used on the lookup page and when a code is not found. */
export function LacakSearch({ className = "" }: { className?: string }) {
  return (
    <form action={go} className={`flex max-w-xl flex-col gap-2 sm:flex-row ${className}`}>
      <input
        name="kode"
        aria-label="Kode order"
        placeholder="Contoh: VOA-DES26-003-R4XA"
        required
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        className="min-h-12 w-full min-w-0 rounded-full bg-white px-5 text-base uppercase text-ink ring-1 ring-inset ring-ink/30 placeholder:normal-case placeholder:text-ink/50 focus:outline-none focus:ring-2 focus:ring-navy sm:flex-1"
      />
      <SubmitButton className="min-h-12 shrink-0 sm:px-10">Lacak</SubmitButton>
    </form>
  );
}
