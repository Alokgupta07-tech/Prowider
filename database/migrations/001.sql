create table services(id int primary key, name text unique not null, cursor_pos int not null default 0);
create table providers(id int primary key,name text unique not null,active boolean not null default true,subscribed_at timestamptz default now());
create table rules(
  service int references services, provider int references providers, mandatory boolean not null,
  primary key(service,provider)
);
create table payments(
  id uuid primary key default gen_random_uuid(), provider int not null references providers,
  status text not null default 'pending' check(status in ('pending','success','failed')),
  created timestamptz not null default now(), processed timestamptz
);
create table events(
  id uuid primary key, payment uuid not null references payments,
  outcome text not null check(outcome in ('success','failed')), applied boolean not null,
  created timestamptz not null default now()
);
create unique index one_transition on events(payment) where applied;
create function current_period() returns date language sql stable as $$
 select date_trunc('month',statement_timestamp() at time zone 'Asia/Kolkata')::date
$$;
create table allowances(
  id serial primary key,provider int not null references providers,
  period date not null default current_period(), payment uuid unique references payments,
  used int not null default 0 check(used between 0 and 10),
  unique(id,provider)
);
create unique index monthly_base on allowances(provider,period) where payment is null;
create index allowance_lookup on allowances(provider,period,id desc);
create table leads(
  id uuid primary key default gen_random_uuid(), name text not null,mobile text not null,city text not null,
  service int not null references services,description text not null,
  reason text, trace text[] not null default '{}', created timestamptz not null default now(),allocated timestamptz,
  unique(mobile,service),check((reason is null)=(allocated is not null))
);
create table assignments(
  id serial primary key, lead uuid not null references leads, provider int not null references providers,
  allowance int not null, foreign key(allowance,provider) references allowances(id,provider),
  unique(lead,provider)
);
create index assignment_feed on assignments(provider,id desc);
create index pending_queue on leads(created) where allocated is null;
create table notifications(
  id int primary key references assignments, state text not null default 'pending' check(state in ('pending','failed','sent')),
  attempts int not null default 0,error text,updated timestamptz not null default now()
);
create table activity(id serial primary key,detail text not null, created timestamptz not null default clock_timestamp());
create table limits(key text primary key, hits int not null, expires timestamptz not null);
create function check_count() returns trigger language plpgsql as $$
declare target uuid;
begin
 if tg_table_name='leads' then target:=new.id;
 elsif tg_op='DELETE' then target:=old.lead;
 else target:=new.lead;
 end if;
 if exists(select 1 from leads where id=target and
  (select count(*) from assignments where lead=target)<>case when allocated is null then 0 else 3 end)
 then raise exception 'Invalid allocation size'; end if;
 if tg_table_name='assignments' and tg_op='UPDATE' then
   if old.lead<>new.lead then raise exception 'Cannot move assignment'; end if;
 end if;
 return null;
end $$;
create constraint trigger enforce_size after insert or update on leads deferrable initially deferred for each row execute function check_count();
create constraint trigger enforce_links after insert or update or delete on assignments deferrable initially deferred for each row execute function check_count();
create view roster as
 select p.*,coalesce(a.used,0) used,a.id allowance,10-coalesce(a.used,0) remaining,
 array(select service from rules where provider=p.id order by service) services,
 (select count(*)::int from assignments where provider=p.id) total,
 (select coalesce(sum(used),0)::int from allowances where provider=p.id and period=current_period()) monthly
 from providers p left join lateral
 (select * from allowances where provider=p.id and period=current_period() order by id desc limit 1) a on true;
