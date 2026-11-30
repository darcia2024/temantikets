// Copy every row from the current Neon database to a new one (e.g. moving region).
// Usage: npm run db:copy
//   source: .env.neon     (DATABASE_URL_UNPOOLED, the old database)
//   target: .env.neon-sg  (DATABASE_URL_UNPOOLED, the new, empty database)
// Runs the migrations on the target first, copies each table with COPY (keeps ids,
// files and JSON exactly), resets id counters, then compares row counts.
// Refuses to run when the target already has customers, so it cannot overwrite data.
import { readFileSync } from "node:fs";
import { pipeline } from "node:stream/promises";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

function envFrom(file: string): string {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    console.error(`File ${file} tidak ditemukan.`);
    process.exit(1);
  }
  const get = (k: string) => text.match(new RegExp(`^${k}=["']?([^"'\\r\\n]+)`, "m"))?.[1];
  const url = get("DATABASE_URL_UNPOOLED") ?? get("POSTGRES_URL_NON_POOLING") ?? get("DATABASE_URL");
  if (!url) {
    console.error(`${file} tidak berisi DATABASE_URL_UNPOOLED.`);
    process.exit(1);
  }
  return url;
}

const sourceUrl = envFrom(".env.neon");
const targetUrl = envFrom(".env.neon-sg");
if (sourceUrl === targetUrl) {
  console.error("Database sumber dan tujuan sama. Berhenti.");
  process.exit(1);
}
const host = (u: string) => new URL(u).hostname.replace(/^[^.]+\./, "…");
console.log(`Sumber : ${host(sourceUrl)}`);
console.log(`Tujuan : ${host(targetUrl)}`);

const src = postgres(sourceUrl, { max: 1, connect_timeout: 30, onnotice: () => {} });
const dst = postgres(targetUrl, { max: 1, connect_timeout: 30, onnotice: () => {} });

try {
  console.log("1/4 Migrasi tabel di database tujuan…");
  await migrate(drizzle(dst), { migrationsFolder: "drizzle" });

  const [{ n }] = await dst`select count(*)::int as n from customers`;
  if (n > 0) {
    console.error(`Database tujuan sudah berisi ${n} customer. Tidak ada yang disalin.`);
    process.exit(1);
  }

  // Tables in foreign-key order: parents before children.
  const tables = (
    await src`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'`
  ).map((r) => r.table_name as string);
  const deps = await src`
    select distinct c.conrelid::regclass::text as child, c.confrelid::regclass::text as parent
    from pg_constraint c join pg_namespace n on n.oid = c.connamespace
    where c.contype = 'f' and n.nspname = 'public' and c.conrelid <> c.confrelid`;
  const order: string[] = [];
  const seen = new Set<string>();
  const visit = (t: string, path: Set<string>) => {
    if (seen.has(t) || path.has(t)) return;
    path.add(t);
    for (const d of deps) if (d.child === t && tables.includes(d.parent)) visit(d.parent, path);
    seen.add(t);
    order.push(t);
  };
  for (const t of tables) visit(t, new Set());

  console.log(`2/4 Menyalin ${order.length} tabel…`);
  await dst.begin(async (tx) => {
    for (const t of order) {
      // COPY keeps identity ids as-is, like OVERRIDING SYSTEM VALUE.
      const readable = await src`copy ${src(t)} to stdout`.readable();
      const writable = await tx`copy ${tx(t)} from stdin`.writable();
      await pipeline(readable, writable);
      process.stdout.write(`   ${t}\n`);
    }
  });

  console.log("3/4 Menyetel ulang penghitung id…");
  const ids = await dst`
    select table_name from information_schema.columns
    where table_schema = 'public' and column_name = 'id' and is_identity = 'YES'`;
  for (const { table_name: t } of ids) {
    await dst.unsafe(
      `select setval(pg_get_serial_sequence('"${t}"', 'id'), coalesce((select max(id) from "${t}"), 1), (select count(*) > 0 from "${t}"))`,
    );
  }

  console.log("4/4 Membandingkan jumlah baris…");
  let ok = true;
  for (const t of order) {
    const [a] = await src.unsafe(`select count(*)::int as n from "${t}"`);
    const [b] = await dst.unsafe(`select count(*)::int as n from "${t}"`);
    const same = a.n === b.n;
    ok &&= same;
    console.log(`   ${same ? "OK " : "BEDA"} ${t}: ${a.n} → ${b.n}`);
  }
  console.log(ok ? "Selesai. Semua data tersalin." : "Ada tabel yang jumlahnya beda. Jangan pindahkan dulu.");
  if (!ok) process.exitCode = 1;
} finally {
  await src.end();
  await dst.end();
}
