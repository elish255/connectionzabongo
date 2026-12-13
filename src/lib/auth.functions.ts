import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const phoneSchema = z
  .string()
  .max(20)
  .transform((raw) => {
    let d = raw.replace(/\D/g, "");
    if (d.startsWith("0")) d = "255" + d.slice(1);
    else if (d.length === 9) d = "255" + d;
    return d;
  })
  .refine((d) => /^255[67]\d{8}$/.test(d), "Weka namba sahihi ya simu, mfano 0712345678");

const passwordSchema = z.string().min(8, "Password iwe na herufi 8 au zaidi").max(128);

function emailFromName(fullName: string) {
  const localPart = fullName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "");
  return `${localPart || "customer"}@gmail.com`;
}

export const getCurrentUser = createServerFn({ method: "GET" }).handler(async () => {
  const { getSessionUser } = await import("./session.server");
  return getSessionUser();
});

export const signUp = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      fullName: z.string().trim().min(2).max(100),
      phone: phoneSchema,
      password: passwordSchema,
    }),
  )
  .handler(async ({ data }) => {
    const { db } = await import("./db.server");
    const { hashPassword, createSession } = await import("./session.server");
    const passwordHash = await hashPassword(data.password);
    const rows = await db()`
      insert into connectionzabongo_users (full_name, phone, password_hash, email)
      values (${data.fullName}, ${data.phone}, ${passwordHash}, ${emailFromName(data.fullName)})
      on conflict (phone) do nothing
      returning id`;
    if (!rows[0]) throw new Error("Namba hii tayari imesajiliwa. Ingia badala yake.");
    await createSession(rows[0].id);
    return { ok: true };
  });

export const signIn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ phone: phoneSchema, password: z.string().min(1).max(128) }))
  .handler(async ({ data }) => {
    const { db } = await import("./db.server");
    const { verifyPassword, createSession } = await import("./session.server");
    const rows =
      await db()`select id, password_hash from connectionzabongo_users where phone = ${data.phone}`;
    const user = rows[0];
    const valid = user ? await verifyPassword(data.password, user.password_hash) : false;
    if (!user || !valid) throw new Error("Namba au password si sahihi");
    await createSession(user.id);
    return { ok: true };
  });

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  const { destroySession } = await import("./session.server");
  await destroySession();
  return { ok: true };
});
