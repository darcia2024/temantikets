import sharp from "sharp";
import { getDb, schema } from "@/db";
import type { FileKind } from "@/db/schema";
import { fail } from "./action";
import { newToken } from "./codes";

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic"];

export type FileTarget = {
  bookingId?: number;
  voaId?: number;
  studentVisaId?: number;
  passengerId?: number;
};

/**
 * Every photo is stored as WebP, at most 2000 px, so it stays light to store and to send.
 * Also drops hidden photo data such as the GPS location. PDFs, and photos sharp
 * can't read (some HEIC), are kept as they are.
 */
async function compact(f: File): Promise<{ filename: string; mime: string; data: Buffer }> {
  const data = Buffer.from(await f.arrayBuffer());
  const original = { filename: f.name.slice(0, 200), mime: f.type, data };
  if (!f.type.startsWith("image/")) return original;
  try {
    const webp = await sharp(data)
      .rotate()
      .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    return {
      filename: `${f.name.replace(/\.\w+$/, "").slice(0, 195)}.webp`,
      mime: "image/webp",
      data: webp,
    };
  } catch {
    return original;
  }
}

/** Saves every non-empty file in `field`. Returns the new file ids. */
export async function saveUploads(
  formData: FormData,
  field: string,
  target: FileTarget,
  kind: FileKind,
  opts: { uploadedBy?: "owner" | "member" | "link"; max?: number } = {},
): Promise<number[]> {
  const db = await getDb();
  const uploads = formData.getAll(field).filter((f): f is File => f instanceof File && f.size > 0);
  if (opts.max != null && uploads.length > opts.max) fail(`Maksimal ${opts.max} file sekali upload.`);
  // Validate everything first so a bad file doesn't leave half an upload behind.
  for (const f of uploads) {
    if (f.size > MAX_BYTES) fail(`${f.name} lebih dari 10 MB. Kompres dulu atau kirim per halaman.`);
    if (!ALLOWED.includes(f.type)) fail(`${f.name}: hanya PDF atau foto (JPG/PNG/WEBP/HEIC) yang bisa diupload.`);
  }
  const ids: number[] = [];
  for (const f of uploads) {
    const file = await compact(f);
    const [row] = await db
      .insert(schema.files)
      .values({
        kind,
        bookingId: target.bookingId ?? null,
        voaId: target.voaId ?? null,
        studentVisaId: target.studentVisaId ?? null,
        passengerId: target.passengerId ?? null,
        uploadedBy: opts.uploadedBy ?? "owner",
        filename: file.filename,
        mime: file.mime,
        size: file.data.length,
        data: file.data,
        shareToken: newToken(),
      })
      .returning({ id: schema.files.id });
    ids.push(row.id);
  }
  return ids;
}
