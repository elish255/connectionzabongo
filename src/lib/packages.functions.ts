import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type PackageCode = "wiki" | "mwezi";

export type PackageSummary = {
  code: PackageCode;
  name: string;
  price: number;
  durationDays: number;
};

export const listPackages = createServerFn({ method: "GET" }).handler(async () => {
  const { db } = await import("./db.server");
  const rows = await db()`
    select code, name, price, duration_days from connectionzabongo_packages order by duration_days`;
  return rows.map(
    (r): PackageSummary => ({
      code: r.code,
      name: r.name,
      price: r.price,
      durationDays: r.duration_days,
    }),
  );
});

export const adminUpdatePackagePrice = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      code: z.enum(["wiki", "mwezi"]),
      price: z.number().int().min(1).max(5_000_000),
    }),
  )
  .handler(async ({ data }) => {
    const { requireAdmin } = await import("./session.server");
    await requireAdmin();
    const { db } = await import("./db.server");
    const rows = await db()`
      update connectionzabongo_packages set price = ${data.price}, updated_at = now()
      where code = ${data.code} returning code`;
    if (!rows[0]) throw new Error("Kifurushi hakipatikani.");
    return { ok: true };
  });
