import { track } from "@vercel/analytics/server";

type Props = Record<string, string | number | boolean | null>;

/**
 * Records a business event in Vercel Web Analytics from a Server Action.
 * Never throws: an analytics hiccup must not stop an order. Keep props free of names,
 * phone numbers and amounts that identify a person (at most 2 props on the Pro plan).
 */
export async function trackServer(name: string, props: Props = {}) {
  if (process.env.VERCEL !== "1") return; // only counts on the live site
  try {
    await track(name, props);
  } catch {
    // ignore
  }
}
