# Kanban Board

A class final project built with Vite, React, Supabase (Postgres, Auth, and Row Level Security), and dnd-kit. Netlify deployment is planned.

## Local setup

1. Run `npm install`.
2. Copy `.env.example` to `.env.local` and enter the Supabase project URL and publishable anon key. Never use a service key in the browser.
3. In the Supabase SQL editor, run `supabase/migrations/001_init.sql` once, then `supabase/migrations/002_reorder_cards.sql` once. These are manual steps; the app does not apply migrations.
4. Run `npm run dev`.

The first task establishes the project and database schema. Product features will be added one task at a time.

## What Codex wrote and what I changed

_Fill in this section for the final project submission._
