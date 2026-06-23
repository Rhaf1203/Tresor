-- Run this in Supabase SQL Editor → New query → Run
-- Allows users to delete their own account (auth user + all data)

create or replace function delete_own_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from auth.users where id = auth.uid();
end;
$$;

grant execute on function delete_own_account() to authenticated;
