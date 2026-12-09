-- Run after 001_init.sql in the Supabase SQL editor. One RPC call updates
-- both affected columns in one transaction, with gap-free card positions.

create function public.reorder_board_cards(
  p_board_id uuid,
  p_affected_column_ids uuid[],
  p_card_ids uuid[],
  p_target_column_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- SECURITY DEFINER bypasses table RLS, so verify the caller explicitly.
  if (select auth.uid()) is null or not public.is_board_member(p_board_id) then
    raise exception 'You are not a member of this board';
  end if;

  if cardinality(p_affected_column_ids) = 0
     or cardinality(p_card_ids) <> cardinality(p_target_column_ids)
     or exists (select 1 from unnest(p_affected_column_ids) as x(id) where id is null)
     or exists (select 1 from unnest(p_card_ids) as x(id) where id is null)
     or exists (select 1 from unnest(p_target_column_ids) as x(id) where id is null) then
    raise exception 'Invalid card order payload';
  end if;

  if exists (
    select 1 from unnest(p_affected_column_ids) as x(id)
    group by id having count(*) > 1
  ) or exists (
    select 1 from unnest(p_card_ids) as x(id)
    group by id having count(*) > 1
  ) then
    raise exception 'Duplicate IDs in card order payload';
  end if;

  -- Serialize reorder calls for this board. A stale payload with missing or
  -- extra cards is rejected below instead of silently leaving position gaps.
  perform 1 from public.boards where id = p_board_id for update;

  if exists (
    select 1 from unnest(p_affected_column_ids) as x(id)
    left join public.columns as c on c.id = x.id and c.board_id = p_board_id
    where c.id is null
  ) or exists (
    select 1 from unnest(p_target_column_ids) as x(id)
    where not (x.id = any(p_affected_column_ids))
  ) then
    raise exception 'A target column does not belong to this board';
  end if;

  if exists (
    select 1 from public.cards as c
    where c.column_id = any(p_affected_column_ids)
      and not (c.id = any(p_card_ids))
  ) or exists (
    select 1 from unnest(p_card_ids) as x(id)
    left join public.cards as c on c.id = x.id
    where c.id is null or not (c.column_id = any(p_affected_column_ids))
  ) then
    raise exception 'Card order changed; reload the board and try again';
  end if;

  -- Ordinality is the client-supplied card order. Number each destination
  -- column from zero and update all affected cards in one statement.
  with desired as (
    select x.card_id, x.column_id,
      (row_number() over (partition by x.column_id order by x.ordinality) - 1)::integer as position
    from unnest(p_card_ids, p_target_column_ids)
      with ordinality as x(card_id, column_id, ordinality)
  )
  update public.cards as c
  set column_id = d.column_id, position = d.position
  from desired as d
  where c.id = d.card_id;
end;
$$;

revoke all on function public.reorder_board_cards(uuid, uuid[], uuid[], uuid[]) from public;
revoke execute on function public.reorder_board_cards(uuid, uuid[], uuid[], uuid[]) from anon;
grant execute on function public.reorder_board_cards(uuid, uuid[], uuid[], uuid[]) to authenticated;
