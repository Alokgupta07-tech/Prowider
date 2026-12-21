insert into services select i,'Service '||i from generate_series(1,3)i on conflict do nothing;
insert into providers(id,name) select i,'Provider '||i from generate_series(1,8)i on conflict do nothing;
insert into rules select s.id,p.id,case s.id when 1 then p.id=1 when 2 then p.id=5 else p.id in(1,4) end
from services s cross join providers p where s.id=3 or s.id=case when p.id<5 then 1 else 2 end on conflict do nothing;
insert into allowances(provider) select id from providers on conflict do nothing;
