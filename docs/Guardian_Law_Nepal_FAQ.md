# Guardian Law Nepal FAQ

## Is Guardian Law Nepal legal advice?

No. It is a structured legal-reference and research workspace. Always verify
published material against the authoritative legal source before relying on it.

## Why cannot I see a draft in the Library or Search?

Draft legal text is deliberately private to authorized content users. The reader
and search only use the section's current published revision.

## How do I change published legal text?

Published text is immutable. In the Act administration workspace, choose **Start
a new draft**, make the change, and publish the new revision when it is ready.
The prior published revision remains available in history.

## What happens to a User comment when a section is amended?

It remains attached to the exact historical section revision and highlighted text
where it was created. It is not copied to newer legal text automatically.

## Who can see my User comments?

Only you. User comments are private annotations; they are not public discussion,
shared editorial commentary, or content visible to Super Admins simply because
they administer the application.

## Why is a related provision unavailable or marked repealed?

Related provisions are structured links to other permanent section identities.
The target may be repealed or may not have a published revision available to your
account. Repealed material is retained for historical reference.

## How are roles and permissions managed?

Super Admins can create custom roles and assign the existing application
permission catalogue at **Admin → Roles**. Permission keys are developer-defined
because backend actions must explicitly enforce them; administrators do not
invent arbitrary new permission keys in the UI.

## I cannot access an administration page. What should I do?

Ask a Super Admin to confirm that your assigned role has the required permission.
Pages, server actions, and API routes enforce permissions on the server, so a
visible link is never the only access check.

## What should I check before deploying?

Set either a MySQL `DATABASE_URL` or the complete separate MySQL connection
variables, plus `APP_URL` and a high-entropy `AUTH_SECRET`; run the approved
MySQL migration, seed the role catalogue and first Super Admin, then run
typecheck, lint, unit tests, and the database-backed verification scripts. Keep
database backups and source materials, rotate secrets, and do not rewrite
applied MariaDB migrations. Guardian Law Nepal starts with a clean MariaDB
database; do not point development commands at an archived PostgreSQL
environment.
