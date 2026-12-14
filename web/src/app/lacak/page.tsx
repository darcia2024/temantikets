import Link from "next/link";
import { shortSteps } from "@/components/order-progress";
import { PublicShell } from "@/components/public-shell";
import { STUDENT_VISA_STEPS, VOA_PUBLIC_STEPS } from "@/lib/status";
import { siteInfo } from "@/lib/site-info";
import { waLink } from "@/lib/wa";
import { LacakSearch } from "./search";

export const metadata = {
  title: "Lacak Order",
  description:
    "Cek status order Visa on Arrival Mesir, Visa Entry Student, atau tiket yang sudah issued.",
};

const kinds = [
  {
    title: "Visa on Arrival Mesir",
    steps: shortSteps(VOA_PUBLIC_STEPS),
    code: "VOA-DES26-003-R4XA",
  },
  {
    title: "Visa Entry Student",
    steps: shortSteps(STUDENT_VISA_STEPS),
    code: "STUDENT-DES26-001-M4QT",
  },
  {
    title: "Tiket pesawat",
    steps: shortSteps(["issued", "berangkat", "selesai"]),
    code: "TIKET-DES26-007-K7PM",
  },
];

const link =
  "font-semibold text-brand-700 underline decoration-brand-300 decoration-2 underline-offset-4";

export default async function LacakForm() {
  const { ownerWa } = await siteInfo();
  return (
    <PublicShell
      top="Lacak order."
      bottom="Pantau tanpa perlu chat."
      lead="Masukkan kode order dari pesan WhatsApp Temantiket."
      headerExtra={<LacakSearch className="mt-4 sm:mt-7" />}
      photo="cgk"
    >
      <h2 className="text-lg font-bold tracking-[-0.022em] sm:text-2xl">
        Yang bisa kamu pantau
      </h2>
      <ul className="mt-3 divide-y divide-ink/15 border-y border-ink/15 sm:mt-5">
        {kinds.map((k) => (
          <li key={k.title} className="grid gap-1.5 py-4 sm:py-5 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-8">
            <div>
              <h3 className="font-semibold leading-tight sm:text-lg">{k.title}</h3>
              <p className="mt-0.5 text-sm text-ink/65">Kode: {k.code}</p>
            </div>
            <ol className="flex flex-wrap items-center gap-y-1 text-sm text-ink/80 lg:self-center">
              {k.steps.map((s, i) => (
                <li key={s.key} className="flex items-center">
                  {s.label}
                  {i < k.steps.length - 1 && (
                    <span className="mx-2 text-ink/40" aria-hidden>
                      →
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-col gap-2 sm:mt-7 sm:flex-row sm:gap-8">
        <p>
          Punya akun?{" "}
          <Link href="/akun" className={link}>
            Lihat semua ordermu
          </Link>
        </p>
        <p>
          Kodenya hilang?{" "}
          <a
            href={waLink(ownerWa, "Assalamualaikum Temantiket, boleh minta kode order saya?")}
            target="_blank"
            rel="noopener noreferrer"
            className={link}
          >
            Minta lewat WhatsApp
          </a>
        </p>
      </div>
    </PublicShell>
  );
}
