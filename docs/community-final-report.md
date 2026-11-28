# Guardian Community final report

Date: 2026-10-09  
Status: fully implemented for local review; not deployed.

## Completed milestones and features

All nine requested milestones are implemented in the local workspace:

- Public Community browsing and public published-law access.
- Professional question-and-answer discussion with one-level replies, author editing, safe soft removal, and report controls.
- Helpful votes and follows.
- Stable, revision-aware Section citations and compact citation popovers.
- Staff-maintained Reference Documents and compact document citations.
- Community-only professional verification, expertise, and public profiles.
- Separate Moderator permission, report queue, content state controls, and audit records.
- Community workspace summaries and Section Reader discussion links.
- Responsive UI, validation, production build, and regression coverage.

## Routes created

- `/community`
- `/community/ask`
- `/community/questions/[question]`
- `/community/categories/[slug]`
- `/community/users/[userId]`
- `/community/references`
- `/admin/community`
- `/admin/community/references`
- `/admin/community/profiles`

The existing `/dashboard` and `/laws/[lawSlug]/sections/[sectionId]` routes were extended without replacing their legal-research responsibilities.

## Database migration

Migration: `drizzle-mysql/0005_superb_zodiak.sql`

New tables:

- `community_categories`, `community_tags`, `community_questions`, `community_question_tags`
- `community_answers`, `community_replies`, `community_answer_helpful_votes`, `community_question_follows`
- `community_citations`, `reference_documents`
- `community_profiles`, `community_profile_expertise`
- `community_reports`, `community_moderation_actions`, `community_activity`

The migration is additive. It creates indexes and foreign keys, adds default categories idempotently, and does not alter or erase existing legal data.

## RBAC changes

New permission keys:

- `community:moderate`
- `community:manage-profiles`
- `community:manage-reference-documents`

Community trust is intentionally not an authorization role: Verified Professional and Expert records do not grant Moderator, Content Editor, or Super Admin access. All authenticated users can ask, answer, reply, cite, vote Helpful, and follow.

## Validation evidence

- `npm run typecheck` — passed.
- `npm run lint` — passed.
- `npm run test:unit` — passed: 35 files, 121 tests.
- `npm run db:migrate` — applied against verified local `guardian_law_nepal_test`.
- `npm run test:mariadb` — passed.
- `npm run test:community` — passed; self-cleaning coverage for citations, questions, answers, replies, Helpful, follows, reports, moderation, profiles, and Reference Documents.
- `npm run build` — Next compilation/type checking/static generation passed; standalone packaging completed through `node scripts/prepare-standalone.mjs` after clearing a stale generated `.next/lock`.
- `E2E_SKIP_BUILD=1 npm run test:e2e` — passed: 7 Playwright tests.

## Remaining limitations / recommended follow-up

- The Community composer intentionally allows only safe formatted text. It does not support user-uploaded files, images, screenshots, attachments, or arbitrary external links.
- Current citation target search is capped at the first 500 published Sections in the browser composer. For a much larger library, add a paginated server-side citation search endpoint.
- Email and push alerts were deliberately not introduced; follows appear in My Workspace.
- Consider adding Community-specific Playwright flows after establishing curated fixture data for questions and citations.

## Controlled deployment and production migration

1. Back up the production database and validate the backup restore process.
2. Review `drizzle-mysql/0005_superb_zodiak.sql` in the deployment change record.
3. Confirm the migration environment points to the intended production database; do not reuse local `.env.local`.
4. Run the approved migration procedure once during a maintenance window.
5. Run the role/permission seed process so existing Super Admins receive the new permission catalogue; create and assign a Moderator role deliberately.
6. Deploy the standalone build as normal, then smoke test anonymous Library/Community browsing, a signed-in question, a citation, and a moderator report.

## Recommended next development phase

Introduce operational Community tooling: moderator notification workflow, paginated citation lookup for large datasets, curated onboarding guidance, analytics that distinguish Community content from official law, and dedicated Community end-to-end fixtures.
