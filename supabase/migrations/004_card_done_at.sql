-- Run after 003_card_checklist.sql in the Supabase SQL editor.
-- done_at records when a card most recently became finished. A null value
-- means it is not finished. Existing cards RLS policies already cover updates
-- to this new column, so this migration needs no new policies.
alter table public.cards add column done_at timestamptz;

-- Existing fully checked cards in the last column start their seven-day window
-- when this migration is applied. Other cards keep null.
update public.cards as card
set done_at = now()
from public.columns as board_column
where card.column_id = board_column.id
  and board_column.position = (
    select max(last_column.position)
    from public.columns as last_column
    where last_column.board_id = board_column.board_id
  )
  and exists (
    select 1 from public.card_checklist_items as item
    where item.card_id = card.id
  )
  and not exists (
    select 1 from public.card_checklist_items as item
    where item.card_id = card.id and not item.done
  );

comment on column public.cards.done_at is
  'Time the card most recently became finished; null while unfinished. Finished cards are hidden from the board after seven days, not deleted.';
