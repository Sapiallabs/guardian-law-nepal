# Community development progress

Status: complete for local review (2026-10-09).

## Milestone 1 — Foundation and public access

Completed:

- Added public `/community`, category, question, profile, and Reference Document pages.
- Made published Legal Library, legal search, amendment history, and published revisions readable without authentication.
- Preserved login gates for bookmarks, annotations, dashboard, drafting, and administration.
- Added public Community navigation alongside the existing Library and Search links.
- Created additive Community schema and MySQL migration `0005_superb_zodiak.sql`.

## Milestone 2 — Questions, answers, and replies

Completed:

- Authenticated users can ask, edit, and soft-remove their own questions, answers, and replies.
- Questions do not require a legal citation.
- Replies are structurally limited to one level under an answer.
- Formatted Community content is stored as a safe, allowlisted document model; raw HTML, links, images, and upload-like nodes are rejected.

## Milestone 3 — Helpful and following

Completed:

- Structured one-vote-per-user Helpful records, self-vote prevention, aggregate counts, and toggle behavior.
- Question follows and a Community section inside the existing research dashboard.
- Most Helpful, Newest, and Oldest answer ordering.

## Milestone 4 — Legal citation integration

Completed:

- Structured many-to-many citations for questions, answers, and replies.
- Citation composer searches published Sections and inserts numbered markers.
- Compact numbered popovers and expanded citation lists.
- Section UUID, revision ID, law slug, and human-readable citation snapshots preserve citation meaning through renumbering, repeal, and unavailable provisions.
- Section Reader includes Ask about this provision and compact related Community discussions.

## Milestone 5 — Reference Documents

Completed:

- Staff-only Reference Document registration with publication status and official URL.
- Public Reference Documents list and composer support.
- No Community file upload endpoint or image/attachment editor was created.

## Milestone 6 — Profiles and trust levels

Completed:

- Separate Community profile, verified-professional status, profession, public bio, and multi-area expertise records.
- Staff-only profile management permission.
- Public profiles show contribution totals and trust metadata without exposing verification notes.

## Milestone 7 — Moderation and safeguards

Completed:

- Authenticated reports for questions, answers, and replies.
- Moderator queue, hide/restore/remove controls, and moderation audit trail.
- Server-side ownership checks, validation, soft removal, rate limits, duplicate vote protection, and safe rendering.

## Milestone 8 — Workspace and search integration

Completed:

- Existing dashboard gains My Questions, My Answers, Followed Questions, and recent Community activity.
- Community keyword, category, unanswered, recent, and active filters remain distinct from Legal Library search.
- Reader integration is compact and does not change the legal text layout.

## Milestone 9 — validation and polish

Completed locally:

- Typecheck, lint, unit suite, MariaDB workflow suite, dedicated Community workflow suite, production build/standalone preparation, and Playwright regression suite all passed.
- Responsive layouts use the existing Guardian card, border, typography, and mobile navigation patterns.

## Notes for local review

- Default Community categories are inserted idempotently by migration 0005 and by the role/permission seeder.
- `community:moderate`, `community:manage-profiles`, and `community:manage-reference-documents` are separate permissions. Assign the first to a custom Moderator role as needed; it is not coupled to Content Editor or Expert status.
