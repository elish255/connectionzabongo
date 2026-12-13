import { deleteCookie, getCookie, setCookie } from "@tanstack/react-start/server";
import { db } from "./db.server";

const COOKIE = "czb_session";
const SESSION_DAYS = 30;
const PBKDF2_ITERATIONS = 100_000;

export type SessionUser = {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  isAdmin: boolean;
};

const enc = new TextEncoder();
const toHex = (buf: ArrayBuffer | Uint8Array) =>
  Array.from(buf instanceof Uint8Array ? buf : new Uint8Array(buf), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
const fromHex = (hex: string) => new Uint8Array(hex.match(/../g)!.map((h) => parseInt(h, 16)));

async function pbkdf2(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  return new Uint8Array(
    await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256),
  );
}

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(hash)}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [scheme, iter, saltHex, hashHex] = stored.split("$");
  if (scheme !== "pbkdf2" || !iter || !saltHex || !hashHex) return false;
  const actual = await pbkdf2(password, fromHex(saltHex), Number(iter));
  const expected = fromHex(hashHex);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i]! ^ expected[i]!;
  return diff === 0;
}

async function sha256Hex(value: string) {
  return toHex(await crypto.subtle.digest("SHA-256", enc.encode(value)));
}

export async function createSession(userId: string) {
  const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db()`insert into connectionzabongo_sessions (token_hash, user_id, expires_at)
             values (${await sha256Hex(token)}, ${userId}, ${expires.toISOString()})`;
  // SameSite=None + Secure keeps the session working inside the v0 preview iframe;
  // server functions are protected separately by the CSRF middleware in start.ts.
  setCookie(COOKIE, token, { httpOnly: true, secure: true, sameSite: "none", path: "/", expires });
}

export async function destroySession() {
  const token = getCookie(COOKIE);
  if (token)
    await db()`delete from connectionzabongo_sessions where token_hash = ${await sha256Hex(token)}`;
  deleteCookie(COOKIE, { httpOnly: true, secure: true, sameSite: "none", path: "/" });
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const token = getCookie(COOKIE);
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const rows = await db()`
    select u.id, u.full_name, u.phone, u.email,
           exists(select 1 from connectionzabongo_user_roles r where r.user_id = u.id and r.role = 'admin') as is_admin
    from connectionzabongo_sessions s
    join connectionzabongo_users u on u.id = s.user_id
    where s.token_hash = ${await sha256Hex(token)} and s.expires_at > now()`;
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    full_name: row.full_name,
    phone: row.phone,
    email: row.email,
    isAdmin: row.is_admin === true,
  };
}

export async function requireUser() {
  const user = await getSessionUser();
  if (!user) throw new Error("Unauthorized: tafadhali ingia kwanza");
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (!user.isAdmin) throw new Error("Forbidden: admin only");
  return user;
}
