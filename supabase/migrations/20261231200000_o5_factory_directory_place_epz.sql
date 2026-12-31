alter table public.o5_factory_directory
  add column if not exists division text,
  add column if not exists district text,
  add column if not exists upazila text,
  add column if not exists industrial_area text,
  add column if not exists zone_type text not null default 'non_epz',
  add column if not exists epz_name text;
alter table public.o5_factory_directory
  drop constraint if exists o5_factory_directory_zone_type_check;
alter table public.o5_factory_directory
  add constraint o5_factory_directory_zone_type_check
  check (zone_type in ('epz','non_epz','economic_zone','unknown'));
create index if not exists o5_factory_directory_place_idx
  on public.o5_factory_directory (division, district, upazila, industrial_area);
create index if not exists o5_factory_directory_epz_idx
  on public.o5_factory_directory (zone_type, epz_name);
