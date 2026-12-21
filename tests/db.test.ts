import {
  test,
  expect,
  beforeAll,
  beforeEach,
  afterAll,
  afterEach,
} from "vitest";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { notify, retry, submit } from "../services/allocation";
import { webhook, sign } from "../services/payment";
import { integrity, overview } from "../services/report";
import { existsSync } from "node:fs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = new URL(process.env.TEST_DATABASE_URL || "");
if (!url.pathname.endsWith("_test"))
  throw Error("Use a dedicated database ending in _test");
const schema = "suite_" + randomUUID().replaceAll("-", "");
url.searchParams.set("options", "-c search_path=" + schema);
process.env.DATABASE_URL = url.toString();
process.env.WEBHOOK_SECRET = randomUUID();
const sql = async (q: string, args: unknown[] = []) =>
  (await db().query(q, args)).rows;
const lead = (i: number, service = 1) => ({
  name: "Test User",
  mobile: String(9000000000 + i),
  city: "Delhi",
  description: "Test",
  service,
});
const batch = (n: number, fn: (i: number) => Promise<unknown>) =>
  Promise.all(Array.from({ length: n }, (_, i) => fn(i)));
const payment = async () =>
  (await sql("insert into payments(provider) values(1) returning id"))[0]
    .id as string;
const event = (payment: string, outcome = "success", id = randomUUID()) => {
  const raw = JSON.stringify({ payment, id, outcome });
  return webhook(raw, sign(raw));
};
const remaining = async () =>
  (await sql("select remaining from roster where id=1"))[0].remaining;
beforeAll(async () => {
  await sql("create schema " + schema);
  await sql(readFileSync("database/migrations/001.sql", "utf8"));
});
beforeEach(async () => {
  await sql("truncate providers,services,activity cascade");
  await sql(readFileSync("database/seed.sql", "utf8"));
});
afterEach(async () =>
  expect(Object.values(await integrity())).toEqual(Array(9).fill(0)),
);
afterAll(async () => {
  await sql("drop schema " + schema + " cascade");
  await db().end();
});
test.each([
  [1, [1, 2, 3]],
  [2, [5, 6, 7]],
  [3, [1, 2, 4]],
] as const)("service %i", async (s, ids) => {
  await submit(lead(1, s));
  expect(
    (await sql("select provider from assignments order by provider")).map(
      (r) => r.provider,
    ),
  ).toEqual(ids);
});
test("concurrent duplicates and distinct service", async () => {
  const results = await Promise.allSettled(
    Array.from({ length: 20 }, () => submit(lead(1))),
  );
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(
    results.filter((r) => r.status === "rejected" && r.reason.status === 409),
  ).toHaveLength(19);
  expect((await submit(lead(1, 2))).assignments).toBe(3);
});
test("20 simultaneous submissions", async () => {
  await batch(20, (i) => submit(lead(i)));
  expect(await overview(new URLSearchParams())).toMatchObject({
    pending: 10,
    enquiries: 20,
    matches: 30,
  });
  expect(await remaining()).toBe(0);
});
test("mixed requests share provider capacity", async () => {
  await batch(30, (i) => submit(lead(i, (i % 3) + 1)));
  expect(await remaining()).toBe(0);
});
test("last slot", async () => {
  await batch(9, (i) => submit(lead(i)));
  const res = await batch(10, (i) => submit(lead(i + 10)));
  expect(
    res.filter((r) => (r as { assignments: number }).assignments === 3),
  ).toHaveLength(1);
});
test("mandatory paused and concurrent retries", async () => {
  await sql("update providers set active=false where id=1");
  const r = await submit(lead(0));
  expect(r.status).toBe("pending");
  await sql("update providers set active=true");
  const retries = await Promise.allSettled([retry(r.id), retry(r.id)]);
  expect(retries.filter((r) => r.status === "fulfilled")).toHaveLength(1);
});
test("optional skip and insufficient pool", async () => {
  await sql("update providers set active=false where id=2");
  expect((await submit(lead(0))).assignments).toBe(3);
  expect(await sql("select * from assignments where provider=2")).toHaveLength(
    0,
  );
  await sql("update providers set active=false where id=3");
  expect((await submit(lead(1))).assignments).toBe(0);
});
test("rotation survives reconnection and reseeding", async () => {
  await submit(lead(0));
  await sql(readFileSync("database/seed.sql", "utf8"));
  await db().end();
  delete (globalThis as { db?: unknown }).db;
  const r = await submit(lead(1));
  expect(
    (
      await sql("select provider from assignments where lead=$1 order by id", [
        r.id,
      ])
    ).map((x) => x.provider),
  ).toEqual([1, 4, 2]);
});
test("new month", async () => {
  await submit(lead(0));
  await sql("update allowances set period=period-interval '1 month'");
  expect(await remaining()).toBe(10);
  await submit(lead(1));
  expect(await remaining()).toBe(9);
});
test("replayed and concurrent callbacks", async () => {
  await submit(lead(0));
  const p = await payment(),
    id = randomUUID();
  await batch(10, () => event(p, "success", id));
  expect(await remaining()).toBe(10);
  await batch(3, (i) => submit(lead(i + 1)));
  await event(p, "success", id);
  await event(p);
  await event(p, "failed");
  expect(await remaining()).toBe(7);
  expect(await sql("select * from events where applied")).toHaveLength(1);
});
test("failed payment and invalid signature", async () => {
  await submit(lead(0));
  const p = await payment();
  await expect(webhook("{}", "0".repeat(64))).rejects.toMatchObject({
    status: 401,
  });
  expect(await sql("select * from events")).toHaveLength(0);
  await event(p, "failed");
  expect(await remaining()).toBe(9);
});
test("renewal during allocation", async () => {
  const p = await payment();
  await Promise.all([event(p), batch(10, (i) => submit(lead(i)))]);
  expect(
    await sql("select * from allowances where payment is not null"),
  ).toHaveLength(1);
});
test("failed delivery and simultaneous retries", async () => {
  const r = await submit(lead(1), true);
  expect(r.unsent).toBe(3);
  const id = (await sql("select id from notifications"))[0].id;
  await Promise.all([notify(id), notify(id)]);
  expect(
    (await sql("select attempts from notifications where id=$1", [id]))[0]
      .attempts,
  ).toBe(2);
  expect(await remaining()).toBe(9);
});
test("interrupted allocation rolls back", async () => {
  await sql("alter table assignments add constraint inject check(provider<>3)");
  try {
    await expect(submit(lead(2))).rejects.toMatchObject({ code: "23514" });
    expect(await sql("select * from leads")).toHaveLength(0);
    expect(await remaining()).toBe(10);
  } finally {
    await sql("alter table assignments drop constraint inject");
  }
});
