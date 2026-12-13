import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type PaymentStatus =
  "pending" | "processing" | "success" | "failed" | "error" | "amount_mismatch";
export type PaymentChoice = "video" | "wiki" | "mwezi";
export type AccessStatus = "paid" | "unpaid";
export type AccessSource = "dalipay" | "splashpay" | "admin";
export type AccessReason = "free" | "admin" | "video" | "subscription";
export type PaymentProvider = "dalipay" | "splashpay";

export const getPaymentProvider = createServerFn({ method: "GET" }).handler(async () => {
  const { db } = await import("./db.server");
  const [setting] =
    await db()`select value from connectionzabongo_settings where key = 'payment_provider'`;
  return setting?.value === "splashpay" ? ("splashpay" as const) : ("dalipay" as const);
});

export const adminSetPaymentProvider = createServerFn({ method: "POST" })
  .inputValidator(z.object({ provider: z.enum(["dalipay", "splashpay"]) }))
  .handler(async ({ data }) => {
    const { requireAdmin } = await import("./session.server");
    await requireAdmin();
    const { db } = await import("./db.server");
    await db()`
      insert into connectionzabongo_settings (key, value, updated_at)
      values ('payment_provider', ${data.provider}, now())
      on conflict (key) do update set value = excluded.value, updated_at = now()`;
    return { ok: true };
  });

export type PaymentSummary = {
  id: string;
  status: PaymentStatus;
  expected_amount: number;
  paid_amount: number | null;
  failure_reason: string | null;
  created_at: string;
};

const PROVIDERS = ["Tigo", "Airtel", "Halopesa", "Azampesa", "Mpesa"] as const;
const PAYMENT_CHOICES = ["video", "wiki", "mwezi"] as const;
const FINAL_STATUSES: PaymentStatus[] = ["success", "failed", "error", "amount_mismatch"];

function toLocalMsisdn(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("255")) digits = "0" + digits.slice(3);
  else if (digits.length === 9) digits = "0" + digits;
  return /^0[67]\d{8}$/.test(digits) ? digits : null;
}

