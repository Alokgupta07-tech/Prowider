import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";
import pg from "pg";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = new URL(process.env.TEST_DATABASE_URL);
if (!url.pathname.endsWith("_test"))
  throw Error("Dedicated test database required");
const schema = "http_" + randomUUID().replaceAll("-", "");
const c = new pg.Client({ connectionString: url.href });
await c.connect();
await c.query("create schema " + schema);
await c.query("set search_path to " + schema);
url.searchParams.set("options", "-c search_path=" + schema);
const base = "http://127.0.0.1:3211";
const env = {
  ...process.env,
  DATABASE_URL: url.href,
  DATABASE_DIRECT_URL: url.href,
  APP_URL: base,
  TEST_ADMIN_PASSWORD: randomUUID(),
  SESSION_SECRET: randomUUID(),
  WEBHOOK_SECRET: randomUUID(),
  VERCEL_ENV: "production",
};
let server;
async function start() {
  server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3211",
    ],
    { env, stdio: "inherit" },
  );
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error("Server exited");
    if (
      await fetch(base + "/api/health")
        .then((r) => r.ok)
        .catch(() => false)
    )
      return;
    await wait(300);
  }
  throw Error("Health check timed out");
}
async function stop() {
  if (server && server.exitCode === null && !server.killed) {
    const closed = once(server, "exit");
    server.kill();
    await closed;
  }
}
async function send(i, service = 1) {
  const res = await fetch(base + "/api/leads", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Demo",
      city: "Pune",
      description: "Example",
      mobile: String(9000000000 + i),
      service,
    }),
  });
  return { code: res.status, ...(await res.json()) };
}
try {
  const job = spawn(process.execPath, ["database/deploy.mjs"], {
    env,
    stdio: "inherit",
  });
  assert.equal((await once(job, "exit"))[0], 0);
  await start();
  const rows = await Promise.all(Array.from({ length: 20 }, (_, i) => send(i)));
  assert.equal(rows.filter((r) => r.code === 201).length, 20);
  assert.equal(rows.filter((r) => r.status === "pending").length, 10);
  assert.equal(rows.filter((r) => r.assignments === 3).length, 10);
  console.log("20 stored, 10 assigned, 10 pending");
  const duplicates = await Promise.all(
    Array.from({ length: 20 }, () => send(21, 2)),
  );
  assert.equal(duplicates.filter((r) => r.code === 409).length, 19);
  assert.equal(duplicates.filter((r) => r.code === 201).length, 1);
  await stop();
  await start();
  const next = await send(22, 2);
  const ids = await c.query(
    "select provider from assignments where lead=$1 order by id",
    [next.id],
  );
  assert.deepEqual(
    ids.rows.map((r) => r.provider),
    [5, 8, 6],
  );
  assert.equal((await c.query("select * from assignments")).rowCount, 36);
  assert.equal((await c.query("select * from leads")).rowCount, 22);
  console.log("19 duplicates rejected, counts and rotation survived restart");
} finally {
  await stop();
  await c.query("drop schema " + schema + " cascade");
  await c.end();
}
