import { db } from "../lib/db";
export async function integrity() {
  return (
    await db().query(`select
 (select count(*)-count(distinct(mobile,service)) from leads)::int "Duplicate enquiries",
 (select count(*)-count(distinct(lead,provider)) from assignments)::int "Duplicate assignments",
 (select count(*) from leads l where allocated is not null and (select count(*) from assignments where lead=l.id)<>3)::int "Partial allocations",
 (select count(*) from assignments a join leads l on l.id=a.lead where l.allocated is null)::int "Assigned while pending",
 (select count(*) from allowances q where used not between 0 and 10 or used<>(select count(*) from assignments where allowance=q.id))::int "Quota mismatches",
 (select count(*) from leads l join rules r using(service) where allocated is not null and mandatory and not exists(select from assignments where lead=l.id and provider=r.provider))::int "Missing required providers",
 (select count(*) from assignments a join leads l on l.id=a.lead left join rules r on r.service=l.service and r.provider=a.provider where r.provider is null)::int "Service mismatches",
 (select count(*) from assignments a left join notifications n using(id) where n.id is null)::int "Missing notifications",
 (select count(*) from payments p where (select count(*) from allowances where payment=p.id)<>case when status='success' then 1 else 0 end)::int "Renewal errors"`)
  ).rows[0];
}
export async function overview(q: URLSearchParams) {
  const num = (k: string, max: number) =>
    Math.max(0, Math.min(max, Number.parseInt(q.get(k) || "0") || 0));
  const page = Math.max(1, num("page", 100000));
  const args = [
    num("provider", 8),
    num("service", 3),
    q.get("search")?.trim().slice(0, 100) || "",
    (page - 1) * 8,
  ];
  return (
    await db().query(
      `with filtered as (
 select l.*, a.provider,a.id as sequence from assignments a join leads l on l.id=a.lead
 where ($1::int=0 or a.provider=$1) and ($2::int=0 or service=$2)
 and (strpos(lower(name),lower($3))>0 or strpos(mobile,$3)>0))
 select (select json_agg(r order by id) from roster r) providers,
 (select count(*)::int from leads) enquiries,
 (select count(*)::int from leads where allocated is null) pending,
 (select count(*)::int from filtered) matches,
 coalesce((select json_agg(f) from (select * from filtered order by sequence desc limit 8 offset $4) f),'[]') leads`,
      args,
    )
  ).rows[0];
}
export async function operations() {
  const keys = [
    "providers",
    "pending",
    "notifications",
    "payments",
    "events",
    "activity",
  ];
  const queries = [
    "select * from roster order by id",
    "select id,service,reason,trace from leads where allocated is null order by created",
    "select * from notifications where state<>'sent' order by id",
    "select * from payments order by created desc",
    "select * from events order by created desc limit 100",
    "select * from activity order by id desc limit 40",
  ];
  return Object.fromEntries(
    await Promise.all(
      queries.map(async (sql, i) => [keys[i], (await db().query(sql)).rows]),
    ),
  );
}
