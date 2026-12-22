-- Saved rooms: a room keeps its latest walls after everyone leaves. Closed table, reachable only through two functions by room id.
create table public.led_rooms (
  id text primary key check (id ~ '^[a-z0-9]{6,32}$'),
  walls jsonb not null check (jsonb_typeof(walls) = 'array' and jsonb_array_length(walls) between 1 and 20 and pg_column_size(walls) < 200000),
  updated_at timestamptz not null default now()
);
alter table public.led_rooms enable row level security;

create or replace function public.get_led_room(p_id text) returns jsonb
language sql security definer set search_path = '' stable as $$
  select walls from public.led_rooms where id = lower(p_id)
$$;

create or replace function public.save_led_room(p_id text, p_walls jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.led_rooms (id, walls) values (lower(p_id), p_walls)
  on conflict (id) do update set walls = excluded.walls, updated_at = now()
$$;

revoke all on function public.get_led_room(text), public.save_led_room(text, jsonb) from public;
grant execute on function public.get_led_room(text), public.save_led_room(text, jsonb) to anon, authenticated;
