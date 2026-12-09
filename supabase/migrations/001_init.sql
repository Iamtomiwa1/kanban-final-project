-- Run once in the Supabase SQL editor. Browser clients use only the anon key.
-- All SECURITY DEFINER functions use an empty search path and qualified names.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  name text not null default ''
);

create table public.boards (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) > 0),
  owner_id uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.board_members (
  board_id uuid not null references public.boards (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  primary key (board_id, user_id)
);

create table public.columns (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  title text not null check (length(btrim(title)) > 0),
  position integer not null check (position >= 0)
);

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  column_id uuid not null references public.columns (id) on delete cascade,
  title text not null check (length(btrim(title)) > 0),
  description text not null default '',
  assignee_id uuid references public.profiles (id) on delete set null,
  due_date date,
  position integer not null check (position >= 0)
);

create index board_members_user_id_idx on public.board_members (user_id);
create index columns_board_position_idx on public.columns (board_id, position);
create index cards_column_position_idx on public.cards (column_id, position);

-- A new Auth user receives a profile without client access to auth.users.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'name', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- The owner joins a board atomically with board creation. The insert policy
-- below first ensures the caller is creating a board in their own name.
create function public.add_board_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.board_members (board_id, user_id, role)
  values (new.id, new.owner_id, 'owner');
  return new;
end;
$$;

create trigger on_board_created
after insert on public.boards
for each row execute function public.add_board_owner();

-- This helper bypasses board_members RLS, so policies on that table do not
-- recursively query themselves. It only reports membership for auth.uid().
create function public.is_board_member(p_board_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.board_members
    where board_id = p_board_id and user_id = (select auth.uid())
  );
$$;

-- Private profile lookup for invitations. The function reveals no profile
-- details, and only a board owner can invoke it successfully.
create function public.invite_to_board(p_board_id uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  invited_user_id uuid;
begin
  if (select auth.uid()) is null or not exists (
    select 1 from public.boards
    where id = p_board_id and owner_id = (select auth.uid())
  ) then
    raise exception 'Only the board owner can invite teammates';
  end if;

  select id into invited_user_id
  from public.profiles
  where lower(email) = lower(btrim(p_email));

  if invited_user_id is null then
    raise exception 'That email has not signed up yet';
  end if;

  insert into public.board_members (board_id, user_id, role)
  values (p_board_id, invited_user_id, 'member')
  on conflict (board_id, user_id) do nothing;
end;
$$;

revoke all on function public.handle_new_user() from public;
revoke all on function public.add_board_owner() from public;
revoke all on function public.is_board_member(uuid) from public;
revoke all on function public.invite_to_board(uuid, text) from public;
grant execute on function public.is_board_member(uuid) to authenticated;
grant execute on function public.invite_to_board(uuid, text) to authenticated;

alter table public.profiles enable row level security;
alter table public.boards enable row level security;
alter table public.board_members enable row level security;
alter table public.columns enable row level security;
alter table public.cards enable row level security;

-- Profiles SELECT: users can see their own profile and teammate profiles on
-- a shared board. This gives the UI assignee names without a global directory.
create policy "profiles_select_shared"
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or exists (
    select 1 from public.board_members as bm
    where bm.user_id = profiles.id and public.is_board_member(bm.board_id)
  )
);

-- Profiles UPDATE: users may change only their own profile. Column grants
-- below narrow this further to the name, keeping Auth email authoritative.
create policy "profiles_update_self"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

-- Boards SELECT: the owner can see their own board so INSERT ... RETURNING
-- works before the trigger adds them to board_members; members can also see it.
create policy "boards_select_member"
on public.boards for select to authenticated
using (owner_id = (select auth.uid()) or public.is_board_member(id));

-- Boards INSERT: a signed-in user may create only a board they own. The
-- trigger then adds the owner to board_members in the same transaction.
create policy "boards_insert_owner"
on public.boards for insert to authenticated
with check (owner_id = (select auth.uid()));

-- Boards UPDATE: members may rename a board; the owner_id is not updatable
-- through the client because the grant below permits only name updates.
create policy "boards_update_member"
on public.boards for update to authenticated
using (public.is_board_member(id))
with check (public.is_board_member(id));

-- Boards DELETE: only the owner can remove a board and its dependent rows.
create policy "boards_delete_owner"
on public.boards for delete to authenticated
using (owner_id = (select auth.uid()) and public.is_board_member(id));

-- Board members SELECT: members may list teammates of their own boards.
-- Membership changes have no client DML policies; only trusted functions and
-- triggers above can add rows.
create policy "board_members_select_member"
on public.board_members for select to authenticated
using (public.is_board_member(board_id));

-- Columns SELECT: members may read columns on their boards.
create policy "columns_select_member"
on public.columns for select to authenticated
using (public.is_board_member(board_id));

-- Columns INSERT: a new column must belong to one of the caller's boards.
create policy "columns_insert_member"
on public.columns for insert to authenticated
with check (public.is_board_member(board_id));

-- Columns UPDATE: both the old and new board must include the caller, which
-- also guards any change to board_id.
create policy "columns_update_member"
on public.columns for update to authenticated
using (public.is_board_member(board_id))
with check (public.is_board_member(board_id));

-- Columns DELETE: members may delete columns on their boards.
create policy "columns_delete_member"
on public.columns for delete to authenticated
using (public.is_board_member(board_id));

-- Cards SELECT: reach the parent board through the card's column and allow
-- reading only when the caller belongs to that board.
create policy "cards_select_member"
on public.cards for select to authenticated
using (exists (
  select 1 from public.columns as c
  where c.id = cards.column_id and public.is_board_member(c.board_id)
));

-- Cards INSERT: the target column must be on a board the caller belongs to.
create policy "cards_insert_member"
on public.cards for insert to authenticated
with check (exists (
  select 1 from public.columns as c
  where c.id = cards.column_id and public.is_board_member(c.board_id)
));

-- Cards UPDATE: members must have access to both the original and target
-- columns, including when a drag moves a card between columns.
create policy "cards_update_member"
on public.cards for update to authenticated
using (exists (
  select 1 from public.columns as c
  where c.id = cards.column_id and public.is_board_member(c.board_id)
))
with check (exists (
  select 1 from public.columns as c
  where c.id = cards.column_id and public.is_board_member(c.board_id)
));

-- Cards DELETE: members may remove cards only from their boards.
create policy "cards_delete_member"
on public.cards for delete to authenticated
using (exists (
  select 1 from public.columns as c
  where c.id = cards.column_id and public.is_board_member(c.board_id)
));

-- RLS is paired with least-privilege table grants. No client can insert a
-- profile or alter board_members directly, and no client can change owner_id.
revoke all on public.profiles, public.boards, public.board_members,
  public.columns, public.cards from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (name) on public.profiles to authenticated;
grant select, insert, delete on public.boards to authenticated;
grant update (name) on public.boards to authenticated;
grant select on public.board_members to authenticated;
grant select, insert, update, delete on public.columns, public.cards to authenticated;
revoke execute on function public.is_board_member(uuid) from anon;
revoke execute on function public.invite_to_board(uuid, text) from anon;