function newExternalId() {
  const bytes = crypto.getRandomValues(new Uint8Array(13));
  return "CZB" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function server() {
  const [{ db }, session] = await Promise.all([import("./db.server"), import("./session.server")]);
  return { sql: db(), ...session };
}

export const getVideoAccess = createServerFn({ method: "GET" })
  .inputValidator(z.object({ videoId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { sql, getSessionUser } = await server();
    const user = await getSessionUser();
    if (!user) return { reason: null, payment: null, revokedByAdmin: false };
    const { videoAccessReason } = await import("./entitlements.server");
    const [reason, access, payments] = await Promise.all([
      videoAccessReason(sql, user.id, user.isAdmin, data.videoId),
      sql`select status, source from connectionzabongo_video_access
          where user_id = ${user.id} and video_id = ${data.videoId}`,
      sql`select id, status, expected_amount, paid_amount, failure_reason, created_at
          from connectionzabongo_dalipay_payments
          where user_id = ${user.id} and video_id = ${data.videoId} and package_code = 'video'
          order by created_at desc limit 1`,
    ]);
    return {
      reason,
      payment: (payments[0] ?? null) as PaymentSummary | null,
      revokedByAdmin: access[0]?.status === "unpaid" && access[0]?.source === "admin",
    };
  });

export const startDalipayPayment = createServerFn({ method: "POST" })
  .inputValidator(
    z
      .object({
        packageCode: z.enum(PAYMENT_CHOICES),
        videoId: z.string().uuid().nullable(),
        phone: z.string().min(9).max(20),
        provider: z.enum(PROVIDERS),
      })
      .refine((d) => d.packageCode !== "video" || d.videoId !== null, {
        message: "Chagua video",
        path: ["videoId"],
      }),
  )
  .handler(async ({ data }) => {
    const { sql, requireUser } = await server();
    const user = await requireUser();
    const accountNumber = toLocalMsisdn(data.phone);
    if (!accountNumber) throw new Error("Namba ya simu si sahihi. Tumia mfano 0712345678.");
    const [providerSetting] =
      await sql`select value from connectionzabongo_settings where key = 'payment_provider'`;
    const paymentGateway = providerSetting?.value === "splashpay" ? "splashpay" : "dalipay";

    let price: number;
    if (data.packageCode === "video") {
      const [video] =
        await sql`select price, is_free from connectionzabongo_videos where id = ${data.videoId}`;
      if (!video) throw new Error("Video haipatikani.");
      if (video.is_free) throw new Error("Video hii ni ya bure. Hakuna malipo yanayohitajika.");
      const [access] = await sql`select status from connectionzabongo_video_access
                                 where user_id = ${user.id} and video_id = ${data.videoId}`;
      if (access?.status === "paid") throw new Error("Tayari una ruhusa ya video hii.");
      price = Number(video.price);
    } else {
      const [pkg] =
        await sql`select price from connectionzabongo_packages where code = ${data.packageCode}`;
      if (!pkg) throw new Error("Kifurushi hiki hakipatikani.");
      price = Number(pkg.price);
    }
    if (!Number.isInteger(price) || price < 1 || price > 5_000_000) {
      throw new Error("Bei ya malipo haipo sahihi. Wasiliana na admin.");
    }

    const videoId = data.packageCode === "video" ? data.videoId : null;
    const [inFlight] = await sql`
      select id from connectionzabongo_dalipay_payments
      where user_id = ${user.id} and package_code = ${data.packageCode}
        and video_id is not distinct from ${videoId}
        and payment_gateway = ${paymentGateway}
        and status in ('pending','processing') and created_at > now() - interval '5 minutes'
      limit 1`;
    if (inFlight) return { paymentId: inFlight.id as string };

    const externalId =
      paymentGateway === "splashpay" ? `INV-${crypto.randomUUID()}` : newExternalId();
    const [payment] = await sql`
      insert into connectionzabongo_dalipay_payments
        (user_id, video_id, package_code, external_id, account_number, provider, expected_amount, payment_gateway)
      values (${user.id}, ${videoId}, ${data.packageCode}, ${externalId}, ${accountNumber}, ${data.provider}, ${price}, ${paymentGateway})
      returning id`;
    if (!payment) throw new Error("Imeshindikana kuanzisha malipo. Jaribu tena.");

    try {
      if (paymentGateway === "splashpay") {
        const { createSplashPayPayment } = await import("./splashpay.server");
        const result = await createSplashPayPayment({
          amount: price,
          reference: externalId,
          phone: `255${accountNumber.slice(1)}`,
          customerName: user.full_name,
          customerEmail: user.email,
        });
        if (result.reference !== externalId)
          throw new Error("SplashPay returned an unexpected reference");
        await sql`update connectionzabongo_dalipay_payments
                  set reference = ${result.reference}, status = 'processing', updated_at = now()
                  where id = ${payment.id}`;
      } else {
        const { createCollection } = await import("./dalipay.server");
        const collection = await createCollection({
          accountNumber,
          amount: price,
          provider: data.provider,
          externalId,
          ...(user.full_name ? { customerName: user.full_name } : {}),
        });
        await sql`update connectionzabongo_dalipay_payments
                  set dalipay_uuid = ${collection.uuid}, reference = ${collection.reference ?? null},
                      status = 'processing', updated_at = now()
                  where id = ${payment.id}`;
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message.slice(0, 500) : "Payment request failed";
      console.error(`[${paymentGateway}] create payment failed:`, reason);
      await sql`update connectionzabongo_dalipay_payments
                set status = 'error', failure_reason = ${reason}, updated_at = now()
                where id = ${payment.id}`;
      throw new Error(
        paymentGateway === "splashpay"
          ? "SplashPay haikupokea ombi la malipo. Hakikisha namba na ujaribu tena."
          : "Push haikupokea ombi la malipo. Hakikisha namba na mtandao, kisha jaribu tena.",
      );
    }
    return { paymentId: payment.id as string };
  });

export const checkDalipayPayment = createServerFn({ method: "POST" })
  .inputValidator(z.object({ paymentId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { sql, requireUser } = await server();
    const user = await requireUser();
    const [payment] = await sql`
      select id, user_id, video_id, package_code, external_id, reference, dalipay_uuid,
             payment_gateway, expected_amount, status,
             created_at < now() - interval '5 minutes' as expired
      from connectionzabongo_dalipay_payments
      where id = ${data.paymentId} and user_id = ${user.id}`;
    if (!payment) throw new Error("Malipo hayapatikani.");

    // Stops polling for payments that never reached a final state, so the client is never stuck waiting.
    const expireStalePayment = async (): Promise<{ status: PaymentStatus } | null> => {
      if (!payment.expired) return null;
      await sql`update connectionzabongo_dalipay_payments
                set status = 'failed', failure_reason = 'Muda wa uthibitisho umeisha. Jaribu tena.', updated_at = now()
                where id = ${payment.id} and status in ('pending','processing')`;
      return { status: "failed" };
    };

    if (FINAL_STATUSES.includes(payment.status)) {
      return { status: payment.status as PaymentStatus };
    }
    if (payment.payment_gateway === "dalipay" && !payment.dalipay_uuid) {
      return (await expireStalePayment()) ?? { status: payment.status as PaymentStatus };
    }

    let remote: {
      status: string;
      amount: number | string;
      reference?: string;
      currency?: string;
      uuid?: string;
      external_id?: string;
    };
    try {
      if (payment.payment_gateway === "splashpay") {
        const { getSplashPayPaymentStatus } = await import("./splashpay.server");
        remote = await getSplashPayPaymentStatus(payment.reference ?? payment.external_id);
      } else {
        const { getCollectionStatus } = await import("./dalipay.server");
        remote = await getCollectionStatus(payment.dalipay_uuid);
      }
    } catch (err) {
      console.error(
        `[${payment.payment_gateway}] status check failed:`,
        err instanceof Error ? err.message : err,
      );
      return (await expireStalePayment()) ?? { status: payment.status as PaymentStatus };
    }

    if (remote.status === "success") {
      const paidAmount = Number(remote.amount);
      const matches =
        payment.payment_gateway === "splashpay"
          ? remote.reference === payment.external_id &&
            payment.reference === payment.external_id &&
            (remote.currency ?? "").toUpperCase() === "TZS" &&
            paidAmount === Number(payment.expected_amount)
          : remote.uuid === payment.dalipay_uuid &&
            (remote.external_id === undefined || remote.external_id === payment.external_id) &&
            (remote.currency ?? "TZS").toUpperCase() === "TZS" &&
            paidAmount === Number(payment.expected_amount);

      if (!matches) {
        await sql`update connectionzabongo_dalipay_payments
                  set status = 'amount_mismatch',
                      paid_amount = ${Number.isFinite(paidAmount) ? Math.round(paidAmount) : null},
                      failure_reason = 'Kiasi au taarifa za malipo hazilingani na bei',
                      updated_at = now()
                  where id = ${payment.id} and status <> 'success'`;
        return { status: "amount_mismatch" as PaymentStatus };
      }

      // Each guarded update and its grant run in one statement, so concurrent polls grant access once.
      if (payment.package_code === "video") {
        await sql`
          with transitioned as (
            update connectionzabongo_dalipay_payments
            set status = 'success', paid_amount = ${paidAmount}, updated_at = now()
            where id = ${payment.id} and status <> 'success'
            returning id, user_id, video_id
          )
          insert into connectionzabongo_video_access (user_id, video_id, status, source, payment_id, updated_by, updated_at)
            select user_id, video_id, 'paid', ${payment.payment_gateway}, id, null, now() from transitioned
          on conflict (user_id, video_id) do update
            set status = 'paid', source = ${payment.payment_gateway}, payment_id = excluded.payment_id,
                updated_by = null, updated_at = now()`;
      } else {
        await sql`
          with transitioned as (
            update connectionzabongo_dalipay_payments
            set status = 'success', paid_amount = ${paidAmount}, updated_at = now()
            where id = ${payment.id} and status <> 'success'
            returning id, user_id, package_code
          )
          insert into connectionzabongo_subscriptions (user_id, package_code, payment_id, starts_at, expires_at)
          select t.user_id, t.package_code, t.id, s.starts_at,
                 s.starts_at + make_interval(days => p.duration_days)
          from transitioned t
          join connectionzabongo_packages p on p.code = t.package_code
          cross join lateral (
            select coalesce(max(x.expires_at), now()) as starts_at
            from connectionzabongo_subscriptions x
            where x.user_id = t.user_id and x.expires_at > now()
          ) s`;
      }
      return { status: "success" as PaymentStatus };
    }

    if (
      remote.status === "failed" ||
      remote.status === "cancelled" ||
      remote.status === "expired"
    ) {
      await sql`update connectionzabongo_dalipay_payments
                set status = 'failed', failure_reason = 'Malipo yameshindwa au yameghairiwa', updated_at = now()
                where id = ${payment.id} and status <> 'success'`;
      return { status: "failed" as PaymentStatus };
    }

    const stale = await expireStalePayment();
    if (stale) return stale;

    await sql`update connectionzabongo_dalipay_payments set status = 'processing', updated_at = now()
              where id = ${payment.id} and status in ('pending','processing')`;
    return { status: "processing" as PaymentStatus };
  });
