# Project instructions

- Work only inside `~/kanban`. Run `pwd` at the start of each task and stop if the result is not `/Users/ayotomiwa.pereao/kanban`.
- Build this class project with Vite, React, Supabase Postgres/Auth/RLS, `@dnd-kit` for drag and drop, and Netlify for deployment.
- Complete one feature per task. Stop after each task, state exactly what to check by hand, and commit every working step with a clear message.
- Never print, read back, or echo `.env.local`. It holds `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Keep `.env.example` as placeholders. Never put a Supabase `service_role` key in this repository or frontend.
- Be precise about verification: only claim checks actually run. Explicitly state if real login, two-device behavior, or the deployed site were not tested.
- Keep a README section titled “What Codex wrote and what I changed” for the student to fill in.
- Write the initial schema in `supabase/migrations/001_init.sql`; the student will run it in the Supabase SQL editor. Do not run migrations against their database.

## Required product behavior

- Sign up and log in. Users see only their own boards and boards to which they are invited.
- Create boards with To Do, In Progress, and Done columns; add and rename columns.
- Cards have title, description, assignee, and due date.
- Drag cards between columns and reorder them, saving order to the database.
- Invite a teammate to a board.
- Deploy at a public URL.

## Database and access requirements

- `profiles`: `id` (UUID referencing `auth.users`), `email`, `name`; automatically created on signup by trigger.
- `boards`: `id`, `name`, `owner_id`.
- `board_members`: `board_id`, `user_id`, `role` (`owner` or `member`).
- `columns`: `id`, `board_id`, `title`, `position`.
- `cards`: `id`, `column_id`, `title`, `description`, `assignee_id`, `due_date`, `position`.
- Enable RLS on every table. Board members can read and write their boards, columns, and cards. Use a `SECURITY DEFINER` `is_board_member(board_id)` helper to avoid recursive policies.
- Only a board owner may call a `SECURITY DEFINER` `invite_to_board(board_id, email)` function. Profiles stay private; the function must clearly reject an email that has not signed up.
- Inserting a board must add its owner to `board_members`.
