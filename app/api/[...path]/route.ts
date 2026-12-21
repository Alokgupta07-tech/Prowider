import { cookies } from "next/headers";
import { z } from "zod";
import { randomInt, randomUUID } from "node:crypto";
import { authorized, limit, login } from "@/lib/auth";
import { db, Problem, record, write } from "@/lib/db";
import { submit, retry, retryAll, notify } from "@/services/allocation";
import { integrity, operations, overview } from "@/services/report";
import { simulate, webhook } from "@/services/payment";
export const runtime = "nodejs";
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const provider = z.number().int().min(1).max(8);
async function generate(body: unknown) {
  const { count, service, duplicate, fail } = z
    .object({
      count: z.union([z.literal(1), z.literal(10), z.literal(20)]),
      service: z.number().int().min(0).max(3),
      duplicate: z.boolean().optional(),
      fail: z.boolean().optional(),
    })
    .parse(body);
  const batch = randomUUID(),
    start = Date.now();
  const base = randomInt(100000000, 999999970);
  const requests = Array.from({ length: count }, async (_, i) => {
    const index = duplicate ? 0 : i;
    const t = Date.now();
    try {
      const r = await submit(
        {
          name: "Demo " + ["Anika", "Rahul", "Maya", "Arjun"][index % 4],
          city: ["Pune", "Delhi", "Chennai"][index % 3],
          mobile: "9" + (base + index),
          service: service || 1 + (index % 3),
          description: "Test enquiry · " + batch.slice(0, 8),
        },
        fail,
      );
      return { ...r, ms: Date.now() - t };
    } catch (e) {
      return {
        status:
          e instanceof Problem && e.status === 409 ? "duplicate" : "error",
        assignments: 0,
        ms: Date.now() - t,
      };
    }
  });
  const rows = await Promise.all(requests);
  const counts = (s: string) => rows.filter((r) => r.status === s).length;
  return {
    batch,
    start,
    end: Date.now(),
    count,
    stored: counts("allocated") + counts("pending"),
    allocated: counts("allocated"),
    pending: counts("pending"),
    duplicates: counts("duplicate"),
    errors: counts("error"),
    assignments: rows.reduce((a, r) => a + r.assignments, 0),
    average: Math.round(rows.reduce((a, r) => a + r.ms, 0) / count),
    rows,
    checks: await integrity(),
  };
}
async function handle(req: Request) {
  try {
    const url = new URL(req.url);
    const route = req.method + " " + url.pathname.slice(5);
    if (route === "GET health") {
      await db().query("select 1 from services");
      return json({ ok: true });
    }
    if (route === "GET services")
      return json(
        (await db().query("select id,name from services order by id")).rows,
      );
    let raw = "";
    if (req.method !== "GET") {
      const reader = req.body?.getReader();
      const pieces: Uint8Array[] = [];
      let size = 0;
      while (reader) {
        const { value, done } = await reader.read();
        if (done) break;
        if ((size += value.length) > 16384)
          throw new Problem(413, "Request too large");
        pieces.push(value);
      }
      raw = Buffer.concat(pieces).toString();
      if (route === "POST webhook/payment-success")
        return json(await webhook(raw, req.headers.get("x-signature") || ""));
      const origin = req.headers.get("origin");
      if (
        origin &&
        origin !== (process.env.APP_URL || url.origin).replace(/\/$/, "")
      )
        throw new Problem(403, "Origin rejected");
      if (!req.headers.get("content-type")?.startsWith("application/json"))
        throw new Problem(415, "JSON required");
    }
    const b = JSON.parse(raw || "{}") ?? {};
    if (route === "POST leads") {
      await limit(req, "lead", 60);
      return json(await submit(b), 201);
    }
    if (route === "POST test/login") {
      await limit(req, "auth", 10);
      await login(z.string().parse(b.password));
      return json({ ok: true });
    }
    if (!(await authorized())) throw new Problem(401, "Sign in to continue");
    switch (route) {
      case "POST test/logout":
        (await cookies()).delete("review");
        return json({ ok: true });
      case "GET dashboard":
        return json(await overview(url.searchParams));
      case "GET providers":
        return json(
          (await db().query("select * from roster order by id")).rows,
        );
      case "GET test/events":
        return json(await operations());
      case "GET test/integrity":
        return json(await integrity());
      case "POST test/generate-leads":
        return json(await generate(b));
      case "POST subscribe":
        return json(
          (
            await db().query(
              "insert into payments(provider) values($1) returning *",
              [provider.parse(b.provider)],
            )
          ).rows[0],
          201,
        );
      case "POST test/payment":
        return json(
          await simulate(
            z.uuid().parse(b.payment),
            z.enum(["success", "failed", "duplicate", "invalid"]).parse(b.mode),
          ),
        );
      case "POST test/retry-allocation":
        return json(
          b.id ? await retry(z.uuid().parse(b.id)) : await retryAll(),
        );
      case "POST test/retry-notification":
        return json(await notify(z.number().int().positive().parse(b.id)));
      case "PATCH test/providers":
        return json(
          await write(async (c) => {
            const id = provider.parse(b.provider),
              active = z.boolean().parse(b.active);
            await c.query("update providers set active=$2 where id=$1", [
              id,
              active,
            ]);
            await record(
              c,
              "Provider " + id + (active ? " activated" : " paused"),
            );
            return { active };
          }),
        );
      default:
        throw new Problem(404, "Unknown operation");
    }
  } catch (e) {
    if (e instanceof Problem) return json({ error: e.message }, e.status);
    if (e instanceof z.ZodError || e instanceof SyntaxError)
      return json({ error: "Check your input." }, 400);
    console.error(
      "Request failed",
      (e as { code?: string }).code || "internal error",
    );
    return json({ error: "Service unavailable. Please try again." }, 503);
  }
}
export { handle as GET, handle as POST, handle as PATCH };
