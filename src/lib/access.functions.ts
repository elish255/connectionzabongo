import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isAdminUser, type AccessSource, type AccessStatus, type PaymentStatus } from "./payments.functions";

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

async function requireAdmin(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as SupabaseClient;
  if (!(await isAdminUser(db, userId))) throw new Error("Forbidden: admin only");
  return db;
}

export const adminListUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await requireAdmin(context.userId);
    const { data, error } = await db
      .from("profiles")
      .select("id,full_name,phone,created_at")
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) throw new Error("Imeshindikana kupata watumiaji.");
    return (data ?? []) as AdminUser[];
  });

export const adminUserVideos = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ userId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const db = await requireAdmin(context.userId);
    const [videos, access, payments] = await Promise.all([
      db.from("videos").select("id,title,price").order("created_at", { ascending: false }),
      db.from("video_access").select("video_id,status,source,updated_at").eq("user_id", data.userId),
      db
        .from("dalipay_payments")
        .select("video_id,status,created_at")
        .eq("user_id", data.userId)
        .order("created_at", { ascending: false }),
    ]);
    if (videos.error || access.error || payments.error) throw new Error("Imeshindikana kupata video.");

    const accessByVideo = new Map(access.data.map((a) => [a.video_id as string, a]));
    const lastPaymentByVideo = new Map<string, PaymentStatus>();
    for (const p of payments.data) {
      if (!lastPaymentByVideo.has(p.video_id)) lastPaymentByVideo.set(p.video_id, p.status);
    }
    return videos.data.map((v): AdminUserVideo => {
      const a = accessByVideo.get(v.id);
      return {
        id: v.id,
        title: v.title,
        price: v.price,
        status: a?.status ?? null,
        source: a?.source ?? null,
        updated_at: a?.updated_at ?? null,
        lastPaymentStatus: lastPaymentByVideo.get(v.id) ?? null,
      };
    });
  });

export const adminSetVideoAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({
      userId: z.string().uuid(),
      videoId: z.string().uuid(),
      status: z.enum(["paid", "unpaid"]),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = await requireAdmin(context.userId);
    const { error } = await db.from("video_access").upsert(
      {
        user_id: data.userId,
        video_id: data.videoId,
        status: data.status,
        source: "admin",
        payment_id: null,
        updated_by: context.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,video_id" },
    );
    if (error) throw new Error("Imeshindikana kubadilisha ruhusa.");
    return { ok: true };
  });
