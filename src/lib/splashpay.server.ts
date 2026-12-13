const API_BASE = "https://api.splashpay.co.tz/api/v1";

export type SplashPayStatus =
  "pending" | "processing" | "success" | "failed" | "cancelled" | "expired";

type SplashPayPayment = {
  reference: string;
  amount: number | string;
  currency: string;
  status: SplashPayStatus;
  provider_reference?: string;
};

export class SplashPayError extends Error {}

function headers(idempotencyKey?: string) {
  const key = process.env["SPLASHPAY_KEY"];
  const secret = process.env["SPLASHPAY_SECRET"];
  if (!key || !secret) throw new SplashPayError("SplashPay credentials are not configured");
  return {
    "X-API-KEY": key,
    "X-API-SECRET": secret,
    "Content-Type": "application/json",
    Accept: "application/json",
    ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
  };
}

async function post<T>(path: string, body: unknown, idempotencyKey?: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: headers(idempotencyKey),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const payload = (await response.json().catch(() => null)) as {
    status?: string;
    message?: string;
    data?: T;
  } | null;
  if (!response.ok || payload?.status !== "success" || !payload.data) {
    throw new SplashPayError(payload?.message || `SplashPay request failed (${response.status})`);
  }
  return payload.data;
}

export function createSplashPayPayment(input: {
  amount: number;
  reference: string;
  phone: string;
  customerName: string;
  customerEmail: string;
}) {
  return post<SplashPayPayment>(
    "/payments/mobile-money",
    {
      amount: input.amount,
      currency: "TZS",
      reference: input.reference,
      phone: input.phone,
      customer_name: input.customerName.slice(0, 100),
      customer_email: input.customerEmail,
    },
    input.reference,
  );
}

export function getSplashPayPaymentStatus(reference: string) {
  return post<SplashPayPayment>("/payments/check-status", { reference });
}
