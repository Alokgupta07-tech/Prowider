import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { createHash, timingSafeEqual } from "node:crypto";
import { db, Problem } from "./db";
function key() {
  const k = process.env.SESSION_SECRET;
  if (!k || k.length < 32) throw Error("Check SESSION_SECRET");
  return new TextEncoder().encode(k);
}
export async function authorized() {
  const value = (await cookies()).get("review")?.value;
  if (!value) return false;
  try {
    return (
      (await jwtVerify(value, key(), { algorithms: ["HS256"] })).payload.sub ===
      "reviewer"
    );
  } catch {
    return false;
  }
}
const hash = (s: string) => createHash("sha256").update(s).digest();
export async function login(password: string) {
  const expected = process.env.TEST_ADMIN_PASSWORD;
  if (!expected || expected.length < 12)
    throw new Problem(503, "Reviewer access not configured");
  if (!timingSafeEqual(hash(password), hash(expected)))
    throw new Problem(401, "Incorrect reviewer password");
  const token = await new SignJWT({})
    .setSubject("reviewer")
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("8h")
    .sign(key());
  (await cookies()).set("review", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 28800,
  });
}
export async function limit(req: Request, action: string, max: number) {
  const ip = process.env.VERCEL
    ? req.headers.get("x-vercel-forwarded-for") || "unknown"
    : "local";
  const result = await db().query(
    `insert into limits values($1,1,now()+interval '1 minute') on conflict(key) do update
 set hits=case when limits.expires<=now() then 1 else limits.hits+1 end,
 expires=case when limits.expires<=now() then excluded.expires else limits.expires end returning hits`,
    [action + hash(ip).toString("hex")],
  );
  if (result.rows[0].hits > max)
    throw new Problem(429, "Too many requests. Please wait a minute.");
}
