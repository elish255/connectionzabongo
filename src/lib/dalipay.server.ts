const COLLECTIONS_URL = "https://app.dalipay.co.tz/api/v1/collections";

export const DALIPAY_PROVIDERS = ["Tigo", "Airtel", "Halopesa", "Azampesa", "Mpesa"] as const;
export type DalipayProvider = (typeof DALIPAY_PROVIDERS)[number];

export type DalipayCollection = {
  uuid: string;
  reference?: string;
  status: string;
  amount: number | string;
  currency?: string;
  external_id?: string;
};

export class DalipayError extends Error {}

function authHeaders() {
  const publicKey = process.env["DALIPAY_PUBLIC_KEY"];
  const secretKey = process.env["DALIPAY_SECRET_KEY"];
  if (!publicKey || !secretKey) throw new DalipayError("Dalipay API keys are not configured");
  return {
    "X-Public-Key": publicKey,
    "X-Secret-Key": secretKey,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

async function request(url: string, init: RequestInit): Promise<DalipayCollection> {
  const res = await fetch(url, { ...init, headers: authHeaders(), signal: AbortSignal.timeout(20_000) });
  const json = (await res.json().catch(() => null)) as
    | { success?: boolean; message?: string; data?: DalipayCollection }
    | null;
  if (!res.ok || !json?.success || !json.data?.uuid) {
    throw new DalipayError(json?.message || `Dalipay request failed (${res.status})`);
  }
  return json.data;
}

export function createCollection(input: {
  accountNumber: string;
  amount: number;
  provider: DalipayProvider;
  externalId: string;
  customerName?: string;
}) {
  return request(COLLECTIONS_URL, {
    method: "POST",
    body: JSON.stringify({
      account_number: input.accountNumber,
      amount: input.amount,
      currency: "TZS",
      provider: input.provider,
      external_id: input.externalId,
      ...(input.customerName ? { customer_name: input.customerName.slice(0, 100) } : {}),
    }),
  });
}

export function getCollectionStatus(uuid: string) {
  if (!/^[0-9a-f-]{36}$/i.test(uuid)) throw new DalipayError("Invalid collection uuid");
  return request(`${COLLECTIONS_URL}/${encodeURIComponent(uuid)}/status`, { method: "GET" });
}
