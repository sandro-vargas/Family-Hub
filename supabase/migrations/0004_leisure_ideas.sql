-- Multi-device sync for Leisure Bucket-List ideas (Couple & Family)
create table if not exists public.leisure_ideas (
  id text primary key,
  household_id uuid not null,
  title text not null,
  audience text not null default 'family',
  tags text[] not null default '{}',
  url text,
  notes text,
  created_by_member_id uuid,
  created_at timestamptz not null default now()
);
