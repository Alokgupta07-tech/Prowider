import { Pool, type PoolClient } from "pg";
const cache = globalThis as typeof globalThis & { db?: Pool };
export function db() {
  if (!process.env.DATABASE_URL) throw Error("Missing DATABASE_URL");
  return (cache.db ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 5000,
  }));
}
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function write<T>(
  work: (c: PoolClient) => Promise<T>,
): Promise<T> {
  for (let n = 0; ; n++) {
    const c = await db().connect();
    try {
      await c.query("begin");
      await c.query("set local statement_timeout='8s'");
      // All capacity changes share a transaction lock across server instances.
      await c.query("select pg_advisory_xact_lock(712304)");
      const result = await work(c);
      await c.query("commit");
      return result;
    } catch (err) {
      await c.query("rollback");
      if (
        n >= 2 ||
        !["40001", "40P01"].includes((err as { code: string }).code ?? "")
      )
        throw err;
    } finally {
      c.release();
    }
    await new Promise((resolve) => setTimeout(resolve, 25 * (n + 1)));
  }
}
export async function record(c: PoolClient, detail: string) {
  await c.query("insert into activity(detail) values($1)", [detail]);
}
