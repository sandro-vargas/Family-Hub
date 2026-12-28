-- Allow ToDos without category, add recurrence interval and manual sort order within priority
alter table public.todos
  alter column category_slug drop not null;

alter table public.todos
  add column if not exists recurrence_interval text,
  add column if not exists sort_order integer default 0;
