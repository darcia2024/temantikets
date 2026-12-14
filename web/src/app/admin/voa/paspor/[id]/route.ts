import { and, eq } from "drizzle-orm";
import sharp from "sharp";
import { getDb, schema } from "@/db";
import { isOwner } from "@/lib/auth";

// Small passport previews for the VOA list, so it never loads the full photos. Owner only.
export async function GET(
  req: Request,
  ctx: RouteContext<"/admin/voa/paspor/[id]">,
) {
  if (!(await isOwner())) return new Response("Not found", { status: 404 });
  const id = Number((await ctx.params).id);
  if (!Number.isSafeInteger(id) || id < 1)
    return new Response("Not found", { status: 404 });
  const db = await getDb();
  const f = await db.query.files.findFirst({
    columns: { data: true },
    where: and(eq(schema.files.id, id), eq(schema.files.kind, "paspor")),
  });
  if (!f) return new Response("Not found", { status: 404 });
  const large = new URL(req.url).searchParams.has("besar");
  try {
    const image = await sharp(f.data)
      .rotate()
      .resize({ width: large ? 1600 : 360, withoutEnlargement: true })
      .webp({ quality: large ? 82 : 70 })
      .toBuffer();
    return new Response(new Uint8Array(image), {
      headers: {
        "Content-Type": "image/webp",
        // Only this browser keeps it, and only for an hour.
        "Cache-Control": "private, max-age=3600",
        "X-Robots-Tag": "noindex",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Foto tidak bisa dibaca", { status: 415 });
  }
}