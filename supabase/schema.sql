-- 个人待办工作台 · Supabase 建表脚本（单账号自用）
-- 在 Supabase 控制台 → SQL Editor 中执行一次即可。

create table if not exists todos (
  id          text primary key,
  title       text not null,
  level1      text,
  level2      text,
  created     text,
  due         text,
  plan        text,
  importance  text,
  urgency     text,
  lead        integer default 1,
  progress    integer default 0,
  status      text default '未完成',
  note        text,
  notified    text default '',
  subs        jsonb default '[]'::jsonb
);

-- 常用过滤字段索引
create index if not exists todos_status_idx on todos (status);

-- 启用行级安全（自用场景：anon 角色拥有全表读写权限，不做账号区分）
alter table todos enable row level security;

drop policy if exists "anon_all" on todos;
create policy "anon_all" on todos
  for all
  to anon
  using (true)
  with check (true);
