import Link from "next/link";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

/**
 * ", bawaan agen <name>" after a customer's details on owner pages, when that customer came
 * in through an agent. The agent earns commission on their orders, so the owner should see it.
 */
export async function AgentNote({ referredById }: { referredById: number | null }) {
  if (!referredById) return null;
  const db = await getDb();
  const agent = await db.query.customers.findFirst({
    where: eq(schema.customers.id, referredById),
    columns: { id: true, name: true, agentStatus: true },
  });
  if (agent?.agentStatus !== "aktif" && agent?.agentStatus !== "nonaktif") return null;
  return (
    <>
      , bawaan agen{" "}
      <Link href={`/admin/customer/${agent.id}`} className="tap font-semibold underline underline-offset-4">
        {agent.name}
      </Link>
      {agent.agentStatus !== "aktif" ? " (tidak aktif)" : ""}
    </>
  );
}
