import type { PoolClient } from "pg";
import { db, Problem, record, write } from "../lib/db";
import { enquiry, type Input } from "../lib/validation";
type Candidate = {
  id: number;
  mandatory: boolean;
  active: boolean;
  remaining: number;
  allowance: number;
};
export function choose(rows: Candidate[], cursor: number) {
  const selected: Candidate[] = [],
    trace: string[] = [];
  const result = (reason: string | null) => ({
    selected,
    trace,
    reason,
    cursor,
  });
  const unavailable = (p: Candidate) =>
    !p.active ? "inactive" : !p.remaining ? "quota exhausted" : "";
  for (const p of rows.filter((p) => p.mandatory)) {
    const why = unavailable(p);
    trace.push("Provider " + p.id + " · mandatory" + (why ? " · " + why : ""));
    if (why) return result("Required provider " + p.id + " · " + why);
    selected.push(p);
  }
  const pool = rows.filter((p) => !p.mandatory);
  for (let i = 0; i < pool.length && selected.length < 3; i++) {
    const p = pool[cursor % pool.length];
    cursor = (cursor + 1) % pool.length;
    const why = unavailable(p);
    trace.push(
      "Provider " + p.id + " · " + (why ? "skipped, " + why : "rotation"),
    );
    if (!why) selected.push(p);
  }
  return result(
    selected.length === 3 ? null : "Insufficient eligible providers",
  );
}
async function assign(c: PoolClient, id: string, service: number) {
  await c.query(
    "insert into allowances(provider) select id from providers on conflict do nothing",
  );
  const {
    rows: [{ cursor_pos }],
  } = await c.query("select cursor_pos from services where id=$1 for update", [
    service,
  ]);
  const { rows } = await c.query<Candidate>(
    "select id,mandatory,active,remaining,allowance from roster join rules on provider=id where service=$1 order by id",
    [service],
  );
  const { selected, trace, reason, cursor } = choose(rows, cursor_pos);
  await c.query(
    "update leads set trace=$2,reason=$3,allocated=case when $3::text is null then clock_timestamp() end where id=$1",
    [id, trace, reason],
  );
  const ids: number[] = [];
  if (!reason) {
    for (const p of selected) {
      if (
        !(
          await c.query(
            "update allowances set used=used+1 where id=$1 and used<10",
            [p.allowance],
          )
        ).rowCount
      )
        throw Error("Capacity changed");
      const {
        rows: [a],
      } = await c.query(
        "insert into assignments(lead,provider,allowance) values($1,$2,$3) returning id",
        [id, p.id, p.allowance],
      );
      ids.push(a.id);
    }
    await c.query("insert into notifications(id) select unnest($1::int[])", [
      ids,
    ]);
    await c.query("update services set cursor_pos=$2 where id=$1", [
      service,
      cursor,
    ]);
  }
  await record(
    c,
    "Service " +
      service +
      " · " +
      id.slice(0, 8) +
      (reason
        ? " pending · " + reason
        : " assigned to " + selected.map((p) => "P" + p.id).join(", ")),
  );
  return { id, reason, ids };
}
export async function notify(id: number, fail = false) {
  return write(async (c) => {
    const state = fail ? "failed" : "sent";
    const r = await c.query(
      "update notifications set state=$2,attempts=attempts+1,error=$3,updated=clock_timestamp() where id=$1 and state<>'sent' returning attempts",
      [id, state, fail ? "Simulated email failure" : null],
    );
    if (r.rowCount)
      await record(
        c,
        "Notification #" +
          id +
          " · " +
          state +
          " · attempt " +
          r.rows[0].attempts,
      );
    return { changed: !!r.rowCount };
  });
}
async function deliver(
  { id, reason, ids }: { id: string; reason: string | null; ids: number[] },
  fail: boolean,
) {
  const results = await Promise.allSettled(ids.map((n) => notify(n, fail)));
  return {
    id,
    status: reason ? "pending" : "allocated",
    assignments: ids.length,
    unsent: results.filter((r) => fail || r.status === "rejected").length,
  };
}
export async function submit(raw: Input, fail = false) {
  const v = enquiry.parse(raw);
  const result = await write(async (c) => {
    const {
      rows: [lead],
    } = await c.query(
      "insert into leads(name,mobile,city,service,description,reason) values($1,$2,$3,$4,$5,'Waiting') on conflict(mobile,service) do nothing returning id",
      [v.name, v.mobile, v.city, v.service, v.description],
    );
    if (!lead)
      throw new Problem(
        409,
        "This number already has an enquiry for that service.",
      );
    return assign(c, lead.id, v.service);
  });
  return deliver(result, fail);
}
export async function retry(id: string) {
  const result = await write(async (c) => {
    const {
      rows: [lead],
    } = await c.query(
      "select service,allocated from leads where id=$1 for update",
      [id],
    );
    if (!lead) throw new Problem(404, "Unknown lead");
    if (lead.allocated) throw new Problem(409, "Already allocated");
    return assign(c, id, lead.service);
  });
  return deliver(result, false);
}
export async function retryAll() {
  const queue = await db().query(
    "select id from leads where allocated is null order by created limit 50",
  );
  let allocated = 0;
  for (const row of queue.rows) {
    try {
      if ((await retry(row.id)).assignments) allocated++;
    } catch (e) {
      if (!(e instanceof Problem && e.status === 409)) throw e;
    }
  }
  return { allocated, checked: queue.rowCount };
}
