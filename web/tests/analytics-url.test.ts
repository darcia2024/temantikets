import { describe, expect, it } from "vitest";
import { scrubPath, scrubUrl } from "@/lib/analytics-url";

const O = "https://temantikets.vercel.app";

describe("analytics URL scrubbing", () => {
  it("never sends secret tokens or order codes", () => {
    expect(scrubUrl(`${O}/bayar/f2ae3vIbk7nsKZOnXkxMXyxH`)).toBe(
      `${O}/bayar/[token]`,
    );
    expect(scrubUrl(`${O}/masuk/Z97zA7HbLAzS0E6KMB5WFtBPb8mP844T`)).toBe(
      `${O}/masuk/[token]`,
    );
    expect(scrubUrl(`${O}/kwitansi/piJ4tDsYkNkStWBu9HqwNk6L?x=1`)).toBe(
      `${O}/kwitansi/[token]`,
    );
    expect(scrubUrl(`${O}/lacak/VOA-DES26-001`)).toBe(`${O}/lacak/[kode]`);
    expect(scrubUrl(`${O}/akun/tiket/100`)).toBe(`${O}/akun/tiket/[id]`);
    expect(scrubUrl(`${O}/akun/agen/order/voa/67`)).toBe(
      `${O}/akun/agen/order/voa/[id]`,
    );
  });

  it("drops owner, Mandub and file pages entirely", () => {
    expect(scrubUrl(`${O}/admin/tiket/100`)).toBeNull();
    expect(scrubUrl(`${O}/admin`)).toBeNull();
    expect(scrubUrl(`${O}/mandub/SyF6joH-uBc0lQ7yYXLTPkYZ`)).toBeNull();
    expect(scrubUrl(`${O}/f/lwgmLFvzJ25FmpsnHmCxZD8F`)).toBeNull();
    expect(scrubPath("/administrasi")).toBe("/administrasi");
  });

  it("keeps only the agent code and campaign tags", () => {
    expect(
      scrubUrl(`${O}/?ref=agenuawg&utm_source=ig&ok=Pembayaran+tercatat`),
    ).toBe(`${O}/?ref=AGENUAWG&utm_source=ig`);
    expect(scrubUrl(`${O}/request?ref=<script>&departDate=2027-01-15`)).toBe(
      `${O}/request`,
    );
    expect(scrubUrl("not a url")).toBeNull();
  });
});
