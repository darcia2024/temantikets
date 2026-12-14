import { eq } from "drizzle-orm";
import sharp from "sharp";
import { getDb, schema } from "@/db";
import { fail } from "./action";

// Its own row, so the picture is not loaded with the settings on every page. Never in the
// repo: the code is public, and a signature should only be seen on an unlocked invoice.
const KEY = "invoice-sign";

/** The owner's signature as a PNG data URL, or null. */
export async function getSignature(): Promise<string | null> {
  const db = await getDb();
  const row = await db.query.settings.findFirst({ where: eq(schema.settings.key, KEY) });
  const png = (row?.value as { png?: string } | undefined)?.png;
  return png ? `data:image/png;base64,${png}` : null;
}

export async function saveSignature(file: File): Promise<void> {
  if (!file.type.startsWith("image/")) fail("Tanda tangan harus berupa foto atau gambar.");
  let png: Buffer;
  try {
    // PNG: the only format with transparency that the PDF can show.
    png = await sharp(Buffer.from(await file.arrayBuffer()))
      .rotate()
      .trim()
      .resize({ width: 600, height: 300, fit: "inside", withoutEnlargement: true })
      .png({ palette: true })
      .toBuffer();
  } catch {
    return fail("Gambar tanda tangan tidak terbaca. Coba kirim sebagai JPG atau PNG.");
  }
  const value = { png: png.toString("base64") };
  const db = await getDb();
  await db
    .insert(schema.settings)
    .values({ key: KEY, value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: new Date() } });
}

export async function removeSignature(): Promise<void> {
  const db = await getDb();
  await db.delete(schema.settings).where(eq(schema.settings.key, KEY));
}
