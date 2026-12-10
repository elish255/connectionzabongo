import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { AccessSource, AccessStatus, PaymentStatus } from "./payments.functions";

export type AdminUser = { id: string; full_name: string; phone: string; created_at: string };
export type AdminUserVideo = {
  id: string;
  title: string;
  price: number;
  status: AccessStatus | null;
  source: AccessSource | null;
  updated_at: string | null;
  lastPaymentStatus: PaymentStatus | null;
};

async function adminSql() {
  const [{ db }, { requireAdmin }] = await Promise.all([import("./db.server"), import("./session.server")]);
  const admin = await requireAdmin();
  return { sql: db(), admin };
}

export const adminListUsers = createServerFn({ method: "GET" }).handler(async () => {
  const { sql } = await adminSql();
  const rows = await sql`
    select id, full_name, phone, created_at from connectionzabongo_users
    order by created_at desc limit 1000`;
  return rows as AdminUser[];
});

export const adminUserVideos = createServerFn({ method: "GET" })
  .inputValidator(z.object({ userId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { sql } = await adminSql();
    const rows = await sql`
      select v.id, v.title, v.price, a.status, a.source, a.updated_at,
             (select p.status from connectionzabongo_dalipay_payments p
              where p.user_id = ${data.userId} and p.video_id = v.id
              order by p.created_at desc limit 1) as last_payment_status
      from connectionzabongo_videos v
      left join connectionzabongo_video_access a on a.video_id = v.id and a.user_id = ${data.userId}
      order by v.created_at desc`;
    return rows.map(
      (r): AdminUserVideo => ({
        id: r.id,
        title: r.title,
        price: r.price,
        status: r.status ?? null,
        source: r.source ?? null,
        updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : null,
        lastPaymentStatus: r.last_payment_status ?? null,
      }),
    );
  });

export const adminSetVideoAccess = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      userId: z.string().uuid(),
      videoId: z.string().uuid(),
      status: z.enum(["paid", "unpaid"]),
    }),
  )
  .handler(async ({ data }) => {
    const { sql, admin } = await adminSql();
    const rows = await sql`
      insert into connectionzabongo_video_access (user_id, video_id, status, source, payment_id, updated_by, updated_at)
      select u.id, v.id, ${data.status}, 'admin', null, ${admin.id}, now()
      from connectionzabongo_users u, connectionzabongo_videos v
      where u.id = ${data.userId} and v.id = ${data.videoId}
      on conflict (user_id, video_id) do update
        set status = excluded.status, source = 'admin', payment_id = null,
            updated_by = excluded.updated_by, updated_at = now()
      returning user_id`;
    if (!rows[0]) throw new Error("Mtumiaji au video haipatikani.");
    return { ok: true };
  });
