# Kanban Board

A class project built with Vite + React, Supabase Auth/Postgres/Row Level Security, and dnd-kit. Netlify is configured for deployment.

## Local setup

1. Install Node.js 20.x or 22+ and npm. The production build was checked locally with Node.js 26.8.1.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local`. Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from your Supabase project settings. These Vite values are bundled into browser code; use only the public anon key. `.env.local` is ignored by Git.
4. Apply the migrations below in Supabase.
5. Run `npm run dev` and open the URL Vite prints.

## Supabase migrations

Run these files **once each, in order**, in the Supabase SQL Editor. If a migration has already been applied, continue with the next one. The app does not run migrations for you.

1. `supabase/migrations/001_init.sql` creates the tables, signup profile trigger, membership helper, invite function, grants, and initial RLS policies.
2. `supabase/migrations/002_reorder_cards.sql` adds the atomic card reorder function used by drag and drop.
3. `supabase/migrations/003_card_checklist.sql` adds checklist items and their RLS policies.
4. `supabase/migrations/004_card_done_at.sql` adds the nullable card completion timestamp and starts the seven-day window for existing finished cards. It uses the existing cards RLS policies.

## Database schema

| Table | Purpose |
| --- | --- |
| `profiles` | One profile per Auth user, with email and name. |
| `boards` | Board name and owner. |
| `board_members` | Users allowed on a board, with owner or member role. |
| `columns` | Board columns and their positions. |
| `cards` | Column cards with title, description, assignee, due date, position, and nullable `done_at` completion time. |
| `card_checklist_items` | Card checklist text, done state, and position; removed automatically with its card. |

A card is finished when it is in the last column and every item in a nonempty checklist is done. Its `done_at` value starts a seven-day window. After that, the board hides the card in its archived list without deleting it. Unarchive starts another seven-day window.

## Access rules

- Every table has Row Level Security enabled. Signed-out visitors cannot read or change board data.
- A signed-in user sees a board, its columns, cards, and checklists only when they belong to that board. The `is_board_member` helper checks membership without a recursive policy.
- Users see their own profile and profiles of teammates on shared boards. There is no global profile directory.
- A signed-in user can create a board only with themselves as owner; a trigger adds their owner membership. Only the owner can delete a board.
- Members can work on their shared board's columns and cards. Only the owner can invite a signed-up email address, through `invite_to_board`.
- `reorder_board_cards` checks membership and saves a complete card order in one database transaction.

## Deploy to Netlify

1. Push this repository to your own Git host when ready, then import it into Netlify. This repository has **not** been pushed or deployed by Codex.
2. Netlify reads `netlify.toml`: build command `npm run build`, publish directory `dist`, and a rewrite to `index.html` for paths such as `/boards/:id`.
3. In Netlify site settings, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the same public project values used locally. Do not add a privileged key.
4. In Supabase Auth URL settings, set the Site URL to the Netlify URL and allow its redirect URL. Then deploy from Netlify.
5. At the public URL, check signup/login, board access, invitations, card saves, and a direct refresh of `/boards/:id`.

**Live URL:** _Add the public Netlify URL here after deployment._

## What Codex wrote and what I changed

_Fill in this section for the final project submission._
