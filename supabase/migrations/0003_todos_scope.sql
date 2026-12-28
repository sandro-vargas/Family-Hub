-- Separate shared family ToDos from personal daily/weekly ToDo lists
alter table public.todos
  add column if not exists scope text not null default 'family';
