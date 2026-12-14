"use server";

import { revalidatePath } from "next/cache";
import { audit, fail, guard } from "@/lib/action";
import { requireOwner } from "@/lib/auth";
import type { Business } from "@/lib/business";
import { syncDar } from "@/lib/dar-sync";
import type { Faq } from "@/lib/faq";
import { str } from "@/lib/form";
import { removeSignature, saveSignature } from "@/lib/invoice-sign";
import { normalizeWa } from "@/lib/phone";
import { getSettings, saveSettings } from "@/lib/settings";
import { buildTiers } from "@/lib/tariff";

const BACK = "/admin/lainnya";

async function saveBusiness(action: string, patch: Partial<Business>) {
  const { business } = await getSettings();
  const after = { ...business, ...patch };
  await saveSettings({ business: after });
  await audit("settings", null, action, business, after);
  // Contact details and rules are on every public page.
  revalidatePath("/", "layout");
}

export async function updateContact(formData: FormData) {
  await requireOwner();
  await guard(
    BACK,
    async () => {
      const ownerWa = normalizeWa(str(formData, "ownerWa"));
      if (!ownerWa) fail("Nomor WhatsApp tidak valid. Contoh: 0812... atau +62...");
      // "@name" and a pasted profile link both work.
      const instagram = (str(formData, "instagram") ?? "")
        .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "")
        .replace(/^@/, "")
        .replace(/[/?].*$/, "");
      if (instagram && !/^[A-Za-z0-9._]{1,30}$/.test(instagram)) fail("Nama akun Instagram tidak valid.");
      await saveBusiness("contact", { ownerWa, instagram });
    },
    "Kontak disimpan dan langsung tampil di website.",
  );
}

export async function updateInvoice(formData: FormData) {
  await requireOwner();
  await guard(
    BACK,
    async () => {
      const invoicePassword = str(formData, "invoicePassword") ?? "";
      if (invoicePassword.length > 30) fail("Password paling panjang 30 huruf.");
      const invoiceSigner = (str(formData, "invoiceSigner") ?? "").slice(0, 80);
      const invoiceSignerInfo = (str(formData, "invoiceSignerInfo") ?? "").slice(0, 200);
      const invoiceRupiah = formData.get("invoiceRupiah") === "on";
      const sign = formData.get("invoiceSign");
      if (sign instanceof File && sign.size > 0) await saveSignature(sign);
      else if (formData.get("invoiceSignRemove") === "on") await removeSignature();
      const before = await getSettings();
      const after = { invoicePassword, invoiceSigner, invoiceSignerInfo, invoiceRupiah };
      await saveSettings(after);
      await audit(
        "settings",
        null,
        "invoice",
        {
          invoicePassword: before.invoicePassword,
          invoiceSigner: before.invoiceSigner,
          invoiceSignerInfo: before.invoiceSignerInfo,
          invoiceRupiah: before.invoiceRupiah,
        },
        after,
      );
      revalidatePath("/admin", "layout");
    },
    "Pengaturan invoice disimpan.",
  );
}

export async function updateDar(formData: FormData) {
  await requireOwner();
  await guard(BACK, async () => {
    const darProfit = formData.get("darProfit") === "on";
    const before = await getSettings();
    if (before.darProfit !== darProfit) {
      await saveSettings({ darProfit });
      await audit("settings", null, "dar", { darProfit: before.darProfit }, { darProfit });
    }
    const result = await syncDar();
    if (!result) fail("DAR belum tersambung. Isi DAR_SYNC_SECRET di Vercel dulu.");
    if (!result.ok) fail(`Belum terkirim ke DAR. ${result.error}`);
    revalidatePath(BACK);
    return `${BACK}?ok=${encodeURIComponent(`${result.count} invoice terkirim ke DAR.`)}`;
  });
}

export async function updateTariff(formData: FormData) {
  await requireOwner();
  await guard(
    BACK,
    async () => {
      const cell = (k: string) => formData.getAll(k).map((v) => String(v).trim() || null);
      const [label, minPax, rate] = [cell("tierLabel"), cell("tierMin"), cell("tierRate")];
      const voaTiers = buildTiers(minPax.map((m, i) => ({ label: label[i], minPax: m, rate: rate[i] })));
      const tariffYear = Number(str(formData, "tariffYear"));
      if (!Number.isInteger(tariffYear) || tariffYear < 2024 || tariffYear > 2100) fail("Tahun tarif tidak valid.");
      const allInNote = str(formData, "allInNote")?.slice(0, 200);
      if (!allInNote) fail("Isi keterangan di bawah tarif.");
      const before = await getSettings();
      const business = { ...before.business, tariffYear, allInNote };
      await saveSettings({ voaTiers, business });
      await audit(
        "settings",
        null,
        "tariff",
        { voaTiers: before.voaTiers, business: before.business },
        { voaTiers, business },
      );
      revalidatePath("/", "layout");
    },
    "Tarif VOA disimpan. Order yang sudah dibuat tidak berubah.",
  );
}

export async function updateRules(formData: FormData) {
  await requireOwner();
  await guard(
    BACK,
    async () => {
      const days = (k: string, label: string, max: number) => {
        const n = Number(str(formData, k));
        if (!Number.isInteger(n) || n < 1 || n > max) fail(`${label} harus angka 1 sampai ${max}.`);
        return n;
      };
      const otbMinDays = days("otbMinDays", "Lama OK to Board", 30);
      const otbMaxDays = days("otbMaxDays", "Lama OK to Board", 30);
      if (otbMaxDays < otbMinDays) fail("OK to Board terlama tidak boleh lebih kecil dari yang tercepat.");
      await saveBusiness("rules", {
        noticeDays: days("noticeDays", "Batas pengajuan VOA", 19),
        otbMinDays,
        otbMaxDays,
        studentDays: days("studentDays", "Lama Visa Entry Student", 90),
      });
    },
    "Batas dan lama proses disimpan.",
  );
}

export async function updateFaqs(formData: FormData) {
  await requireOwner();
  await guard(
    BACK,
    async () => {
      const cell = (k: string) => formData.getAll(k).map((v) => String(v).trim());
      const [order, q, a, href, label] = ["faqOrder", "faqQ", "faqA", "faqHref", "faqLabel"].map(cell);
      const faqs: Faq[] = q
        .map((question, i) => {
          const at = Number(order[i]) || i + 1;
          // Moved up: lands before the one that has this number. Moved down: after it.
          return { i, question, answer: a[i] ?? "", at: at - Math.sign(i + 1 - at) / 2 };
        })
        .filter((x) => x.question || x.answer)
        .sort((x, y) => x.at - y.at || x.i - y.i)
        .map(({ i, question, answer }) => {
          if (!question || !answer)
            fail("Tiap pertanyaan harus ada jawabannya. Kosongkan dua-duanya untuk menghapus.");
          const link = href[i];
          // Only pages of this site or https links, never javascript: and the like.
          if (link && !/^(\/(?!\/)|https:\/\/|#)/.test(link)) fail("Link tambahan harus diawali / atau https://");
          return {
            q: question.slice(0, 200),
            a: answer.slice(0, 1500),
            ...(link
              ? { more: { href: link.slice(0, 300), label: label[i]?.slice(0, 80) || "Baca selengkapnya" } }
              : {}),
          };
        });
      if (!faqs.length) fail("Isi minimal satu pertanyaan.");
      const before = await getSettings();
      await saveSettings({ faqs });
      await audit("settings", null, "faqs", { faqs: before.faqs }, { faqs });
      revalidatePath("/", "layout");
    },
    "Pertanyaan umum disimpan.",
  );
}
