import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type AccessStatus = "paid" | "unpaid";
export type AccessSource = "dalipay" | "admin";
export type PaymentStatus = "pending" | "processing" | "success" | "failed" | "error" | "amount_mismatch";

export type PaymentSummary = {
  id: string;
  status: PaymentStatus;
  expected_amount: number;
  paid_amount: number | null;
  failure_reason: string | null;
  created_at: string;
};

const PROVIDERS = ["Tigo", "Airtel", "Halopesa", "Azampesa", "Mpesa"] as const;
const FINAL_STATUSES: PaymentStatus[] = ["success", "failed", "error", "amount_mismatch"];
const PAYMENT_COLUMNS = "id,status,expected_amount,paid_amount,failure_reason,created_at";

async function adminDb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as SupabaseClient;
}

export async function isAdminUser(db: SupabaseClient, userId: string) {
  const { data } = await db.from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle();
  return !!data;
}

function toLocalMsisdn(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("255")) digits = "0" + digits.slice(3);
  else if (digits.length === 9) digits = "0" + digits;
  return /^0[67]\d{8}$/.test(digits) ? digits : null;
}

function newExternalId() {
  const bytes = crypto.getRandomValues(new Uint8Array(13));
  return "MH" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export const getVideoAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ videoId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const db = await adminDb();
    const [{ data: access }, { data: payment }] = await Promise.all([
      db.from("video_access").select("status,source").eq("user_id", context.userId).eq("video_id", data.videoId).maybeSingle(),
      db
        .from("dalipay_payments")
        .select(PAYMENT_COLUMNS)
        .eq("user_id", context.userId)
        .eq("video_id", data.videoId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    return {
      status: (access?.status ?? null) as AccessStatus | null,
      source: (access?.source ?? null) as AccessSource | null,
      payment: (payment ?? null) as PaymentSummary | null,
    };
  });

export const startDalipayPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({
      videoId: z.string().uuid(),
      phone: z.string().min(9).max(20),
      provider: z.enum(PROVIDERS),
    }),
  )
  .handler(async ({ data, context }) => {
    const accountNumber = toLocalMsisdn(data.phone);
    if (!accountNumber) throw new Error("Namba ya simu si sahihi. Tumia mfano 0712345678.");

    const db = await adminDb();
    const { data: video } = await db.from("videos").select("id,price").eq("id", data.videoId).maybeSingle();
    if (!video) throw new Error("Video haipatikani.");
    const price = Number(video.price);
    if (!Number.isInteger(price) || price < 1 || price > 5_000_000) {
      throw new Error("Video hii haiwezi kulipiwa kwa Dalipay. Wasiliana na admin.");
    }

    const { data: access } = await db
      .from("video_access")
      .select("status")
      .eq("user_id", context.userId)
      .eq("video_id", data.videoId)
      .maybeSingle();
    if (access?.status === "paid") throw new Error("Tayari una ruhusa ya video hii.");

    const fiveMinutesAgo = new Date(Date.now() - 5 * 60_000).toISOString();
    const { data: inFlight } = await db
      .from("dalipay_payments")
      .select("id")
      .eq("user_id", context.userId)
      .eq("video_id", data.videoId)
      .in("status", ["pending", "processing"])
      .gte("created_at", fiveMinutesAgo)
      .limit(1)
      .maybeSingle();
    if (inFlight) return { paymentId: inFlight.id as string };

    const { data: profile } = await db.from("profiles").select("full_name").eq("id", context.userId).maybeSingle();
    const externalId = newExternalId();
    const { data: payment, error: insertError } = await db
      .from("dalipay_payments")
      .insert({
        user_id: context.userId,
        video_id: data.videoId,
        external_id: externalId,
        account_number: accountNumber,
        provider: data.provider,
        expected_amount: price,
      })
      .select("id")
      .single();
    if (insertError || !payment) throw new Error("Imeshindikana kuanzisha malipo. Jaribu tena.");

    const { createCollection, DalipayError } = await import("./dalipay.server");
    try {
      const collection = await createCollection({
        accountNumber,
        amount: price,
        provider: data.provider,
        externalId,
        customerName: profile?.full_name || undefined,
      });
      await db
        .from("dalipay_payments")
        .update({
          dalipay_uuid: collection.uuid,
          reference: collection.reference ?? null,
          status: "processing",
          updated_at: new Date().toISOString(),
        })
        .eq("id", payment.id);
    } catch (err) {
      const reason = err instanceof DalipayError ? err.message : "Dalipay request failed";
      console.error("[dalipay] create collection failed:", reason);
      await db
        .from("dalipay_payments")
        .update({ status: "error", failure_reason: reason, updated_at: new Date().toISOString() })
        .eq("id", payment.id);
      throw new Error("Dalipay haikupokea ombi la malipo. Hakikisha namba na mtandao, kisha jaribu tena.");
    }
    return { paymentId: payment.id as string };
  });

export const checkDalipayPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ paymentId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const db = await adminDb();
    const { data: payment } = await db
      .from("dalipay_payments")
      .select("id,user_id,video_id,external_id,dalipay_uuid,expected_amount,status")
      .eq("id", data.paymentId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!payment) throw new Error("Malipo hayapatikani.");
    if (FINAL_STATUSES.includes(payment.status) || !payment.dalipay_uuid) {
      return { status: payment.status as PaymentStatus };
    }

    const { getCollectionStatus } = await import("./dalipay.server");
    let remote;
    try {
      remote = await getCollectionStatus(payment.dalipay_uuid);
    } catch (err) {
      console.error("[dalipay] status check failed:", err instanceof Error ? err.message : err);
      return { status: payment.status as PaymentStatus };
    }

    const now = new Date().toISOString();
    if (remote.status === "success") {
      const paidAmount = Number(remote.amount);
      const matches =
        remote.uuid === payment.dalipay_uuid &&
        (remote.external_id === undefined || remote.external_id === payment.external_id) &&
        (remote.currency ?? "TZS").toUpperCase() === "TZS" &&
        paidAmount === Number(payment.expected_amount);

      if (!matches) {
        await db
          .from("dalipay_payments")
          .update({
            status: "amount_mismatch",
            paid_amount: Number.isFinite(paidAmount) ? Math.round(paidAmount) : null,
            failure_reason: "Kiasi au taarifa za malipo hazilingani na bei ya video",
            updated_at: now,
          })
          .eq("id", payment.id);
        return { status: "amount_mismatch" as PaymentStatus };
      }

      const { data: transitioned } = await db
        .from("dalipay_payments")
        .update({ status: "success", paid_amount: paidAmount, updated_at: now })
        .eq("id", payment.id)
        .neq("status", "success")
        .select("id");
      if (transitioned?.length) {
        await db.from("video_access").upsert(
          {
            user_id: payment.user_id,
            video_id: payment.video_id,
            status: "paid",
            source: "dalipay",
            payment_id: payment.id,
            updated_by: null,
            updated_at: now,
          },
          { onConflict: "user_id,video_id" },
        );
      }
      return { status: "success" as PaymentStatus };
    }

    if (remote.status === "failed") {
      await db
        .from("dalipay_payments")
        .update({ status: "failed", failure_reason: "Malipo yameshindwa au yameghairiwa", updated_at: now })
        .eq("id", payment.id);
      return { status: "failed" as PaymentStatus };
    }

    await db.from("dalipay_payments").update({ status: "processing", updated_at: now }).eq("id", payment.id);
    return { status: "processing" as PaymentStatus };
  });
