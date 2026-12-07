-- Upgrade 4: each client has a sector, so the HSE news strip shows stories relevant to their work.
alter table public.clients add column if not exists sector text not null default 'general'
  check (sector in ('motor','health','construction','hospitality','manufacturing','general'));

update public.clients set sector = 'motor'         where slug in ('1st-choice','garej-wyn','imperial-tyres');
update public.clients set sector = 'health'        where slug in ('hospice-of-the-valleys','elidyr');
update public.clients set sector = 'construction'  where slug in ('nero-midlands','nero-pipeline');
update public.clients set sector = 'manufacturing' where slug in ('national-weaving');
update public.clients set sector = 'hospitality'   where slug like 'the-plough%' or name ilike 'The Plough%';

select name, sector from public.clients order by name;
