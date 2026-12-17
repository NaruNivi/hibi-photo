-- お問い合わせ：ログイン中に送られたものは、アカウントのメールアドレスを自動で入れる
-- （画面から送られたメールアドレスは使わないので、なりすましができません）
-- supabase/contact_messages.sql を実行したあとに、Supabase の SQL Editor で 1 回実行してください。
-- 何度実行しても安全です。

create or replace function public.contact_messages_set_account_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  account_email text;
begin
  if auth.uid() is not null then
    select u.email into account_email from auth.users u where u.id = auth.uid();
    if account_email is null or account_email = '' then
      raise exception 'account has no email address'
        using errcode = 'P0001';
    end if;
    new.user_id := auth.uid();
    new.email := account_email;
  end if;
  return new;
end;
$$;

revoke all on function public.contact_messages_set_account_email() from public, anon, authenticated;

drop trigger if exists contact_messages_set_account_email on public.contact_messages;
create trigger contact_messages_set_account_email
  before insert on public.contact_messages
  for each row execute function public.contact_messages_set_account_email();
