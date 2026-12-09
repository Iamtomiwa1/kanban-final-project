# Kanban Board

A class final project built with Vite, React, Supabase (Postgres, Auth, and Row Level Security), and dnd-kit. Netlify deployment is planned.

## Local setup

1. Run `npm install`.
2. Copy `.env.example` to `.env.local` and enter the Supabase project URL and publishable anon key. Never use a service key in the browser.
3. In the Supabase SQL editor, run `supabase/migrations/001_init.sql`, then `002_reorder_cards.sql`, then `003_card_checklist.sql`, each once. These are manual steps; the app does not apply migrations.
4. Run `npm run dev`.

The first task establishes the project and database schema. Product features will be added one task at a time.

## Database schema

- `profiles` stores user names and email addresses; the signup trigger creates rows.
- `boards` belongs to an owner, and `board_members` grants access to owners and invited teammates.
- `columns` belongs to a board. `cards` belongs to a column and stores title, description, assignee, due date, and position.
- `card_checklist_items` belongs to a card. Each item has text, a `done` flag, and a position. Deleting a card deletes its checklist items.
- Row Level Security on every table limits access to the relevant board's members. The checklist policies follow the card through its column to the board.

## Inviting teammates

Board owners can invite an email address from the board's Members section. The teammate must sign up first. The app calls `invite_to_board` so it can add membership without making every profile publicly readable. Members appear in the board list and card assignee dropdown after the invite succeeds.

## What Codex wrote and what I changed

_Fill in this section for the final project submission._
