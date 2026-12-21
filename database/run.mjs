import pg from "pg";
import { readFileSync, readdirSync } from "node:fs";
import env from "@next/env";
env.loadEnvConfig(process.cwd());
const connectionString =
  process.env.DATABASE_DIRECT_URL || process.env.DATABASE_URL;
if (!connectionString) throw Error("Set DATABASE_URL");
const client = new pg.Client({ connectionString });
await client.connect();
try {
  await client.query("begin");
  await client.query(
    "create table if not exists migrations(file text primary key)",
  );
  if (process.argv.includes("--seed"))
    await client.query(readFileSync("database/seed.sql", "utf8"));
  else
    for (const file of readdirSync("database/migrations").sort()) {
      if (
        (
          await client.query(
            "insert into migrations values($1) on conflict do nothing returning file",
            [file],
          )
        ).rowCount
      )
        await client.query(readFileSync("database/migrations/" + file, "utf8"));
    }
  await client.query("commit");
} finally {
  await client.end();
}
