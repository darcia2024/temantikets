import type { Metadata } from "next";
import Link from "next/link";
import { HelpCard, PublicShell } from "@/components/public-shell";
import { GUIDES, guidePath } from "@/lib/guides";

export const metadata: Metadata = {
  title: "Panduan ke Mesir",
  description:
    "Panduan singkat untuk pelajar dan keluarga Indonesia yang mau ke Mesir: Visa on Arrival, OK to Board, dokumen, dan proses di Bandara Kairo.",
  alternates: { canonical: "/panduan" },
};

export default function PanduanPage() {
  return (
    <PublicShell
      top="Panduan ke Mesir"
      lead="Hal yang paling sering ditanyakan sebelum berangkat, dijelaskan dari awal."
      photo="pyramids"
    >
      <ul className="divide-y divide-ink/15 border-b border-ink/15">
        {GUIDES.map((g) => (
          <li key={g.slug} className="py-5 first:pt-0 sm:py-8">
            <Link href={guidePath(g.slug)} className="group block">
              <h2 className="text-lg font-bold leading-tight tracking-[-0.022em] underline-offset-4 group-hover:underline sm:text-2xl">
                {g.title}
              </h2>
              <p className="mt-1.5 max-w-prose text-ink/75 sm:mt-2">
                {g.description}
              </p>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-8 [&>div]:border-t-0 [&>div]:pt-0 sm:mt-12">
        <HelpCard
          title="Belum ketemu jawabannya?"
          body="Tanyakan langsung, sebutkan tanggal rencana berangkatmu."
          waText="Assalamualaikum Temantiket, saya mau tanya soal berangkat ke Mesir."
        />
      </div>
    </PublicShell>
  );
}
