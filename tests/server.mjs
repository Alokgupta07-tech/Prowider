import pg from "pg";
import { randomUUID } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
const url = new URL(process.env.DATABASE_URL);
if (!url.pathname.endsWith("_test"))
  throw Error("Dedicated test database required");
const schema = "browser_" + randomUUID().replaceAll("-", "");
const c = new pg.Client({ connectionString: url.href });
await c.connect();
await c.query("create schema " + schema);
url.searchParams.set("options", "-c search_path=" + schema);
process.env.DATABASE_URL = process.env.DATABASE_DIRECT_URL = url.href;
try {
  for (const flags of [[], ["--seed"]])
    execFileSync(process.execPath, ["database/run.mjs", ...flags], {
      stdio: "inherit",
    });
  const server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3210",
    ],
    { stdio: "inherit" },
  );
  process.on("SIGTERM", () => server.kill());
  await new Promise((resolve) => server.once("exit", resolve));
} finally {
  await c.query("drop schema " + schema + " cascade");
  await c.end();
}
