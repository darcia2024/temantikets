"use server";

import { and, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { STUDENT_VISA_STATUS, type StudentVisaStatus } from "@/db/schema";
import { audit, fail, guard } from "@/lib/action";
import { requireOwner } from "@/lib/auth";
import { nextCode } from "@/lib/codes";
import { saveUploads } from "@/lib/files";
import { bool, reqStr, str } from "@/lib/form";
import { fmtMoney, parseAmount } from "@/lib/money";
import { orderBalance } from "@/lib/payments";
import { normalizeWa } from "@/lib/phone";
import { getSettings } from "@/lib/settings";
import { studentVisaNext, studentVisaStatusMeta } from "@/lib/status";
import { isSubmissionDay, STUDENT_VISA_DOCS } from "@/lib/student-visa";
import { localToUtc, todayWib, TZ_WIB } from "@/lib/time";

const LIST = "/admin/visa-student";
const page = (id: number) => `${LIST}/${id}`;

function refresh(id: number, code: string) {
  revalidatePath(page(id));
  revalidatePath(LIST);
  revalidatePath("/admin");
  revalidatePath(`/lacak/${code}`);
}

async function load(id: number) {
  const db = await getDb();
  const s = await db.query.studentVisas.findFirst({
    where: eq(schema.studentVisas.id, id),
  });
  if (!s) fail("Order tidak ditemukan.");
  return s;
}

function shippingFields(formData: FormData) {
  const rawWa = str(formData, "recipientWa");
  const recipientWa = normalizeWa(rawWa);
  if (rawWa && !recipientWa) fail("Nomor HP penerima tidak valid.");
  return {
    recipientName: str(formData, "recipientName"),
    recipientWa,
    shippingAddress: str(formData, "shippingAddress"),
  };
}

function applicantFields(formData: FormData) {
  return {
    fullName: reqStr(formData, "fullName", "Nama sesuai paspor").toUpperCase(),
    passportNo: str(formData, "passportNo")?.toUpperCase() ?? null,
    birthDate: str(formData, "birthDate"),
    passportExpiry: str(formData, "passportExpiry"),
  };
}

export async function createStudentVisa(formData: FormData) {
  await requireOwner();
  const from = Number(str(formData, "fromCustomer")) || null;
  await guard(`${LIST}/baru${from ? `?customer=${from}` : ""}`, async () => {
    const db = await getDb();
    const settings = await getSettings();
    const priceIdr =
      parseAmount(formData.get("priceIdr")) ?? settings.offers.studentVisaIdr;
    if (priceIdr <= 0) fail("Harga harus lebih dari 0.");
    const shipping = shippingFields(formData);
    const pickedCustomer = from ?? (Number(str(formData, "customerId")) || null);
    const pickedPassenger = Number(str(formData, "passengerId")) || null;
    const contact = pickedCustomer
      ? null
      : {
          name: reqStr(formData, "name", "Nama customer"),
          wa:
            normalizeWa(str(formData, "wa")) ??
            fail("Nomor WA tidak valid. Contoh: 0812..., +62..., atau 01..."),
        };
    const applicant = pickedPassenger ? null : applicantFields(formData);

    const { order, isNew } = await db.transaction(async (tx) => {
      let customer = await tx.query.customers.findFirst({
        where: contact
          ? eq(schema.customers.wa, contact.wa)
          : eq(schema.customers.id, pickedCustomer!),
      });
      const isNew = !customer && !!contact;
      if (!customer) {
        if (!contact) fail("Customer tidak ditemukan.");
        [customer] = await tx
          .insert(schema.customers)
          .values({ ...contact, source: "manual" })
          .returning();
      }
      const own = await tx
        .select()
        .from(schema.passengers)
        .where(eq(schema.passengers.customerId, customer.id));
      // Same passport number or same name: the student is already saved.
      let student = pickedPassenger
        ? own.find((p) => p.id === pickedPassenger)
        : own.find(
            (p) =>
              (applicant!.passportNo && p.passportNo === applicant!.passportNo) ||
              p.fullName.toUpperCase() === applicant!.fullName,
          );
      if (pickedPassenger && !student) fail("Pemohon tidak ditemukan.");
      if (student && applicant) {
        // Fill in what was typed now; never wipe saved data with an empty field.
        [student] = await tx
          .update(schema.passengers)
          .set({
            passportNo: applicant.passportNo ?? student.passportNo,
            birthDate: applicant.birthDate ?? student.birthDate,
            passportExpiry: applicant.passportExpiry ?? student.passportExpiry,
            isStudent: true,
          })
          .where(eq(schema.passengers.id, student.id))
          .returning();
      }
      if (!student)
        [student] = await tx
          .insert(schema.passengers)
          .values({ ...applicant!, customerId: customer.id, isStudent: true })
          .returning();
      const [order] = await tx
        .insert(schema.studentVisas)
        .values({
          code: await nextCode(tx, "STUDENT"),
          customerId: customer.id,
          passengerId: student.id,
          priceIdr,
          ...shipping,
          campus: str(formData, "campus"),
          notes: str(formData, "notes"),
        })
        .returning();
      return { order, isNew };
    });
    await audit("student_visa", order.id, "create", null, order);
    revalidatePath(LIST);
    return `${page(order.id)}?ok=${encodeURIComponent(
      `Order ${order.code} dibuat${isNew ? ", customer baru ikut tersimpan" : ""}. Lanjut upload berkasnya.`,
    )}`;
  });
}

/** Photos of the papers. The passport photo is kept with the saved passenger, the rest with this order. */
export async function uploadStudentDocs(id: number, formData: FormData) {
  await requireOwner();
  await guard(page(id), async () => {
    const s = await load(id);
    const doc = STUDENT_VISA_DOCS.find((d) => d.kind === str(formData, "kind"));
    if (!doc) fail("Jenis berkas tidak valid.");
    const target =
      doc.kind === "paspor"
        ? { passengerId: s.passengerId }
        : { studentVisaId: id };
    const n = (await saveUploads(formData, "files", target, doc.kind)).length;
    if (n === 0) fail("Pilih file dulu.");
    await audit("student_visa", id, `upload:${doc.kind}`, null, { files: n });
    refresh(id, s.code);
    return `${page(id)}?ok=${encodeURIComponent(`${doc.label} tersimpan.`)}`;
  });
}

export async function setStudentDocs(id: number, formData: FormData) {
  await requireOwner();
  await guard(page(id), async () => {
    const db = await getDb();
    const s = await load(id);
    const docs = {
      docsPassport: bool(formData, "docsPassport"),
      docsTadaruj: bool(formData, "docsTadaruj"),
      docsPhoto: bool(formData, "docsPhoto"),
    };
    const complete = Object.values(docs).every(Boolean);
    const promote = s.status === "konfirmasi" && complete;
    await db
      .update(schema.studentVisas)
      .set({
        ...docs,
        status: promote ? "berkas" : s.status,
        updatedAt: new Date(),
      })
      .where(eq(schema.studentVisas.id, id));
    await audit(
      "student_visa",
      id,
      "docs",
      {
        docsPassport: s.docsPassport,
        docsTadaruj: s.docsTadaruj,
        docsPhoto: s.docsPhoto,
      },
      docs,
    );
    refresh(id, s.code);
    return `${page(id)}?ok=${encodeURIComponent(
      promote
        ? "Berkas lengkap, siap ditagih."
        : "Checklist disimpan.",
    )}`;
  });
}

export async function setStudentVisaStatus(id: number, formData: FormData) {
  await requireOwner();
  await guard(page(id), async () => {
    const db = await getDb();
    const s = await load(id);
    const to = str(formData, "to") as StudentVisaStatus;
    if (!STUDENT_VISA_STATUS.includes(to)) fail("Status tidak valid.");
    if (!studentVisaNext[s.status].includes(to))
      fail(
        `Tidak bisa pindah dari ${studentVisaStatusMeta[s.status].label} ke ${studentVisaStatusMeta[to].label}.`,
      );
    const now = new Date();
    const set: Partial<typeof schema.studentVisas.$inferInsert> = {
      status: to,
      updatedAt: now,
    };
    if (to === "berkas" && !(s.docsPassport && s.docsTadaruj && s.docsPhoto))
      fail("Centang paspor, tadaruj, dan pas foto di checklist dulu.");
    if (to === "dibayar") {
      const bal = await orderBalance({ studentVisaId: id }, await getSettings());
      if (bal.due)
        fail(`Belum lunas. Catat pembayaran ${fmtMoney(bal.due, bal.currency)} dulu di bagian Pembayaran.`);
      set.paidAt = s.paidAt ?? now;
    }
    if (to === "diproses") {
      const day = str(formData, "submittedOn") ?? todayWib();
      const at = localToUtc(`${day}T09:00`, TZ_WIB);
      if (!at) fail("Tanggal berkas masuk tidak valid.");
      if (!isSubmissionDay(day))
        fail("Berkas hanya bisa masuk hari Senin sampai Kamis.");
      set.submittedAt = at;
    }
    if (to === "visa_jadi") {
      set.visaIssuedAt = now;
      set.issue = null;
    }
    if (to === "dikirim") {
      if (!s.shippingAddress)
        fail("Isi alamat pengiriman dulu sebelum paspor dikirim.");
      set.courier = reqStr(formData, "courier", "Kurir");
      set.trackingNo = reqStr(formData, "trackingNo", "Nomor resi");
      set.shippedAt = now;
    }
    if (to === "batal") {
      set.cancelReason =
        str(formData, "cancelReason") ?? fail("Isi alasan batal dulu.");
      set.issue = null;
    }
    // Guarded on the current status, so a double tap applies once.
    const [after] = await db
      .update(schema.studentVisas)
      .set(set)
      .where(
        and(
          eq(schema.studentVisas.id, id),
          eq(schema.studentVisas.status, s.status),
        ),
      )
      .returning();
    if (!after) fail("Status order baru saja berubah. Muat ulang halaman.");
    await audit(
      "student_visa",
      id,
      `status:${s.status}->${to}`,
      { status: s.status },
      { status: to, cancelReason: after.cancelReason },
    );
    refresh(id, s.code);
    return `${page(id)}?ok=${encodeURIComponent(`Status jadi ${studentVisaStatusMeta[to].label}.`)}`;
  });
}

/** Note a problem (or clear it with an empty text). Lacak shows that there is one, never the text. */
export async function setStudentIssue(id: number, formData: FormData) {
  await requireOwner();
  await guard(page(id), async () => {
    const db = await getDb();
    const s = await load(id);
    const issue = str(formData, "issue")?.slice(0, 1000) ?? null;
    if (issue && ["selesai", "batal"].includes(s.status))
      fail("Order ini sudah ditutup.");
    await db
      .update(schema.studentVisas)
      .set({ issue, updatedAt: new Date() })
      .where(eq(schema.studentVisas.id, id));
    await audit("student_visa", id, "issue", { issue: s.issue }, { issue });
    refresh(id, s.code);
    return `${page(id)}?ok=${encodeURIComponent(
      issue
        ? "Kendala dicatat. Kabari customer lewat tombol WhatsApp."
        : "Kendala ditandai beres.",
    )}`;
  });
}

export async function updateStudentApplicant(id: number, formData: FormData) {
  await requireOwner();
  await guard(
    page(id),
    async () => {
      const db = await getDb();
      const s = await load(id);
      const before = await db.query.passengers.findFirst({
        where: eq(schema.passengers.id, s.passengerId),
      });
      const [after] = await db
        .update(schema.passengers)
        .set({ ...applicantFields(formData), isStudent: true })
        .where(eq(schema.passengers.id, s.passengerId))
        .returning();
      await audit("passenger", s.passengerId, "update", before, after);
      await db
        .update(schema.studentVisas)
        .set({ campus: str(formData, "campus"), updatedAt: new Date() })
        .where(eq(schema.studentVisas.id, id));
      refresh(id, s.code);
    },
    "Data pemohon disimpan.",
  );
}

export async function updateStudentShipping(id: number, formData: FormData) {
  await requireOwner();
  await guard(
    page(id),
    async () => {
      const db = await getDb();
      const s = await load(id);
      const set: Partial<typeof schema.studentVisas.$inferInsert> = {
        ...shippingFields(formData),
        updatedAt: new Date(),
      };
      // Courier and receipt number can be corrected after the passport was sent.
      if (formData.has("trackingNo")) {
        set.courier = reqStr(formData, "courier", "Kurir");
        set.trackingNo = reqStr(formData, "trackingNo", "Nomor resi");
      }
      const [after] = await db
        .update(schema.studentVisas)
        .set(set)
        .where(eq(schema.studentVisas.id, id))
        .returning();
      await audit("student_visa", id, "update", s, after);
      refresh(id, s.code);
    },
    "Alamat pengiriman disimpan.",
  );
}

export async function updateStudentOrder(id: number, formData: FormData) {
  await requireOwner();
  await guard(
    page(id),
    async () => {
      const db = await getDb();
      const s = await load(id);
      const priceIdr = parseAmount(formData.get("priceIdr"));
      if (!priceIdr || priceIdr <= 0) fail("Harga harus lebih dari 0.");
      const costIdr = parseAmount(formData.get("costIdr"));
      if (costIdr != null && costIdr < 0) fail("Modal tidak boleh minus.");
      // Corrections only: these fields exist once the step that fills them is done.
      const day = s.submittedAt ? str(formData, "submittedOn") : null;
      if (day) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > todayWib())
          fail("Tanggal berkas masuk tidak valid.");
        if (!isSubmissionDay(day)) fail("Berkas hanya bisa masuk hari Senin sampai Kamis.");
      }
      const [after] = await db
        .update(schema.studentVisas)
        .set({
          priceIdr,
          costIdr,
          notes: str(formData, "notes"),
          ...(day ? { submittedAt: localToUtc(`${day}T09:00`, TZ_WIB) } : {}),
          ...(s.trackingNo
            ? {
                courier: reqStr(formData, "courier", "Kurir"),
                trackingNo: reqStr(formData, "trackingNo", "Nomor resi"),
              }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(schema.studentVisas.id, id))
        .returning();
      await audit("student_visa", id, "update", s, after);
      refresh(id, s.code);
    },
    "Detail order disimpan.",
  );
}

export async function deleteStudentVisa(id: number) {
  await requireOwner();
  await guard(page(id), async () => {
    const db = await getDb();
    const s = await load(id);
    if (!["konfirmasi", "batal"].includes(s.status))
      fail("Hanya order berstatus Cek berkas atau Batal yang bisa dihapus.");
    const [p] = await db
      .select({ n: count() })
      .from(schema.payments)
      .where(eq(schema.payments.studentVisaId, id));
    if (p.n > 0)
      fail(
        "Order ini punya catatan pembayaran, jadi tidak dihapus. Biarkan berstatus Batal.",
      );
    await db.delete(schema.studentVisas).where(eq(schema.studentVisas.id, id));
    await audit("student_visa", id, "delete", s, null);
    revalidatePath(LIST);
    return `${LIST}?ok=${encodeURIComponent(`Order ${s.code} dihapus.`)}`;
  });
}
