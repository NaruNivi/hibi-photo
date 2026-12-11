-- 拡張機能
create extension if not exists "pgcrypto";

-- ===== 1. プロフィール・設定テーブル =====
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null unique,
  username text not null unique,
  bio text default '',
  area text default '',
  avatar_url text default '',
  language text not null default 'ja' check (language in ('ja', 'en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles add column if not exists updated_at timestamptz not null default now();

-- ===== 2. 投稿テーブル（現像済み写真・動画＆EXIF撮影データ） =====
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  media_type text not null default 'image' check (media_type in ('image', 'video')),
  media_url text not null,
  caption text not null,
  location text default '',
  camera text default '',
  focal_length text default '',
  aperture text default '',
  iso text default '',
  situation text default '',
  shares_count integer not null default 0 check (shares_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.posts add column if not exists updated_at timestamptz not null default now();

-- ===== 3. いいねテーブル（1人1投稿につき1回まで・行削除で解除） =====
create table if not exists public.post_likes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

-- ===== 4. コメントテーブル（無制限投稿） =====
create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

-- ===== 5. フォローテーブル（フォロー／解除） =====
create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

-- ===== 6. 通知テーブル（フォロー＆投稿へのいいね通知） =====
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('follow', 'like')),
  post_id uuid references public.posts(id) on delete cascade,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- ===== 7. DMスレッド＆メッセージ =====
create table if not exists public.dm_threads (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (user_a <> user_b)
);

alter table public.dm_threads add column if not exists updated_at timestamptz not null default now();

create table if not exists public.dm_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.dm_threads(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

-- ===== 8. お問い合わせテーブル =====
create table if not exists public.inquiries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  name text not null,
  email text not null,
  message text not null,
  created_at timestamptz not null default now()
);

-- ===== インデックス（検索・並び替え・通知・DM高速化） =====
create index if not exists idx_profiles_area on public.profiles(area);
create index if not exists idx_posts_user_created on public.posts(user_id, created_at desc);
create index if not exists idx_posts_created on public.posts(created_at desc);
create index if not exists idx_post_likes_post on public.post_likes(post_id);
create index if not exists idx_post_likes_user on public.post_likes(user_id);
create index if not exists idx_post_comments_post_created on public.post_comments(post_id, created_at asc);
create index if not exists idx_follows_following on public.follows(following_id);
create index if not exists idx_notifications_recipient_read_created on public.notifications(recipient_id, is_read, created_at desc);
create index if not exists idx_dm_threads_users_updated on public.dm_threads(user_a, user_b, updated_at desc);
create index if not exists idx_dm_messages_thread_created on public.dm_messages(thread_id, created_at asc);

-- ===== updated_at 自動更新関数＆トリガー =====
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

drop trigger if exists set_posts_updated_at on public.posts;
create trigger set_posts_updated_at
before update on public.posts
for each row
execute function public.set_updated_at();

drop trigger if exists set_dm_threads_updated_at on public.dm_threads;
create trigger set_dm_threads_updated_at
before update on public.dm_threads
for each row
execute function public.set_updated_at();

-- DMメッセージ追加時に親スレッドの updated_at を更新
create or replace function public.touch_dm_thread_on_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.dm_threads
  set updated_at = now()
  where id = new.thread_id;
  return new;
end;
$$;

drop trigger if exists on_dm_message_created on public.dm_messages;
create trigger on_dm_message_created
after insert on public.dm_messages
for each row
execute function public.touch_dm_thread_on_message();

-- ===== サインアップ時の profiles 自動作成トリガー =====
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  short_id text := left(replace(new.id::text, '-', ''), 8);
  raw_display_name text := nullif(trim(coalesce(new.raw_user_meta_data->>'display_name', '')), '');
  raw_username text := nullif(trim(coalesce(new.raw_user_meta_data->>'username', '')), '');
  raw_lang text := coalesce(new.raw_user_meta_data->>'language', 'ja');
  final_display_name text;
  final_username text;
begin
  final_display_name := coalesce(raw_display_name, 'user_' || short_id);

  if raw_username is not null then
    if left(raw_username, 1) = '@' then
      final_username := raw_username;
    else
      final_username := '@' || raw_username;
    end if;
  else
    final_username := '@hibi_' || short_id;
  end if;

  if raw_lang not in ('ja', 'en') then
    raw_lang := 'ja';
  end if;

  insert into public.profiles (id, display_name, username, language)
  values (new.id, final_display_name, final_username, raw_lang)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_auth_user();

-- ===== フォロー＆いいね時の通知自動生成トリガー =====
create or replace function public.handle_new_follow_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications (recipient_id, actor_id, type)
  values (new.following_id, new.follower_id, 'follow');
  return new;
end;
$$;

drop trigger if exists on_follow_created on public.follows;
create trigger on_follow_created
after insert on public.follows
for each row
execute function public.handle_new_follow_notification();

create or replace function public.handle_new_like_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  post_owner_id uuid;
begin
  select user_id into post_owner_id from public.posts where id = new.post_id;
  if post_owner_id is not null and post_owner_id <> new.user_id then
    insert into public.notifications (recipient_id, actor_id, type, post_id)
    values (post_owner_id, new.user_id, 'like', new.post_id);
  end if;
  return new;
end;
$$;

drop trigger if exists on_like_created on public.post_likes;
create trigger on_like_created
after insert on public.post_likes
for each row
execute function public.handle_new_like_notification();

-- ===== Row Level Security (RLS) 有効化 =====
alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
alter table public.follows enable row level security;
alter table public.notifications enable row level security;
alter table public.dm_threads enable row level security;
alter table public.dm_messages enable row level security;
alter table public.inquiries enable row level security;

-- profiles ポリシー
drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated" on public.profiles
  for select to authenticated using (true);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (auth.uid() = id);

-- posts ポリシー
drop policy if exists "posts_select_authenticated" on public.posts;
create policy "posts_select_authenticated" on public.posts
  for select to authenticated using (true);

drop policy if exists "posts_insert_own" on public.posts;
create policy "posts_insert_own" on public.posts
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "posts_update_own" on public.posts;
create policy "posts_update_own" on public.posts
  for update to authenticated using (auth.uid() = user_id);

drop policy if exists "posts_delete_own" on public.posts;
create policy "posts_delete_own" on public.posts
  for delete to authenticated using (auth.uid() = user_id);

-- post_likes ポリシー
drop policy if exists "likes_select_authenticated" on public.post_likes;
create policy "likes_select_authenticated" on public.post_likes
  for select to authenticated using (true);

drop policy if exists "likes_insert_own" on public.post_likes;
create policy "likes_insert_own" on public.post_likes
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "likes_delete_own" on public.post_likes;
create policy "likes_delete_own" on public.post_likes
  for delete to authenticated using (auth.uid() = user_id);

-- post_comments ポリシー
drop policy if exists "comments_select_authenticated" on public.post_comments;
create policy "comments_select_authenticated" on public.post_comments
  for select to authenticated using (true);

drop policy if exists "comments_insert_own" on public.post_comments;
create policy "comments_insert_own" on public.post_comments
  for insert to authenticated with check (auth.uid() = user_id);

-- follows ポリシー
drop policy if exists "follows_select_authenticated" on public.follows;
create policy "follows_select_authenticated" on public.follows
  for select to authenticated using (true);

drop policy if exists "follows_insert_own" on public.follows;
create policy "follows_insert_own" on public.follows
  for insert to authenticated with check (auth.uid() = follower_id);

drop policy if exists "follows_delete_own" on public.follows;
create policy "follows_delete_own" on public.follows
  for delete to authenticated using (auth.uid() = follower_id);

-- notifications ポリシー
drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own" on public.notifications
  for select to authenticated using (auth.uid() = recipient_id);

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own" on public.notifications
  for update to authenticated using (auth.uid() = recipient_id);

-- dm_threads / dm_messages ポリシー
drop policy if exists "dm_threads_select_participant" on public.dm_threads;
create policy "dm_threads_select_participant" on public.dm_threads
  for select to authenticated using (auth.uid() = user_a or auth.uid() = user_b);

drop policy if exists "dm_threads_insert_participant" on public.dm_threads;
create policy "dm_threads_insert_participant" on public.dm_threads
  for insert to authenticated with check (auth.uid() = user_a or auth.uid() = user_b);

drop policy if exists "dm_messages_select_participant" on public.dm_messages;
create policy "dm_messages_select_participant" on public.dm_messages
  for select to authenticated using (
    exists (
      select 1 from public.dm_threads t
      where t.id = thread_id and (auth.uid() = t.user_a or auth.uid() = t.user_b)
    )
  );

drop policy if exists "dm_messages_insert_sender" on public.dm_messages;
create policy "dm_messages_insert_sender" on public.dm_messages
  for insert to authenticated with check (
    auth.uid() = sender_id and exists (
      select 1 from public.dm_threads t
      where t.id = thread_id and (auth.uid() = t.user_a or auth.uid() = t.user_b)
    )
  );

-- inquiries ポリシー
drop policy if exists "inquiries_insert_any" on public.inquiries;
create policy "inquiries_insert_any" on public.inquiries
  for insert to anon, authenticated with check (true);