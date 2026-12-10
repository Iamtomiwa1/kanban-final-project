# Kanban final project plan

## Goal

Deliver a public Kanban board where authenticated teammates can manage shared work while Row Level Security protects every board.

## Scope

Vite + React frontend, Supabase Auth/Postgres/RLS backend, dnd-kit drag and drop, and Netlify deployment. Each implementation task covers one feature and ends with a commit and manual checks.

## Milestones

| Date | Milestone |
| --- | --- |
| Dec 8 | Scaffold, project instructions, plan, and reviewed SQL migration. |
| Dec 9 | Sign up, log in, logout, and a protected boards placeholder. |
| Dec 10 | Board list, creation, detail, and rename; column add/rename and card CRUD. |
| Dec 11 | Verify cards, dates, and member assignees with real accounts. |
| Dec 12 | Saved drag/reorder and teammate invitations, each in a separate task. |
| Dec 13 | Final checks, documentation, and public Netlify deployment. |

## Risks

- The migration must be applied manually before Supabase-backed features can work.
- RLS and multi-user behavior need checks with separate real accounts; a local build alone cannot prove access control.
- Drag ordering needs care when simultaneous users move cards.
- Completion timestamps are saved through the browser; concurrent edits from multiple devices need manual verification.
- Netlify environment variables and redirect behavior need verification on the deployed URL.

## Changelog

- Dec 8: Created project instructions and starter plan; scaffold and migration are part of the first task.
- Dec 8: Added Supabase Auth pages, session restoration, protected boards placeholder, and responsive layout for task 2. Real-account checks remain for the student.
- Dec 8: Added member-visible board list, board creation with default columns and cleanup on failure, board detail, and board rename for task 3. Live Supabase checks remain for the student.
- Dec 9: Added ordered columns and cards, column add/rename, card add/edit/delete, member assignees, due dates, and overdue labels for task 4. Live account and mobile checks remain.
- Dec 9: Added dnd-kit card moves, a one-request reorder RPC migration, a keyboard move menu, and column deletion for task 5. The new migration and live interaction checks remain manual.
- Dec 9: Moved column deletion into an accessible actions menu with an in-column confirmation panel and explicit card-count acknowledgment. SQL and Supabase queries are unchanged.
- Dec 9: Added a card checklist migration, optimistic item add/edit/toggle/delete, and text progress on cards. The SQL migration and live account checks remain manual.
- Dec 9: Moved checklist controls onto collapsible cards, compacted the column Actions button, and kept checklist progress visible. No schema changes.
- Dec 9: Added checklist drafts to Add/Edit card forms and simplified on-card checklists to immediate checkboxes. Card creation keeps the card and reports checklist-save failures; no schema changes.
- Dec 9: Added the board Members list and owner-only invite form using the existing `invite_to_board` RPC. Live multi-account access checks remain.
- Dec 9: Prepared Netlify build and route configuration, expanded setup and access documentation, and checked repository files for exposed credentials. Deployment remains manual.
- Dec 10: Replaced visible card edit, move, and delete controls with a keyboard-accessible card actions menu. Card drag and checklist controls remain on the card.
- Dec 10: Added an explicit completed-checklist label and optional move-to-last-column button, using the existing optimistic reorder path. No automatic moves.
- Dec 10: Removed the duplicate last-column move from card menus while the completed-checklist move button is visible; all other card actions remain in the menu.
- Dec 10: Added nullable card completion times, seven-day archived-card display, completion countdowns, and unarchive controls. Migration 004 and live behavior remain for the student to verify.
- Dec 10: Published the repository on GitHub, deployed the public Netlify site, and set the live URL in Supabase Auth. Checked live signup, board and card creation, saved drag, and an invitation. The invited account moved a card on a phone; the card appeared in Done on the laptop after refresh.
