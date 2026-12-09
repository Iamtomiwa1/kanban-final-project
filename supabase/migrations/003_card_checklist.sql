-- Run after 001_init.sql in the Supabase SQL editor. Do not run from the app.

create table public.card_checklist_items (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards (id) on delete cascade,
  text text not null check (length(btrim(text)) > 0),
  done boolean not null default false,
  position integer not null check (position >= 0)
);

create index card_checklist_items_card_position_idx
  on public.card_checklist_items (card_id, position);

alter table public.card_checklist_items enable row level security;

-- SELECT: a user can read checklist items only when they belong to the card's
-- board. The card's column identifies the board; is_board_member avoids
-- recursive board_members policies.
create policy "checklist_select_member"
on public.card_checklist_items for select to authenticated
using (exists (
  select 1 from public.cards as card
  join public.columns as col on col.id = card.column_id
  where card.id = card_checklist_items.card_id
    and public.is_board_member(col.board_id)
));

-- INSERT: the new item's card must be on a board the caller belongs to.
create policy "checklist_insert_member"
on public.card_checklist_items for insert to authenticated
with check (exists (
  select 1 from public.cards as card
  join public.columns as col on col.id = card.column_id
  where card.id = card_checklist_items.card_id
    and public.is_board_member(col.board_id)
));

-- UPDATE: the caller needs access to both the old card and the new card, so
-- changing card_id cannot move an item onto a board they cannot access.
create policy "checklist_update_member"
on public.card_checklist_items for update to authenticated
using (exists (
  select 1 from public.cards as card
  join public.columns as col on col.id = card.column_id
  where card.id = card_checklist_items.card_id
    and public.is_board_member(col.board_id)
))
with check (exists (
  select 1 from public.cards as card
  join public.columns as col on col.id = card.column_id
  where card.id = card_checklist_items.card_id
    and public.is_board_member(col.board_id)
));

-- DELETE: an item can be removed only from a card on the caller's board.
create policy "checklist_delete_member"
on public.card_checklist_items for delete to authenticated
using (exists (
  select 1 from public.cards as card
  join public.columns as col on col.id = card.column_id
  where card.id = card_checklist_items.card_id
    and public.is_board_member(col.board_id)
));

revoke all on public.card_checklist_items from anon, authenticated;
grant select, insert, update, delete on public.card_checklist_items to authenticated;
