"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { audit, fail, guard, UserError } from "@/lib/action";
import { requireOwner } from "@/lib/auth";
import { bool, str } from "@/lib/form";
import { requireMember } from "@/lib/member";
import {
  addOrderUpdate,
  TRACKING_ERRORS,
  type OrderKind,
} from "@/lib/tracking";

const adminHref = (kind: OrderKind, id: number) =>
  `/admin/${kind === "student" ? "visa-student" : kind}/${id}`;
const entityOf = { tiket: "booking", voa: "voa", student: "student_visa" };

function parseKind(kind: string): OrderKind {
  if (kind !== "tiket" && kind !== "voa" && kind !== "student")
    fail("Jenis order tidak valid.");
  return kind;
}

async function orderCode(kind: OrderKind, id: number): Promise<string | null> {
  const db = await getDb();
  if (kind === "tiket") {
    const b = await db.query.bookings.findFirst({
      where: eq(schema.bookings.id, id),
      columns: { code: true },
    });
    return b?.code ?? null;
  }
  if (kind === "student") {
    const s = await db.query.studentVisas.findFirst({
      where: eq(schema.studentVisas.id, id),
      columns: { code: true },
    });
    return s?.code ?? null;
  }
  const v = await db.query.voaOrders.findFirst({
    where: eq(schema.voaOrders.id, id),
    columns: { code: true },
  });
  return v?.code ?? null;
}

function revalidateOrder(kind: OrderKind, id: number, code: string | null) {
  revalidatePath(adminHref(kind, id));
  revalidatePath(`/akun/agen/order/${kind}/${id}`);
  revalidatePath("/akun");
  if (kind === "tiket") revalidatePath(`/akun/tiket/${id}`);
  if (code) revalidatePath(`/lacak/${code}`);
}

/** Owner posts a tracking note (and optional photo) from the admin order page. */
export async function postOwnerUpdate(
  kind: string,
  id: number,
  formData: FormData,
) {
  await requireOwner();
  const k = parseKind(kind);
  const back = adminHref(k, id);
  await guard(
    back,
    async () => {
      await addOrderUpdate({
        kind: k,
        orderId: id,
        author: { type: "owner" },
        message: str(formData, "message"),
        isPublic: bool(formData, "isPublic"),
        formData,
      });
      await audit(entityOf[k], id, "tracking", null, {
        message: str(formData, "message"),
      });
      revalidateOrder(k, id, await orderCode(k, id));
    },
    "Kabar tracking tersimpan.",
  );
}

/** An agent posts a note and/or marks a light step on their own customer's order. */
export async function postAgentUpdate(
  kind: string,
  id: number,
  formData: FormData,
) {
  const me = await requireMember();
  if (kind !== "tiket" && kind !== "voa") redirect("/akun/agen/order");
  const k: OrderKind = kind;
  const back = `/akun/agen/order/${k}/${id}`;
  // Member pages show messages by key only, never free text from the URL.
  let result = "ok=tracking_ok";
  try {
    const stepTo = str(formData, "step");
    const res = await addOrderUpdate({
      kind: k,
      orderId: id,
      author: { type: "agent", agentId: me.id },
      message: str(formData, "message"),
      stepTo,
      isPublic: true,
      formData,
    });
    await audit(
      k === "tiket" ? "booking" : "voa",
      id,
      res.stepped ? `tracking+status->${res.status}` : "tracking",
      null,
      { message: str(formData, "message"), step: stepTo },
      `agent:${me.id}`,
    );
    revalidateOrder(k, id, await orderCode(k, id));
    revalidatePath("/admin");
  } catch (err) {
    unstable_rethrow(err);
    if (!(err instanceof UserError)) throw err;
    const key = (
      Object.keys(TRACKING_ERRORS) as (keyof typeof TRACKING_ERRORS)[]
    ).find((x) => TRACKING_ERRORS[x] === err.message);
    result = `error=${key ?? "file"}`;
  }
  redirect(`${back}?${result}`);
}

/** Owner corrects the text of an update, hides it from the customer, or removes it. */
export async function changeUpdate(updateId: number, formData: FormData) {
  await requireOwner();
  const db = await getDb();
  const u = await db.query.orderUpdates.findFirst({
    where: eq(schema.orderUpdates.id, updateId),
  });
  const kind: OrderKind = u?.bookingId ? "tiket" : u?.studentVisaId ? "student" : "voa";
  const id = u?.bookingId ?? u?.studentVisaId ?? u?.voaId;
  if (!u || !id) redirect("/admin");
  const remove = str(formData, "do") === "hapus";
  await guard(
    adminHref(kind, id),
    async () => {
      const set = {
        message: str(formData, "message")?.slice(0, 1000) ?? "",
        isPublic: bool(formData, "isPublic"),
      };
      if (remove) {
        await db.transaction(async (tx) => {
          await tx.delete(schema.orderUpdates).where(eq(schema.orderUpdates.id, updateId));
          // Its photo was uploaded with it and must not stay behind.
          if (u.fileId) await tx.delete(schema.files).where(eq(schema.files.id, u.fileId));
        });
      } else {
        if (!set.message) fail("Tulis kabarnya dulu.");
        await db.update(schema.orderUpdates).set(set).where(eq(schema.orderUpdates.id, updateId));
      }
      await audit(
        entityOf[kind],
        id,
        remove ? "tracking:hapus" : "tracking:ubah",
        { message: u.message, isPublic: u.isPublic, fileId: u.fileId },
        remove ? null : set,
      );
      revalidateOrder(kind, id, await orderCode(kind, id));
    },
    remove ? "Kabar tracking dihapus." : "Kabar tracking disimpan.",
  );
}
