-- お問い合わせフォームの保存先
-- Supabase の SQL Editor で 1 回実行してください（何度実行しても安全です）。

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  email text not null check (
    char_length(email) between 3 and 254
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),
  message text not null check (char_length(btrim(message)) between 1 and 5000),
  -- ログイン中に送った場合だけ、送った人のユーザーIDが入ります
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  handled boolean not null default false
);

create index if not exists contact_messages_created_at_idx
  on public.contact_messages (created_at desc);

-- 行単位のセキュリティを有効にする
alter table public.contact_messages enable row level security;

-- 一般公開側は「書き込み」だけ。読み取り・更新・削除はできない
revoke all on public.contact_messages from anon, authenticated;
grant insert (name, email, message) on public.contact_messages to anon, authenticated;

drop policy if exists "contact_messages_insert" on public.contact_messages;
create policy "contact_messages_insert"
  on public.contact_messages
  for insert
  to anon, authenticated
  with check (user_id is not distinct from auth.uid() and handled = false);

-- 大量送信対策：サイト全体で 10 分間に 30 件を超えたら受け付けない
create or replace function public.contact_messages_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (
    select count(*) from public.contact_messages
    where created_at > now() - interval '10 minutes'
  ) >= 30 then
    raise exception 'too many contact messages, try again later'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.contact_messages_rate_limit() from public, anon, authenticated;

drop trigger if exists contact_messages_rate_limit on public.contact_messages;
create trigger contact_messages_rate_limit
  before insert on public.contact_messages
  for each row execute function public.contact_messages_rate_limit();
