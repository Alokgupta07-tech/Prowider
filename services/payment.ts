import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { z } from "zod";
import { db, Problem, record, write } from "../lib/db";
export function sign(raw: string) {
  const key = process.env.WEBHOOK_SECRET;
  if (!key || key.length < 32) throw Error("Check WEBHOOK_SECRET");
  return createHmac("sha256", key).update(raw).digest("hex");
}
export async function webhook(raw: string, signature: string) {
  if (
    !/^[a-f0-9]{64}$/.test(signature) ||
    !timingSafeEqual(Buffer.from(signature), Buffer.from(sign(raw)))
  )
    throw new Problem(401, "Invalid signature");
  const { id, payment, outcome } = z
    .object({
      id: z.uuid(),
      payment: z.uuid(),
      outcome: z.enum(["success", "failed"]),
    })
    .parse(JSON.parse(raw));
  return write(async (c) => {
    const {
      rows: [p],
    } = await c.query("select * from payments where id=$1 for update", [
      payment,
    ]);
    if (!p) throw new Problem(404, "Payment not found");
    const applied = p.status === "pending";
    const inserted = await c.query(
      "insert into events(id,payment,outcome,applied) values($1,$2,$3,$4) on conflict(id) do nothing",
      [id, payment, outcome, applied],
    );
    if (!inserted.rowCount || !applied) {
      await record(
        c,
        "Ignored duplicate or late callback · " + payment.slice(0, 8),
      );
      return { result: "ignored", id };
    }
    await c.query("update payments set status=$2,processed=now() where id=$1", [
      payment,
      outcome,
    ]);
    if (outcome === "success") {
      await c.query("update providers set subscribed_at=now() where id=$1", [
        p.provider,
      ]);
      await c.query("insert into allowances(provider,payment) values($1,$2)", [
        p.provider,
        payment,
      ]);
    }
    await record(c, "Provider " + p.provider + " · payment " + outcome);
    return { result: outcome, id };
  });
}
export async function simulate(payment: string, mode: string) {
  let event = {
    payment,
    id: randomUUID(),
    outcome: mode === "failed" ? "failed" : "success",
  };
  if (mode === "duplicate") {
    const {
      rows: [original],
    } = await db().query(
      "select id,payment,outcome from events where payment=$1 and applied",
      [payment],
    );
    if (!original)
      throw new Problem(409, "Process a payment before replaying it.");
    event = original;
  }
  const raw = JSON.stringify(event);
  return webhook(raw, mode === "invalid" ? "0".repeat(64) : sign(raw));
}
