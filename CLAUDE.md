# SSZ Platform — CLAUDE.md

## Overview

EdTech platform for private tutors and language schools providing tools to create learning materials, and for students — tools for studying, training, and memorization of foreign languages.

## Tech Stack

- **Auth Service**: C# / ASP.NET Core 8, Clean Architecture, MediatR CQRS
- **All other microservices**: NestJS (TypeScript)
- **Databases**: PostgreSQL (database-per-service pattern)
- **Message broker**: RabbitMQ (event-driven communication)
- **Cache**: Redis (rate limiting, OTP replay protection, SRS queues, sessions)
- **API Gateway**: nginx
- **Mobile app**: React Native 0.84 (VoxOrd)
- **Containerization**: Docker / Docker Compose
- **Branching strategy**: Git Flow with PRs

## Architecture Standard — Clean Architecture for all NestJS services

All NestJS microservices follow Clean Architecture (Hexagonal / Ports & Adapters) to maintain consistency with the C# Auth Service and ensure long-term maintainability.

### Layers

1. **Domain** — pure business logic, no external dependencies
   - Entities (plain classes, no ORM decorators)
   - Value objects
   - Domain events
   - Repository interfaces
   - Domain exceptions

2. **Application** — business use cases orchestration
   - Use cases / command handlers / query handlers (CQRS via `@nestjs/cqrs`)
   - Application DTOs
   - Port interfaces for external systems (IEventPublisher, ICacheService)

3. **Infrastructure** — concrete implementations
   - Prisma repositories (implement domain interfaces)
   - RabbitMQ publishers / consumers
   - Redis cache service
   - JWT verifier
   - Mappers between Prisma models and domain entities

4. **Presentation** — entry points
   - HTTP controllers
   - Request / Response DTOs with Swagger decorators
   - Guards, filters, interceptors
   - Event handlers (RabbitMQ message controllers)

### Key Principles

- **Dependency Inversion**: Controllers and use cases depend on interfaces (domain layer), not concrete implementations. Implementations injected via DI tokens (Symbols).
- **CQRS**: Use `@nestjs/cqrs` for all mutations. Commands for writes, Queries for reads. Mirrors MediatR pattern from C# Auth Service.
- **Domain Events**: Entities raise events internally. After successful persistence, events published to RabbitMQ via event publisher.
- **Persistence mapping**: Prisma models never leave infrastructure layer. Domain entities are pure. Mappers convert between them.
- **Result pattern**: Use cases return `Result<T, DomainError>` for business errors. Exceptions only for infrastructure failures.

### Standard Folder Structure (per NestJS service)

```
service-name/
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── src/
│   ├── modules/
│   │   └── <feature>/
│   │       ├── domain/
│   │       │   ├── entities/
│   │       │   ├── value-objects/
│   │       │   ├── events/
│   │       │   ├── repositories/     # interfaces only
│   │       │   └── exceptions/
│   │       ├── application/
│   │       │   ├── commands/
│   │       │   ├── queries/
│   │       │   └── dto/
│   │       ├── infrastructure/
│   │       │   ├── persistence/      # Prisma repos + mappers
│   │       │   └── events/
│   │       ├── presentation/
│   │       │   ├── controllers/
│   │       │   └── dto/              # request/response DTOs
│   │       └── <feature>.module.ts
│   ├── shared/
│   │   ├── domain/                   # base entity, aggregate root, domain event interface
│   │   ├── application/ports/        # shared port interfaces
│   │   └── kernel/                   # Result type, etc.
│   ├── common/
│   │   ├── guards/
│   │   ├── decorators/
│   │   ├── filters/
│   │   ├── interceptors/
│   │   └── pipes/
│   ├── infrastructure/
│   │   ├── database/                 # Prisma module + service
│   │   ├── messaging/                # RabbitMQ module
│   │   ├── cache/                    # Redis module
│   │   └── auth/                     # JWT verifier
│   ├── config/
│   ├── app.module.ts
│   └── main.ts
└── test/
    ├── unit/
    └── e2e/
```

### When to use simplified structure

For very small services (Notification, Media) Clean Architecture may be overkill. Acceptable simplification: `modules → services → repositories` without domain/application split. Decision made per-service.

## Microservices

### 1. Auth Service (C# — exists)
Registration, login, MFA/TOTP, JWT RS256 (RSA-4096), refresh tokens, session revocation.
Argon2id password hashing, AES-256-GCM encryption, Serilog logging.
Roles: `student`, `tutor`, `school_admin`, `platform_admin`.
Database: `auth_db`
Platform admin panel (plan 90, phase 1): admin level `super` / `admin` / `support` in `admin_levels` (only for
`platform_admin`; first super via `docker exec infrastructure-auth-service-1 dotnet AuthService.API.dll admin bootstrap <email>`).
Claim `admin_level` appears only in tokens of client `admin` (`ClientTypes.Admin`, lifetime 12 h for platform_admin × admin).
Panel sign-in only through `api/v1/auth/admin/session/*`: `login` → `{ mfaRequired, challenge }`, or without MFA
`{ mfaSetupRequired, setup }` with a 10-min token that can only set MFA up (`mfa-setup`, `mfa-setup/confirm`); `mfa`,
`mfa/backup`, `refresh`, `logout`. Refresh token only in cookie `ssz_admin_rt` (httpOnly, Secure, SameSite=Strict,
`Path=/api/v1/auth/admin/session`), never in a body. `AdminSessionGate` (role + level + MFA) runs on every one of these,
including each refresh. Shared `login` / `mfa/challenge` / `mfa/backup` with `clientType: admin` → 400 `ADMIN_SESSION_ROUTES_ONLY`.
Errors: 403 `ADMIN_ACCESS_DENIED` / `MFA_SETUP_REQUIRED`. Wrong MFA codes count per account for all clients
(`mfa:attempts:<userId>`): 5 per 15 min → 423; disabling 2FA with a code counts the same way.
Level management `GET/PUT/DELETE api/v1/auth/admin/admins[/:userId]` — super only; reason required; no self-change
(400 `ADMIN_SELF_CHANGE`), never the last super (`ADMIN_LAST_SUPER`); revoking clears the role, the level row and
sessions of client `admin` (web sessions stay).
Journal: table `admin_audit` in `auth_db` (same transaction; id = eventId) and event `admin.action.performed` on
`auth.events` (routing key without the `auth.` prefix; envelope `eventType` = `AdminActionPerformedEvent`, numeric
`version` 1). Payload `{ service: 'auth', actorId?, actorLevel?, action, targetType, targetId, reason?, before?, after? }`;
actions `admin.granted` / `admin.level_changed` / `admin.revoked`. Published after commit; broker failure is logged only.
Shared rule and event types live in `packages/contracts` (`AdminLevel`, `adminLevelAtLeast()`, `ADMIN_EVENT_TYPES`).
Token lifetimes (plan 90, phase 8, step 2): `GET/PUT api/v1/auth/admin/token-lifetimes` — `GET` for any admin level
(policy `AdminSupport` = role + any `admin_level`), `PUT` `super` only (`AdminOnly` is gone, so a `platform_admin` web token
without a level gets 403). `PUT { policies, reason }` — `reason` required (≤ 500). One `admin_audit` row per changed
(role, client) pair (action `token_lifetime.changed`, targetType `token_lifetime`, targetId `<role>:<client>`, `before` /
`after { hours }`; a new pair has no `before`; a pair with the same value writes nothing and leaves `updatedBy`) in the same
transaction, then `admin.action.performed` after commit, one event per row. Applies to tokens issued or refreshed afterwards.
Lost refresh answer (plan 91, 1.8-216): a refresh token already replaced (`refresh_tokens.replaced_token_id` on its successor) is exchanged once more
while no successor has been used and within `Auth:RefreshExchangeAgainMobileMinutes` (1440) / `RefreshExchangeAgainWebSeconds` (60) of the replacement; the
admin panel has no such window. Both successors live until one is used; using one revokes the other, and any other repeat is still reuse → 401 and the whole
family is revoked. Sign-out, block and password change leave nothing to exchange. A session = a family, so count sessions by `User.OpenSessions()`, not by live
tokens. Web: `attemptRefresh()` answers `refreshed` / `refused` / `unavailable` — cookies are cleared only on `refused` (1.8-224), exchanges are shared per token
(1.8-225).
Users in the panel (plan 90, phase 6): block by an administrator — `users.blocked_at` / `blocked_by` / `block_reason`, separate
from the sign-in lockout (`is_locked`, which `RecordSuccessfulLogin` clears). `EnsureNotBlocked()` → 403 `ACCOUNT_BLOCKED` (reason
never shown) on every path that issues a session: login (after the password — a wrong one is still 401), MFA code and backup
code (not spent), refresh of all three clients (the family is revoked), the e-mail confirmation link (address confirmed, no
session), panel MFA setup. An access token already issued lives out its ≤ 15 min (no revocation list). A blocked login does not
cancel a deletion request. Reads (`AdminSupport`): `GET api/v1/auth/admin/users?search=&role=&status=&sort=&page=&limit=&ids=`
(`search` ≥ 2 chars on `normalized_email`; `status` `active|blocked|locked|deletion_pending|unverified`; `sort`
`-createdAt|createdAt|email|-email|-lastLoginAt|purgeAt`; `limit` 1–100; `ids` ≤ 100; bad argument → 400 `INVALID_FILTER`) →
`{ items, total, page, limit }`; `GET …/users/:userId` adds `block`, `failedLogins`, `mfaCodes` (Redis
`IRateLimitStore.InspectAsync`; Redis down → `available: false`), `backupCodesLeft`, `sessions[]` for web / mobile / admin.
Actions `POST …/users/:userId/{block,unblock,unlock,sessions/revoke { clientType? },mfa/reset,deletion/cancel} { reason }`
(≤ 500, else 422): level matrix at the head of `AdminUserCommands.cs` (Q9) — unlock / sessions / MFA reset `support`;
block / unblock / deletion cancel `admin` (policy `AdminLevel`); block, unblock and MFA reset of a `platform_admin` (role **or**
level row) — `super`. Refusals in order: self → 400 `ADMIN_SELF_CHANGE`, 404, level → 403 `ADMIN_LEVEL_REQUIRED` (with
`requiredLevel`), no effect → 409 `NOTHING_TO_CHANGE` (no journal) / last super → 400 `ADMIN_LAST_SUPER`; `unlock` with Redis
down → 503 `LOCKOUT_STORE_UNAVAILABLE`. Each answers 200 with the user card. "Last super" (`LastSuperRule`, also for
`admin/admins`) counts unblocked supers only. Journal actions `user.blocked` / `user.unblocked` / `user.unlocked` /
`user.sessions_revoked` / `user.mfa_reset` / `user.deletion_cancelled` (targetType `user`; `AUTH_ADMIN_ACTIONS` in
`packages/contracts`); no `auth.user.*` domain events from these.
Registration (plan 97, steps 1–4): public `POST auth/register { email, password, role, locale, clientType, consent { termsVersion,
privacyVersion }, ageConfirmed: true }` takes `student` (default) / `tutor` / `school_admin`; `teacher` → 422
`ROLE_NOT_SELF_ASSIGNABLE` (only a school's accepted invitation gives it; `RoleNames.SelfAssignable`, also read by `POST auth/roles`);
`clientType: mobile` registers students only (422 `ROLE_NOT_ALLOWED_FOR_CLIENT`); `clientType: admin` → 400
`ADMIN_SESSION_ROUTES_ONLY`. Without `consent` / `ageConfirmed` → 422. Consent rows `user_consents` (`kind` terms / privacy / age,
`version` `[A-Za-z0-9._-]` ≤ 32, `accepted_at`, `client_type`) — part of the `User` aggregate, same transaction, deleted with the
account, in the erasure report and the data export (`consents`); auth does not compare the version with a "current" one (clients
send the versions of their `/terms`, `/privacy` pages — web `src/lib/legal/versions.ts`, VoxOrd `lib/legal.ts`, keep in step).
`users.locale` (`uk` / `ru` / `nb` / `en`; `nb-NO` → `nb`, else empty) goes into `auth.user.registered` and the verification letter
event. Password rule `PasswordRules.StrongPassword` (12–128, both cases, digit, symbol) — registration and `password/reset`.
Six-digit code (step 4): every verification letter carries a code and a link; Redis `email-verify:code:<userId>` (HMAC hash +
counter, one Lua check; 30 min; a right code is spent, the fifth wrong one deletes it) and `email-verify:cooldown:<userId>` (60 s
between letters, registration included). `POST auth/email/verify/code { email, code, clientType }` → session of that client
(`mobile` — mobile lifetimes); 400 `VERIFICATION_CODE_INVALID { attemptsLeft }` / `VERIFICATION_CODE_EXPIRED` (expired, spent,
never sent, unknown address), 503 `VERIFICATION_CODE_UNAVAILABLE` (Redis down: the letter goes with the link only); never 401.
The link and the code share `EmailConfirmation` (409 `EMAIL_ALREADY_VERIFIED`, 2FA → 409 `SIGN_IN_REQUIRED` with the address
confirmed, blocked → 403). Public `POST auth/email/verify/resend { email, clientType? }` — always 204 (the old
`email/verify/request` needs a session, which an unconfirmed account never has). A letter asked for by the app (registration or
resend with `clientType: mobile`) has `&client=mobile` on its link: the web page confirms and says "go back to the app".

### 2. User Profile Service (NestJS)
User profiles separated from auth. Student profiles (level, target language, progress summary),
tutor profiles (qualifications, languages, schedule).
Follows Clean Architecture.
Database: `profiles_db`
Email lookup copy `user_email_index` (`internal/users/lookup?email=`, `x-service-token`, case-insensitive; no public route — plan 90,
session 18; drift against auth: `infrastructure/scripts/sync-user-email-index.sh [--apply]`): born from `auth.user.registered` (whole role set), then kept in step by
`auth.user.role_assigned` / `auth.user.role_removed { userId, role }` (`UserRolesConsumer`, queue `user_profile_service.auth.user_roles`;
existing rows only; auth raises them from `User.AssignRole` / `RemoveRole` only on a real change, every role path publishes them).
Internal `GET internal/profiles/:userId/contact` (`x-service-token`) → `{ userId, email, displayName, uiLocale, explanationLanguage }`
from the `user_email_index` projection and the profile; 404 without an address. Used by notification for school-owner letters (plan 90,
phase 5, step 9).
A profile born from `auth.user.registered` takes `uiLocale` = the event's `locale` (`uk` / `ru` / `nb` / `en`, else `en`; plan 97, step 6).
Learner questionnaire (plan 97, step 7; Р11–Р13): `profiles.explanation_language` (`null` = as the interface; also in `GET/PATCH
profiles/me` and `internal/profiles/:userId`), `student_target_languages.goal` / `goal_detail` (exam or work-field code) / `goal_note`
(text of `other`, ≤ 60) / `deadline`, `student_profiles.interests text[]` + `interest_note` (≤ 40) + `onboarding_completed_at`.
Main + extra (plan 91, П-22 / П-22б): a language has `goals[]` in the learner's order — the first is the main one and stays in `goal` /
`goal_detail` / `goal_note` (course choice reads it), the rest in `extra_goals jsonb` `[{ goal, goalDetail?, goalNote? }]`; each goal its
own detail, none twice, one `deadline` per language (`checkLearnerGoals`). Interests: `interests` = up to 3 main, `extra_interests text[]`
without a limit, `interest_note_extra` — the own one is main (counts in the three) or extra (`checkLearnerInterests`; clients keep one
order of choices, `splitInterests` / `orderOfInterests`, `OWN_INTEREST`). The answer repeats the main goal as `goal…` and the request
still takes one `goal` and an unsplit `interests` list (first three main) from older clients. `PUT profiles/me/student/intake` (role `student`) — the whole questionnaire in one transaction
(`StudentIntakePrismaWriter`), languages replace the stored set, the first completion mark is never overwritten, `profile.updated`
after commit; rules `checkStudentIntake` → 422 `{ error: { code, field } }` (`field` like `languages[1].goals[0].goalDetail`; minutes 1–240).
`GET …/intake` → the same with `onboardingCompletedAt` (no student part → empty fields, `null`). Clients send a learner to onboarding
on `onboardingCompletedAt: null` — not on a missing `student_profiles` row (VoxOrd's settings PATCH makes an empty one). Codes of goals,
work fields, exams per language (`examsFor`), levels `A0`…`C1` (`null` = "don't know"), interests, minutes and `checkLearnerGoal`
live in `packages/contracts/src/enums/learner-intake.ts` (web and VoxOrd copy it by `kernel:sync`). The data export carries the new fields.

### 3. Organization Service (NestJS)
Schools as entities: creation, teacher invitations, groups/classes management.
Address lookup (plan 90, session 16 remark 4): `GET schools/:id/users/lookup?email=` → `{ found: false }` or `{ found: true, userId,
displayName, isStudent, isTeacher }` (no role list); owner (SOLO included) / ADMIN / MANAGER / TEACHER of an active school (others 403,
not active 409); `USER_LOOKUP_RATE_LIMIT` (60) per `USER_LOOKUP_RATE_WINDOW_MS` (10 min) per asker in Redis DB 7
(`org:user-lookup:rl:<userId>`) → 429 `LOOKUP_RATE_LIMITED { retryAfterSeconds }`; Redis down → let through. Reads user-profile
`internal/users/lookup`; a failure there is an error, never `found: false`.
Internal roles (owner, admin, teacher). School subscriptions and plans.
AI pre-check setting (`ai-precheck`, plan 84): `enabled`, `perExerciseLimit`, `perLearnerMonthlyCredits`
(`null` = no limit); `GET/PUT /api/v1/schools/:id/ai-precheck`; internal read `GET internal/schools/:id/ai-precheck`.
Follows Clean Architecture.
Database: `organizations_db`
Platform admin reads (plan 90, phase 1; module `modules/admin-schools`; verifier reads `admin_level`; level `support`
on every route through `AdminLevelGuard` + `@RequireAdminLevel`; its own journal is `admin_audit`, see the school lifecycle below):
`GET admin/schools?search=&kind=SCHOOL|SOLO&status=active|suspended|closed|purged&sort=-createdAt|createdAt|name|-name&page=&limit=`
(limit 1–100, default 25; ties by id) → `{ items, total, page, limit }`. `status` is the stored lifecycle status (phase 5;
`inactive` / `deleted` → 400); without `status` closed and purged schools are listed too. Row counts `students` (active
STUDENT in roster) and `teachers` (TEACHER) come from one groupBy; the owner is not in the roster and is counted nowhere.
`GET admin/schools/:id` — card (deleted ones too; non-UUID → 404 without a DB query): contacts, `owner` from
profile-service (failure → `null`, the card still answers), `counts` (+ `archivedStudents`, `staff`, `pendingApplications`,
`pendingInvitations`), `groups` (with `isDefault`), `courses { count, ids }`; course titles come from content-service.
`GET admin/stats?from=&to=` — UTC days `YYYY-MM-DD`, both ends inclusive (default: last 30 days ending today; > 366 days,
`from > to` → 400) → `{ from, to, schools { total, byStatus, byKind, createdInPeriod }, students, teachers, daily[] }`.
People are counted once per platform (student = active STUDENT row; teacher = TEACHER row or SOLO owner); `daily` has
every day of the period, zeros included.
Admin roster and settings (plan 90, phase 3, step 5; `AdminSchoolRosterPrismaReader`, level `support`, gateway covered by
`location /api/v1/admin/schools`): `GET admin/schools/:id/members?role=&status=&groupId=&page=&limit=` (limit 1–200,
default 50; newest first) — `role` `student` / `teacher` / `staff` (`rosterRole` keeps the exact role), `status`
`active` / `archived`, `groupId` = in the group today (active membership or unfinished teacher assignment; a foreign
school's group → empty); a row has `groups[]` (`as` student/trial/observer/teacher, `isDefault` = the hidden SOLO group)
and the denormalised `name` (null before sync). No email, no activity. `GET admin/schools/:id/settings` — review
policy, `reviewAi`, `assistant`, `aiPrecheck` in one answer, as saved (no tariff check; review effort by template is not
in). Non-UUID / unknown school → 404 (deleted ones are found).

Batch read (plan 90, phase 7, step 17): `GET admin/schools?ids=<uuid>,<uuid>` (1–100 UUIDs of any version, non-UUID or > 100
→ 400; unknown ids are simply absent; combines with the other filters) — the panel names the schools of the AI spend table.

Schools of a user (plan 90, phase 6, step 4): `GET admin/users/:userId/schools` (level `support`, `AdminUsersController` in
`admin-schools`) → `{ owned[], memberships[] }` — owned schools (with the groups the owner teaches today) and roster rows (role,
status, groups, `joinedAt`); each school carries `id`, `name`, `slug`, `kind`, `status`, `closesAt`, `purgeAt`; `purged` ones are
left out, closed ones shown. Unknown user → 200 with empty lists; non-UUID → 404 without a query. Gateway `location
/api/v1/admin/users` → organization in both nginx configs.

Student seats (plan 90, phase 4): `GET schools/:id/seats` (owner / admin / manager) → `{ used, limit, ceiling, state }`; panel
reads the plan limit from the `school_seat_limits` projection only. `admin/schools` rows carry `seats { used, limit }` and
filter `seats=near|over` (near = ≥ 90 % of the limit, not over; over = above it); the card has full `seats`;
`admin/stats` has `seats { used, limit, schoolsLimited, near, over }` with `{ total, items[≤100], truncated }` lists.
Seat check (plan 90, phase 4, steps 2–3): a seat is a STUDENT row in `school_members` with `status active`; invitations
waiting for a seat hold none. The limit is a projection `school_seat_limits` (`max_seats`, `version`, `valid_until`) fed by
`subscription.entitlements.changed` (workspace payers only; queue `organization_service.subscription.entitlements_changed`;
a stale snapshot never overwrites a newer one). `ProjectedSeatLimitReader` (port `SEAT_LIMIT_READER`): fresh row → it; none
or expired → `internal/entitlements` and a write-back; read failed → the expired row, else `{ known: false }`. Domain
`admitOneStudent(used, limit)` → `ok` / `warning` (within limit + 10 %, rounded up) / `full` (at the ceiling → `409
SEATS_EXHAUSTED` with `error.seats`). `StudentSeatGate` reads the limit before the lock; `StudentSeatPrismaRepository.claim`
counts and writes the roster row in one transaction under `pg_advisory_xact_lock(hashtextextended('school-seats:<id>'))`.
Unknown limit → admit, `seats: null`. Covered paths: `AddMember`, `AcceptInvitation`, `UpdateStudent` (`archived → active`),
`SendInvitation` (refused at once when full), `ApproveMembership` (409); auto-approval without a seat keeps the request
`pending` with `blockedReason: 'no_seats'` (column `school_memberships.blocked_reason`) instead of swallowing the error.
Successful add / approve / accept / PATCH students answer 200 `{ seats }` (not 204). An existing roster above the limit stays.

School lifecycle (plan 90, phase 5, steps 1–3): stored `status` `active → suspended → closed → purged` (domain rule
`SchoolLifecycle`; `isActive` ⇔ `active`; `deletedAt` mirrors `closed`, set on close and cleared on restore). Admin moves
`POST admin/schools/:id/{suspend,reactivate,close,restore,purge}` `{ reason }`: suspend / reactivate — `admin`; close (at
once), restore, early purge — `super`; a wrong move → 409 `SCHOOL_TRANSITION_NOT_ALLOWED`, a level too low → 403. The
owner's `DELETE schools/:id` is a move to `closed` (no admin journal). Each admin move writes `admin_audit` in
`organizations_db` in the same transaction and publishes `admin.action.performed` through the outbox. Domain events on
`organization.events`: `school.suspended` / `school.reactivated` / `school.closed` / `school.restored` / `school.purged`
(payload `SchoolLifecyclePayload`: `status`, `previousStatus`, `by`, `changedAt`, `closesAt`, `purgeAt`). Timer
(`SCHOOL_LIFECYCLE_INTERVAL_MS`, default 10 min, `pg_try_advisory_xact_lock`, ≤ 50 schools per kind per run):
`suspended` → `closed` after `SCHOOL_SUSPEND_DAYS` (30); `closed` → `purged` after `SCHOOL_ARCHIVE_DAYS` (183). Purge
leaves a tombstone row (name, owner, dates; contacts, description, avatar, assistant lists wiped; slug stays taken) and
deletes groups, invitations, applications, roster, settings and the seat projection. `school.purge.reminder { daysLeft:
30 | 7 }` goes once each (reset by any status change). `admin/stats` has `lifecycle { closingSoon, purgingSoon }`.
Not `active` → read only: `ActiveSchoolGuard` + `school-access.policy` answer 409 `SCHOOL_NOT_ACTIVE { status }` on every
non-GET under a school id (except the owner's `DELETE`); paths without a school id use `School.assertWritable()`; seat
`claim` reads the status `FOR SHARE`. Public lists and applications are `active` only. `closed`: no staff or student
role is answered (`members/:userId/role`, `members-batch` → 404); `GET schools/:id` is visible to the owner only.
`GET internal/schools/:id/status` → `{ schoolId, status }` (any status; unknown → 404). Public slice (plan 91, OQ-139):
`GET schools/:schoolId/status` (any signed-in user, no membership) → `{ schoolId, status, closesAt, purgeAt }` — the course home
of the web and VoxOrd reads it (a learner without a school got 403 from `GET schools/:id`). Admin reads answer on the stored
status (`admin/schools`, card with `closesAt` / `purgeAt`).
A tutor's SOLO workspace (live check, block 9): `tutoring/workspace` and provisioning return it in any status but `purged`
(read only, nothing written into a non-active one); after a purge a new one opens as `solo-<tutorId>-<n>` (the tombstone keeps
the slug). The owner's `DELETE` of their SOLO → 409 `SOLO_WORKSPACE_NOT_DELETABLE`; an admin still closes it.

### 4. Content Service (NestJS)
Learning material management: courses → modules → lessons → exercises.
Follows Clean Architecture.
Database: `content_db`
Grammar atom catalog (plan 85): `GET internal/courses/:courseId/grammar-atom-catalog?language=` (`x-internal-token`,
Redis 10 min per course + language). Atoms have no translations; `ruleTitle` only is localised.
What an exercise is about (plan 101, K1): a rule — `grammar_rule_exercise_pool`; a text — `content_relations` `lesson practiced_by exercise`
(`GET lessons/:id/exercises`, `PUT` / `DELETE lessons/:id/exercises/:exerciseId`, `GET exercises/:id/texts`). A text is not an atom: every reader of
`practiced_by` filters the source type (axes here, `getPracticedAtoms` in the engine). Raw `content-relations` writes are `platform_admin` only.
Grammar a text shows: `lesson_grammar_examples` (≤ 3, course atom uuid or catalogue key; `GET` / `PUT lessons/:id/grammar-examples`), not versioned; it
introduces nothing. Atom coverage: `introducedBy` = `placed` / `relation` (words also `glossary` / `text_span`), `occursIn` = `text_span` /
`text_example` / `exercise_pool`; learning calls an atom reached on any `introducedBy`, never on `occursIn`.
Platform grammar catalogue (plan 101, G3–G4): tables `grammar_catalog_topics` (+ `_texts` per locale), `grammar_catalog_atoms` (`topic_id`,
`level`, `position`, `replaced_by_id`), `grammar_catalog_texts`; a course atom links to it by `grammar_rule_atoms.catalog_atom_id` (nullable).
Keys `<lang>:<topic>.<atom>` (`nb:passive.s-form`) never change; data is `prisma/data/grammar-atoms/<lang>.ts`, the seed is
`prisma/seed-grammar-catalog.ts` (upsert; a key that left the data fails the run; `replacedBy` writes its event in the same transaction).
Read: `GET grammar-catalog?language=&locale=` (JWT, Redis 10 min). Link: `PUT` / `DELETE grammar-rules/:id/atoms/:atomId/catalog-link`
(one function `writeCatalogLink` for API and seeds; a `LEXIS` atom cannot be linked, `CHECK` in the database). Each link or unlink sends
`content.grammar_atom.address_changed` through the outbox in the same transaction; a move from a retired atom to its successor writes the
row but sends no event (the event is about an address change, not a column). Exit ids (exercise targets, `atoms`, the coverage report) go through
the same substitution; a retired id resolves to its live successor. A catalogue reference holds no school's materials, and the catalogue is
not deleted with a rule.
Catalogue atom picker (plan 101, G7): `GET exercises/:id/targets?locale=` names the catalogue key in the reader's language; level advice only (Р13).
Sound atoms (plan 86): natural keys `nb:kj`, catalogue + articulation base per locale (en/nb/ru/uk) —
`GET internal/sound-atoms?language=&locale=` (`x-internal-token`, Redis 10 min); the learner's card of a sound
`GET sound-atoms/:atomId?locale=` (JWT, a slice of the same cached catalogue; region dropped, unknown locale → `en`).
Sound drill (plan 86, step 13.2): `GET internal/sound-atoms/drill?language=&atomIds=` (`x-internal-token`, Redis 10 min
per language) — carrier words and length/toneme pairs that have a reference clip (`sound_reference_clips`), the course's
short lines with their carrier words, one cold-start word per scored family. Data `prisma/data/sound-atom-drill.ts`,
checked against the lexicon and phrases picked by `prisma/tools/sound-drill.ts`.
Step 14.3: `nb:kj` and `nb:y` keep only words on which Azure tells the sound from the learner's substitute
(`infrastructure/scripts/plan-86-sound-blindspots.mts`); `carriersFromWords` judges their phrases on those words only.
Reference clips (step 13.2c): `prisma/tools/reference-sound-atoms.ts` asks media-service for every drill word and writes
`sound_reference_clips` (clip or refusal; 503 left for the next run; one word at a time — Azure F0 answers bursts with 429).
Word alone and the ladder (plan 91, pronunciation phase 5, F1 / F3a / F5): `sound_reference_clips.context` `frame` / `word` (key
language + word + context) — every sound's word is said alone (the script asks media's word reference, the same clip as the
trainer's), only the toneme's pair stays in the frame «Nå sier jeg … igjen.». The drill answers `reference.framed` and `rung` (1 =
`words`, one syllable; 2 = `longer`, checked by syllables in `sound-drill.ts`). Words follow the R1 rule: kept only if all three voices
pass alone and every substitute misses (`infrastructure/scripts/plan-91-accent-sounds.mts`, `WORDS=` filter). A toneme-2 word said
alone gets no reference (the voices say it with toneme 1, 1.8-145) — a second rung takes toneme-1 words. Atoms `nb:l` («clear l») and
`nb:h` (cards in four locales; `nb:h` names Ukrainian [ɦ] in `commonError` / `ukNote`). After cutting a word, rebuild the phrases file
(`sound-drill.ts`; `--check` says «stale»).

Dialogue lessons (plan 107): lesson kind `dialogue` — a conversation to understand by ear. Each paragraph of the reader answer also has `startMs` / `endMs`
(table `lesson_paragraph_timings`, keyed by variant + paragraph number + recording id; another recording → `null`) and `words[] { start, end,
vocabularyItemId }` (offsets into `target`; `vocab` text spans that still match the body; their items join the glossary; a split phrase is two words with
one item). Paragraph numbers count the instruction, `[audio:]` and remarks. Editing the body does not move timings or translations — time the text again.
VoxOrd and web (`DialoguePage`) show a line per row; ▷ and the translation button always stand at its right edge, a wave rule parts the task from the dialogue, remarks are italic and muted, lesson words underlined; no
highlighting, reading modes or pronunciation theory. Seeds only: the authoring picker does not offer the kind (the text editor opens it).

A `text` lesson answers `words[]` too (plan 903), without `startMs` / `endMs`: the clients underline the lesson's words.

Explanation pages (plan 903): lesson kind `guide` (`isProseKind` = `text` / `guide`) — how a course works, what the day's steps are for; the reader answers `paragraphs` as for a
text, never narration, stages or prosody. VoxOrd closes it with «Next · <step>»; the web has its own page (`GuidePage`, `MaterialKind` `guide`); the authoring picker does not offer it (seeds and the raw API do).

School lifecycle (plan 90, phase 5, steps 4a–4c): `containers.maintenance_status` `maintained` / `unmaintained` / `obsolete`,
`maintenance_source` `author` / `school`, snapshot `owner_school_name` (written on `closed`). `PUT containers/:id/maintenance
{ status }` (courses only; edit rights; school not active → 409 `SCHOOL_NOT_ACTIVE`; journal `content_audit_log`). `GET
containers` hides `obsolete` unless `includeObsolete=true` (student progress and upcoming lists pass it); owners still see
their own. `internal/containers/:id/access-tier` → `{ accessTier, maintenanceStatus }`; learning refuses enrolment in an
`obsolete` course with 409 `COURSE_OBSOLETE`. Module `school-lifecycle` (queue `content-service.school-lifecycle`, prefetch
1, `processed_events` key `school-lifecycle`): `closed` → the school's courses `unmaintained` / `school`; `restored` → back to
`maintained` only what the school set; `closed` / `restored` also announce through the outbox `content.school.study_paused
{ schoolId, exerciseIds }` (every exercise the school owns, ≤ 1000 per message) / `content.school.study_resumed { schoolId }`
(plan 90 live check, step 7); `purged` → courses that others still hold become `obsolete` / `school`, the rest is
deleted. Held = a live `content_share` or another owner's row pointing inside (a learner's own word included); whatever a
held course reaches is held too. Learners hold nothing of a purged school (Q11): its `obsolete` course is history to read,
nobody practises it. Before deleting, the purge announces through the outbox `content.school.study_retired { schoolId,
exerciseIds, vocabularyItemIds }` (≤ 1000 ids per message): every exercise of the school, kept or deleted, and the words of
the deleted lists — learning takes them out of review queues. Purge retry:
table `school_purges`; `ContentCleanupJob` (`CONTENT_CLEANUP_INTERVAL_MS`, 1 h, `pg_try_advisory_xact_lock`) finishes
unfinished purges (after `CONTENT_PURGE_RETRY_AFTER_MS`, 30 min) and deletes `obsolete` courses older than
`CONTENT_OBSOLETE_GRACE_HOURS` (24) that nothing holds. An active learner (ACTIVE enrolment or open assignment, activity
within `CONTENT_OBSOLETE_ACTIVE_DAYS` 90; learning `internal/content/active-learners`) holds only a course its author
retired; a purged school's (known from `school_purges`) is not asked about. Edits of a non-active school's materials → 409 `SCHOOL_NOT_ACTIVE`
(`VisibilityCheckerService`); reads stay open.
Tags (plan 90 §8, step 10): `GET tags` without `scope` answers a non-admin global tags plus, with `schoolId` and membership, that
school's (else 403); a school tag is created by owner / content admin and put on a material by `POST <entity>/:id/tags { tagId }`.
Former learners (Q11, (а′)): a `view` refused on `school_private` material of a `closed` / `purged` school is asked once more —
`ISchoolLearnerLookup` → learning `internal/content/schools/:schoolId/learners/:userId` (`x-service-token`); a user with an
enrolment or assignment of the school in any status reads it (reason `former_school_learner`, a learner grant, not staff) on every
level (course, lesson, exercise — the rule is by `ownerSchoolId`). Never `enroll` / `edit`; `suspended` is not asked (the roster
still answers); unreadable status or answer → refused.

Course structure (OQ-6): a `COURSE` version holds modules only — any other item placed on the course itself is the preflight
blocker `ITEM_OUTSIDE_MODULE` (learners and the phone reach a course through its modules; the editor cannot put material there,
only seeds and the raw API). `NO_GRAMMAR` / `EXERCISE_COUNT_LOW` count the modules' items too. Demo «Stein på stein»
(`prisma/seed-demo-norwegian.ts`) is `SINGLE`: three chapter modules, sections Lesetekst / Ordforråd / Grammatikk / Test.

A course opens what it holds (plan 91, 1.8-227 / 1.8-190, OQ-187): when `VisibilityCheckerService` refuses `view` or `edit` by the material's own row, it asks
`CONTENT_HOLDER_LOOKUP` for the courses and modules above it (modules, rule pools, listening stages, `practiced_by` of texts, rules and words) **of the same owner**
(same school; without a school — the same `owner_user_id`) and answers by them: `course_view` (a learner, only what stands in the published version) / `course_staff`
(draft too) / `co_author_edit`. So the visibility of a course's modules and materials need not follow the course's. Never for `enroll`, deleted material or a non-active
school. Shares: `READ` is a learner's grant (no draft, no full key), `READ_AND_REVIEW` is staff, `EDIT` on a course also edits what it holds. A route that shows
drafts or keys asks `isStaffReader(user, entity, grant)`, not `isStaffGrant` alone. A learner saves a word of a `private` list by its item id when its course is readable.
Checked on the way in (1.8-228): `SchoolClaimGuard` on every create that takes `ownerSchoolId` (school staff, a co-author in that school or `platform_admin`; else 403
`not_school_staff`), `PlacementGuard` + `@PlacesMaterial` on every route that puts material by id into a course, text or rule (the caller needs `view` of it; else 403
`material_not_visible`). A new such route takes the same guards.

Share by e-mail (plan 90, session 16 remark 4, variant A): `POST content-shares/by-email { entityType, entityId, email, permission }` —
edit right + visibility `shared` checked first, then the caller's lookup limit (Redis `content:user-lookup:rl:<userId>`, same env names
and defaults as organization) → 429 `LOOKUP_RATE_LIMITED`, then user-profile `internal/users/lookup` (`PROFILE_SERVICE_URL`); no account
→ 404 `USER_NOT_FOUND`.

Learning languages (plan 97, step 7a; Р14): `GET catalog/languages` (JWT) → `[{ code, courses }]` — languages of `public` courses with a
published version, not deleted, archived or `obsolete`; more courses first. Redis `catalog:languages` 10 min, DB on a cache failure.
Screen 2 of the learner questionnaire reads it; other languages go to `languagesOfInterest`. Gateway `location /api/v1/catalog`.
Public catalogue without a token (plan 91, 1.8-156): `@OptionalAuth()` (+ `@OptionalUser()`, never `@CurrentUser()`) — no token →
the request goes on with no user (a bad token is still 401), `VisibilityGuard` lets only a `view` through and the handler decides.
Rule `ContainerEntity.isOpenToAnonymous`: public, published, not deleted, archived or `obsolete` (the catalogue reader with
`userId: null` and the catalogue query builder with `user: null` apply it). Open: `GET containers`, `containers/slug/:slug`,
`containers/:id`, `containers/:id/versions/:versionId/items` (published version only); any other existing container → 401 (the web
shows «sign in»), unknown → 404. `access-coverage.spec.ts` pins the list. `slug/:slug` runs the same `view` check as `:id` for a
signed-in caller. The list (`GET containers`, anyone) carries `freeLessonCount` (plan 91, OQ-153 (б)): modules of a course's
published version that are `public_free`, published, not deleted or archived (`COURSE_FREE_LESSON_READER`, two queries per page);
`null` on modules, collections and unpublished courses, absent on other routes — the site's course card prints «N lessons free».
Self-study key preflight (plan 91, step 1a.3d): warning `SELF_STUDY_NO_KEY` (one per exercise, reason in `detail`) on a `public`
container or a module of a public course (draft or published version; `shared` is not counted) when a learner without a school
would close the work with nothing to compare (`get-preflight/self-study-key-preflight.ts`, mirrors the engine's `learner-key.ts` —
keep the two in step): `writing_task` without `model` or `showModel: never`; `read_aloud` `showModel: never` or spoken prompts without
`model`; `error_correction` / `translate_*` `showRefs: never`; `short_answer` in the old form or `showModel: never`. On that exercise it
replaces `WRITINGTASK_EX_NO_MODEL` / `READALOUD_RA_NO_LEARNER_MODEL`. Not a blocker.
Listening on a lesson narration (plan 91, step 1a.6): a task with `audio { source: 'lesson', lessonKey }` in course data is seeded
with a `lessonRef` and a transcript built from the narration script (`toNarrationScript`, a turn under its speaker) by
`resolveLessonAudio` (`prisma/lesson-audio.ts`); the clip is found in the lesson body at read time, so the task is seeded before the
narration exists (the player is silent until then). `keepNarration` keeps the `[audio:]` token plan 74 appended to a body over a
re-seed — used by the `norsk_it`, `norsk_b1` and `ny_i_norge_a2` seeds (without it every seed run cut the narration off). Check:
`prisma/tools/check-listening.ts`. `norsk_it` (launch course): one such task first in «Øvelser» of each of the 12 texts; dictations
wait in `exercises.pending.json` for a clip with timecodes.
Word capture by catalogue item (plan 91, 1.8-158): `POST personal-vocabulary` takes an optional `vocabularyItemId` — the item is read
by id under the same access rule as the match by form (`findCatalogItem`: not deleted, not another user's private list, not a personal
list); unknown, unreadable or of another translation language → 404 `CATALOG_ITEM_NOT_FOUND`. The stored form is the tapped word, else
the item's word (`SurfaceForm.ofCatalogWord`: phrases allowed, ≤ 200). Without the id the old one-word match by form stays (phrases →
422 `INVALID_SURFACE_FORM`; a form can land on another list's copy of the item). VoxOrd's list and glossary send the id.

Course language (plan 91, 1.8-163 / 1.8-165; plan 100, phase A): a word's translation is the learner's language, else one of their known
languages, else the material's language (`materialLanguage` of `pickTranslation` in
`vocabulary/domain/services/translation-fallback-selector.service.ts`, passed by the course dictionary only — the glossary, word display and
«My words» do not know the course yet, so there the translation written first wins; no English step any more). Applied by the list reader and word
display, the lesson reader's glossary, «My words» (`translationLanguage` in the answer says which language came) and capture by
`vocabularyItemId` (a word without the asked language joins the catalogue item, not a copy). `GET lessons/:id/reader` takes an optional
`glossaryLanguage` (the learner's word-translation choice); the variant is still chosen by `studentNativeLanguage`.

Base language of a course (plan 100, phase A; OQ-168 (В)): `containers.base_language` is the language the course is explained in (`uk` /
`ru` / `nb` / `en`, `EXPLANATION_LANGUAGES` in `@ssz/contracts`); `exercises.source_language` is the language the exercise's texts are written
in — not the course's, since one exercise can sit in two courses. A COURSE requires `baseLanguage` (400 `BASE_LANGUAGE_REQUIRED`, foreign code
400 `INVALID_BASE_LANGUAGE`); a module or collection takes its parent's, else `uk`. `PATCH containers/:id { baseLanguage }` changes only the
default — exercises are not rewritten; the duplicator copies both fields. `POST exercises` takes `sourceLanguage` (default `uk`); the constructors
send no language. Instruction order (`instruction-language-order.ts`, one rule for the envelope, `/display`, `GET exercises/:id` and every
`instructions[]`): requested language → `source_language` → `en` → the rest in order. `sourceLanguage` is in the exercise answer (and `answers`),
the envelope and the reader's stages. `POST exercises/:id/instructions` — `instructionLanguage` optional (default `source_language`), only from
`EXPLANATION_LANGUAGES` (400 otherwise). `PUT …/translations/:lang` (word and example) refuses a code outside the list with 400 `INVALID_LANGUAGE`;
`DELETE` is not checked. Data repair: `prisma/tools/fill-base-language.ts` (`--dry-run` by default; filled dev 20.12) and
`prisma/tools/relabel-instructions.ts` (`--dry-run` by default; an `en`-labelled text that is not English gets its real label, a duplicate row
is deleted, `ua` → `uk`). Phase B (translation layer `content_translations`, outside the constructors) is not built yet.

Word for a pronunciation check (plan 106, К3): `GET internal/vocabulary-items/:id/readable?userId=` (`x-internal-token`) → `{ itemId, word, language }`; readable = kept
in the learner's «My words» or its list opens to them by the ordinary `view` rule (no admin powers); anything else → 404, never why.

Levels for the learner profile (plan 105, У1; `x-internal-token`): `GET internal/grammar-catalog?language=&locale=` — the public catalogue answer with `level` on every
atom, same Redis cache; no catalogue → empty `topics`. `POST internal/vocabulary-items/levels { vocabularyItemIds (≤ 1000) }` → `[{ itemId, language, level }]`: a word's level is
its list's; words of personal lists are left out (their `A1` was chosen by nobody), soft-deleted ones are answered.

### 5. Learning Service (NestJS)
Material assignment, progress tracking, SRS, adaptive review queue.
Follows Clean Architecture.
Database: `learning_db`
Consumes `exercise.feedback.atoms_flagged` (plan 85; queue `learning-service.atoms-flagged`, `processed_events`) and
applies it to `GRAMMAR_ATOM` cards: `ai_precheck` / `ai_review` pull `dueAt` to at most +1 day, no FSRS rating;
`teacher` outside the exercise targets → one `AGAIN` (lapse); table `atom_flags` dedups by (learner, exercise, atom,
source, UTC day). Internal: `GET internal/learners/:userId/grammar-atoms?courseId=` (`x-service-token`).
Catalogue address changes (plan 101, G5): table `atom_aliases (from_id, to_id, changed_at)`; `to_id = null` after an unlink (kept, so a late
`linked` cannot bring the old id back). `AtomAddressChangedConsumer` (queue `learning-service.atom-address-changed`, prefetch 1,
`processed_events`) moves cards and `atom_flags` to the new key; a merge sets the loser `SUSPENDED` with `merged_into` and `state_before_pause`
(unlink restores that state). Rules shared with analytics: `packages/contracts/src/utils/grammar-atom-address.ts`. A failed event is retried every
5 s, never dropped. Writes that name an old id resolve it on entry, before the observation is merged.
`atoms_flagged` with source `ai_advisory` (plan 104, К4) is treated as the other model sources. It and the `attempt.completed` of the same work come on
two queues: the pull writes `dueAt` alone (`savePulledDue`), and once an attempt has rated its atoms `KeepFlaggedAtomsNearCommand` pulls again the
rules `ai_review` / `ai_advisory` named on it (`attemptId` of `attempt.completed`), so the order does not matter.
Confirmed advice (plan 91, 1.8-91, step 5): an `attempt.completed` with `selfRated` + `aiSuggestion` is rated by `clampByEvidence(rating,
ADVISORY_CONFIRMED)` — the weaker of the learner's rating and the model's scale (`GOOD`, `AGAIN` passes unclamped), on the exercise card
and on `focus` atoms; W2 for grammar atoms stays. Unconfirmed work moves nothing; a confirmed essay is GOOD, not HARD (HARD/HARD is
only for a verdict without a human). `advisoryRequested` is not read here.
Rule mastery (plan 91, 1.8-211; `summariseRule`): the mean over the rule's atom cards, an atom not started = 0; an atom no pool exercise asks
about counts only once practised elsewhere; a rule without atoms — by all its pool's exercises (gap cards stand for a gap-graded one). «Due» looks at
the practised part only. Content gives `atoms [{ atomId, inPool }]` with `internal/grammar-rules/:id/pool-exercise-ids`.
Enrolling (plan 91, 1.8-227): `POST enrollments` asks content's `view` rule after the tier — not visible → 403, content down → 502; `FREE_WITHIN_SCHOOL` also needs
the course to belong to the `schoolId` sent. Enrolment through a group is not asked.
Learner adds a reached atom: `POST srs/atoms/:atomId/add { courseId }` (shadow card until plan 63 phase 7).
Unit contents (plan 903): `GET progress/units/:moduleId/contents` items carry `lastScore` — the score of the last handed-in work that did not pass (status stays `in_progress`; else `null`); clients show
«with mistakes · N %» and lead to begun and new items before it.
Self-rating (plan 91, step 1a.3c): an `attempt.completed` with `selfRated: true` rates memory only — no progress write; cards as
a teacher's verdict (no `FREE_PRODUCTION` ceiling, AGAIN is a lapse), except W2: GOOD / EASY on a `GRAMMAR_ATOM` card is written as
HARD; `context` atoms keep their ceiling. `learning.attempt.rated` forwards `selfRated`.
Help before hand-in (plan 91, 1.8-95): an `attempt.completed` with `assisted: true` — the learner corrected the work by a
rehearsal's remarks — is held at HARD for a success on every card (`heldForAssistance`, after every other rule: teacher, model,
self-rating, confirmed advice); AGAIN stays AGAIN, HARD is never lowered; progress and score untouched.
Started exercises (plan 90, Q18): `ExerciseStartedConsumer` (queue `learning-service.exercise-started`, prefetch 1, `processed_events`)
takes `exercise.attempt.started` → progress `NOT_STARTED` → `IN_PROGRESS` only (no attempt counted, nothing further along moved);
`ephemeral: true` (probe) or no `ephemeral` field (older engine) → nothing written.
Sound atoms (plan 86, step 8.3): `SOUND_ATOM` shadow cards, introduced on day 2 of 14; a pronunciation session's ratings
(`gapResults`, GOOD/HARD/AGAIN → 90/70/0) rate them by the gap's `score`. `atoms_flagged` with source `ai_session` pulls a
card but never introduces one. Internal: `GET internal/learners/:userId/sound-atoms?language=` (`x-service-token`).
School lifecycle (plan 90, phase 5, step 8): `SchoolPurgedConsumer` (queue `learning-service.school-purged`, prefetch 1,
`processed_events` in the same transaction): the school's open enrolments and assignments become `COMPLETED`, **without
events**; progress, SRS and atom evidence stay. A course kept at purge (`obsolete`) is read only (Q11): the engine refuses a
start with 409 `SCHOOL_NOT_ACTIVE`. `SchoolStudyRetiredConsumer` (queue `learning-service.school-study-retired`, prefetch 1,
`processed_events`) takes `content.school.study_retired`: exercise, gap and word cards on those ids become `SUSPENDED` in one
statement, no per-card event, FSRS state kept; the learners' cached due queues are dropped; the school's pause mark is cleared.
`SchoolStudyPausedConsumer` (queue `learning-service.school-study-paused`, both keys, prefetch 1, `processed_events`; live check
step 7): `study_paused` → exercise and gap cards on those ids not already `SUSPENDED` become `SUSPENDED` with
`paused_by_school_id` + `state_before_pause`; `study_resumed` → only the marked cards go back to their state (`dueAt` and FSRS
untouched, a learner's own suspension never woken). The mark is cleared whenever a card leaves `SUSPENDED` (mapper). Words are
not paused (the engine does not refuse them). A `content.container.deleted`
from a purge carries `reason: 'school_purged'` and `schoolId`: `ContainerDeletedConsumer` leaves that school's enrolments
and assignments to `school.purged` (COMPLETED, silent) and unenrols only the others. Internal
`internal/content/active-learners` is what content asks before its cleanup deletes a course the author retired;
`GET internal/content/schools/:schoolId/learners/:userId` → `{ learner }` (an enrolment or assignment with that `school_id`, any
status, not soft-deleted) is what content asks before it lets a former learner read a closed or purged school's material (Q11).

Learner profile (plan 105, У1; module `learner-profile`): `GET internal/learners/:userId/profile?language=` (`x-service-token`) — computed on reading, nothing stored or changed →
`grammar { levels[] { level, total, checked, known, learning, notKnown }, atoms[] { atomId, level, state } }` (catalogue atoms only; an atom absent from `atoms` is «no data», never «does
not know»), `vocabulary { levels[] }` (no `total`), `speech: null` (plan 103, S4), `sounds.weak[]`, `estimate` per skill `{ level, reason }` (`too_little_data` / `not_confirmed` /
`not_built` / `unavailable`; no overall level), `sources { test: null, works }`. Content down → that section `null`, still 200. Thresholds only in `domain/profile-settings.ts` (working
numbers): a rule is known from 21 days of stability **and** while its last answer without options was right (OQ-217, OQ-226), a word by stability alone (OQ-227); a level needs 10 checked and 80 % known, a checked and failed
lower level stops the climb, an unchecked one does not. A card nobody answered is `learning` but not `checked`; suspended cards count, merged ones do not. The tutor (plan 94), the level
screen and the course advice read this and count nothing themselves.
`srs_review_cards.last_recalled_at` / `last_recall_missed_at` — the last right and the last wrong answer without options, on atom cards (`recallOutcome` in the attempt consumer): focus,
modality recall / production; right = rating GOOD or EASY, wrong = the verdict itself failed (< 60). Never read a rating HARD as either: a wrong typed answer and an assisted success are both
held there. A self-rating never proves a success, an admitted miss counts; a merge keeps the later dates. Past dates:
`infrastructure/scripts/backfill-last-recalled-at.sh [--apply]` (from analytics `atom_evidence`, repeatable).

### 6. Exercise Engine Service (NestJS)
Exercise generation and validation, scoring logic, LLM integration.
Follows Clean Architecture.
Database: `exercises_db`
Publishes `exercise.feedback.atoms_flagged` (plan 85; direct publish after the write, no outbox, broker failure only logged)
with sources `ai_precheck` (from `check`), `ai_review` (draft remarks the teacher took or rewrote) and `teacher` (the
teacher's own rule mark on a verdict, `flaggedAtoms`). `POST …/check` also returns `courseId`.
Pronunciation session (plan 86, step 13.4; probe of the engine-owned template `sound_session`, plan on the probe,
state in `attempts.session_state`): `POST sound-sessions { language, atomId? }` (start or resume), `GET sound-sessions/:id/items?locale=`
(step + reference clip links + base instruction), `POST …/takes { recordingAssetId, takeIndex }` (judged by ai-service
`sentence-checks` target / `toneme-checks`; the take is deleted once heard), `POST …/submit` (submission = the stored state).
Its `attempt.completed` (step 13.5a) carries one `gapResults` entry per rated sound — key = `atomId`, target `sound`/`focus`,
`score` 90 / 70 / 0 for GOOD / HARD / AGAIN (Q28) — and no exercise-level target; learning rates shadow `SOUND_ATOM`
cards by the gap's `score`. Kernel row `sound_session` `{ GOOD, AGAIN }` + `ratesAtomsItself`: the probe's `production`
modality does not lift the lapse to HARD. Step 13.5b: on hand-in the weak sounds the session did not rate (diagnostic's
weak families + other sounds the takes' remarks named, kept in `session_state.incidental`) go out as one
`atoms_flagged` with source `ai_session`; learning pulls a card on it but never introduces one.
Step 14.1: a new session passes ai-service's door first (`internal/sound-sessions/admit`) — 422 `SESSION_LIMIT` /
`POOL_EMPTY`, 403 `NOT_AVAILABLE`; the start answers `budget` (warning only, never a refusal). Payer (`SoundSessionPayer`,
Q32): the learner's roster school when its `ai-precheck` is on, else the learner's own plan — at the door and on every
take; takes carry `sessionId` = the attempt id.
Step 14.2: diagnostic takes go with `explain: false` (no model call); toneme takes carry the probe as `exerciseId`. Live
end-to-end run on Azure dev: `infrastructure/scripts/plan-86-session-live.mts`.
The word alone (plan 91, П-23): `GET sound-sessions/:attemptId/words/:word/reference` — the reading trainer's word reference (plan 95;
`linkWordReference` shared with `trainer/words/:word/reference`, same `ok` / `none` answer), only for a word the session says
(`sessionWords`: diagnostic, ladders, both words of a pair, line carriers; else 422 `WORD_NOT_IN_SESSION`), any session state; the
clients' «Слово» button beside each frame clip, no button on `none`.
Left sessions (plan 96, step 6, П-18): `SoundSessionSweepJob` (`SOUND_SESSION_SWEEP_INTERVAL_MS` 10 min, `pg_try_advisory_xact_lock`)
hands in, by the same `SubmitSoundSessionCommand`, every open session whose probe expires within `SOUND_SESSION_SWEEP_AHEAD_MS`
(15 min; ≤ `SOUND_SESSION_SWEEP_BATCH` 100 per pass); one with no rated sound and no flag is abandoned; a refusal is left as is.
Word alone (plan 91, pronunciation phase 5, F1): a drill take's sentence is the word alone unless its reference is `framed` (the
toneme's); the step view carries `framed` (a plan stored before F1 has no field and keeps its frame clips — clients then frame the
diagnostic and every non-phrase drill step). The ladder puts a `rung` 1 word first, then a `rung` 2 one, then a line.
A word of the drill that measures nothing twice in a row (plan 91, 1.8-123) is left (`element_skipped { reason }`): the next rung, else
the next sound; a ladder with nothing passed closes as `skipped`. A word that cannot be checked at all (1.8-125: the plan's reference
`reference_missing`, `not_a_reference`, `no_toneme`, `not_in_lexicon`, `tone_ambiguous`) is left at once — `judged` with `reason:
'no_reference'` and `element_skipped { reason: 'no_reference' }` (the diagnostic leaves its family `unknown`); `reference_unreadable` /
`reference_not_ready` stay a retry. A not-measured verdict carries `unmeasured` (`quiet` / `unreadable` /
`not_heard` / `between_tones` / `melody_unclear`) — the clients say why.
`SOUND_SESSION_KEEP_TAKES=true` (dev only, plan 91, 1.8-122): a measured take is not discarded — kept in media for a toneme analysis.
Right to the exercise (plan 91, 1.8-205): a **new** attempt asks content-service's `view` rule (`canViewExercise` → `internal/content-items/EXERCISE/:id/visibility`,
not cached) after the school gate → 403 `EXERCISE_NOT_ACCESSIBLE`; unreadable → 503 `ACCESS_UNKNOWN` (fail closed); somebody else's probe → 404. Work replayed
from a phone is asked the same way (VoxOrd keeps it on 409 / 5xx, drops it on 403). An attempt already open is resumed and handed in without asking. An enrolment is
not a right; a course the learner may read opens its exercises (content-service, «A course opens what it holds»). `internal/exercises/:id` itself asks nobody: a new route that reads by id must.
School not active (plan 90, phase 5, step 7): `SchoolActivityGate` (cache 30 s, fail open when organization is down) → 409
`SCHOOL_NOT_ACTIVE { schoolStatus }` on start of a new attempt (an attempt opened before is still resumed, draft included, and the resume answer carries
`schoolStatus` — the web shows that draft read only), `submit`, `check`, `claim`, `review`, `batch-approve`. The school is the owner
of the exercise's course (`placement.ownerSchoolId`), not the learner's school: a learner of a suspended school keeps
practising public courses; for staff and for a hand-in "to review" it is `attempt.schoolId`. Probes (no course) untouched.
Other attempt mutations (`save-draft`, `check-row`, sound sessions …) have no gate; reads stay open.
Pronunciation trainer (plan 95, step 4; module `pronunciation-trainer`, read_aloud only, the learner's own attempt):
`GET exercises/:exerciseId/attempts/:attemptId/trainer` → the passage's words; function words are left out unless weak, numbers
(tokens without a letter: `10`, `000`) always (plan 91, 1.8-105); weak
first, taken only from the last machine review of this exercise (`mispronunciation` or < 60, plus words remarked on a sound).
«Сказать» tries are not stored by the server — the screen adds its own. `GET …/trainer/words/:word/reference?itemId=` → only a
word of that passage (else 422 `WORD_NOT_IN_PASSAGE`); `ok` = signed link to the WAV with its length, peaks and sounds on its
time axis, `none` = why (the screen keeps the learner's own wave). Synthesis is paid by the platform. A try is `sentence-checks`
with the word as the sentence. 503 `REFERENCE_UNAVAILABLE` / `PASSAGE_WORDS_UNAVAILABLE` — ask again. Gateway: `location ~ ^/api/v1/exercises/[^/]+/attempts`.
Rehearsal that helped (plan 91, 1.8-95): a `check` whose model remarks reach the learner (any `items`; never `read_aloud` — a
hint cannot be copied into a reading) adds one to `attempts.assisted_checks` straight on the row (`noteAssistedCheck`, increment
while `IN_PROGRESS`; whole-row `save` never writes the column; a failed write is only logged). Above zero, every
`attempt.completed` with a score (machine, teacher / model approval, self-rating) carries `assisted: true`. The deterministic
self-check of `error_correction` / `translate` does not count (the author's own budgeted hint).
Definition cache (`exercise-def:<id>:<lang>:<mode>`, key included, TTL 300 s) is dropped on `content.exercise.deleted` and on
`content.exercise.released` (`ExerciseReleasedConsumer`, queue `exercise-engine.content-exercise-released`, prefetch 1, no
`processed_events` — a repeat drop is harmless; one retry, then the TTL). Without it a publish left grading on the old key.
Model first at a school (plan 80; OQ-110): work routed with a review policy (`ai_then_teacher` / `ai_with_sampling`) answers `aiFirst: true`
beside `reviewer: 'teacher'` in the submit answer, on the attempt read (with `provisionalVerdict`) and on `my-submissions` rows (with
`provisional`) — the clients wait for the model's provisional verdict and show it as not counting yet; a dispute stays for a final one.
Checking before all is done (plan 903): `word_bank_gap_fill` details give each gap `filled`; a gap left empty counts in the score but sends no `gapResults` entry (no evidence for memory). `error_correction` of a
learner without a school: 30 self-checks instead of the author's budget when the author allows any (`selfCheckAllowance`); past that budget the work is `assisted` (a success is held at HARD). VoxOrd keeps unsent work
of both on the phone, per account (`localDraft.ts`).
Learner without a school (plan 91, phase 1a):
- «Проверить» (step 1a.2): an attempt with `schoolId: null` rehearses on `ai.practice` of the `user` payer (`ownPlanAccess`): off →
  `not_entitled`, unreadable → `access_unknown`; on → `SELF_STUDY_PER_EXERCISE_LIMIT` (3) checks per exercise and the plan's own
  monthly ceiling when it sets one. The `no_school` refusal is gone.
- Author's answer (step 1a.3a): `learner-key.ts` — one rule for the six free-form templates (`writing_task`, `error_correction`,
  `translate_*`, `read_aloud`, `short_answer`). `afterGraded` opens on `SCORED` / `NO_REVIEWER`; `afterSubmit` / `onClose` /
  `always` once handed in (`ROUTED_FOR_REVIEW` too); `never`, in progress and `RETURNED` → no key; a provisional AI verdict
  (plan 80) is not a verdict. Allowlist: model, points, rubric levels (`read_aloud`: `studentVisible` lines and the prompt's
  `model`), corrections with fixes and notes, translations with ≤ 5 alternatives and the why; teacher notes, the listening note
  and AI keywords never travel. Read from the current published exercise version. `GET …/attempts/:id` carries `key`
  (`GetLearnerKeyQuery`, the exercise is read only when a key may be owed; a content failure → `null`); submit answers with `key`
  when the hand-in already opens it. This also gives school learners the answer after a teacher's verdict.
- `read_aloud` prompt `model` (step 1a.3b, kernel): learner-facing example of a `monologue` / `dialogue` prompt (key side; `note`
  stays the teacher's); warning `RA_NO_LEARNER_MODEL` when empty and `showModel` is not `never`. Its voicing is not built.
- Self-rating (step 1a.3c): `POST exercises/:exerciseId/attempts/:attemptId/self-rating { rating: GOOD | HARD | AGAIN }` — the
  learner's own `NO_REVIEWER` attempt, once (409 `ALREADY_RATED { rating, ratedAt }` / `NOT_SELF_RATABLE { status }`; EASY is
  refused). The attempt stays `NO_REVIEWER`, unscored; columns `self_rating` / `self_rated_at` (read back as `selfRating` /
  `selfRatedAt`). Raises `exercise.attempt.completed` with `selfRated: true`, score 90 / 70 / 0, `passed` = not AGAIN, dated by
  the hand-in; a `read_aloud` is rated prompt by prompt (`gapResults` of the prompts recorded in this attempt).
- «Мои работы» (plan 96, П-15): `attempts/mine` and `internal/attempts/review/mine` take `status=self` — `NO_REVIEWER`
  work (free-form only, no probes), also inside `all`; every row carries `selfRating` (`null` = not rated, and on other
  statuses). Selection in `infrastructure/persistence/my-submissions.where.ts`.
- Advisory review (plan 91, 1.8-91, step 4; OQ-141 (в)): a learner without a school on `ai.review_advisory` (Student+ v4) — `ReviewerResolver`
  → `advisory` for the text forms (`read_aloud` keeps its routing); no school and `ai.review_direct` on → `ai` as before; else `none`
  (tariff unreadable → `advisory`, ai-service asks the gate). `Attempt.closeForAdvisory` closes `NO_REVIEWER` (progress at hand-in as
  before), freezes the rubric, writes `attempts.ai_advisory` (jsonb, one record per work: status `pending` / `ready` / `unavailable`,
  outcome, score, comment, remarks, model) and raises `exercise.attempt.advisory_requested`. The suggestion is a domain rule: `approved`
  and score ≥ `ADVISORY_GOOD_SCORE` (**80**, above the usual pass mark 70; owner-approved 06.12) → GOOD, `approved` below → HARD,
  `returned` → AGAIN. `PUT internal/attempts/:id/ai-advisory` (`updateMany` while `pending`; a repeat → 422 `ADVISORY_EXISTS`; ai-service
  overwrites an unaccepted answer as `failed`); `GET internal/attempts/:id/ai-review-subject?capability=review_advisory`. `pending` older
  than `ADVISORY_WAIT_MS` (10 min) reads as `unavailable`, a late record is still taken. `rateSelf` adds `aiSuggestion { rating, agreed,
  modelId, promptVersion }` only when the review was `ready` before the rating, and `advisoryRequested: true`. Reads (submit answer,
  `GET …/attempts/:id`) carry `advisory { status, suggestedRating, comment, remarks, marks }`, «Мои работы» rows `{ status,
  suggestedRating }`; submit answers `reviewer: 'advisory'`. The author's key (1а.3a) opens as before. No appeal.
- Live speech (plan 104, К1): a `read_aloud` in `monologue` / `dialogue` of a learner without a school → `advisory` on
  `ai.review_advisory` alone (author's `review.aiStage` + `ai.transcript` on, every prompt has its material; else `none`); `read` and
  schools route as before. `attempts.speech_tasks` = the envelope's `speechTasks` at start (never on a learner's route). Subject:
  `ai-review-subject?capability=speech_review` — per prompt situation / partner / plan / example (not a key) / `assetId`, criteria without
  the ones judged by ear (`isByEar`, kernel `read-aloud/speech-review.ts`: ids `pron` / `flow` or the name), tasks with `yes` / `partly`
  only; `review_advisory` still answers `TEMPLATE_NOT_SUPPORTED` for `read_aloud`. The same `PUT …/ai-advisory` takes `speech { prompts[]
  { itemId, status: reviewed | unclear, words[] { text, agreed, other }, marks }, speechMarks[] { itemKey, taskKey, result: yes | partly |
  no, reason } }` (verdict omitted when nothing was made out; `outcome: 'returned'` = off the task → AGAIN) and, for `refused`,
  `availableAt`. `ruleOnSpeech` holds the rules whatever is sent: an `unclear` prompt has no marks, remarks or task mark and is out of the
  points; marks by ear and `pronunciation` remarks are dropped; no suggestion when under half the prompts were made out; task marks and
  points never move each other. The learner's `advisory` adds `speech` (points, max, criteria with `marked`, prompts; hidden criteria left
  out), `speechMarks`, `availableAt`; `ready` may carry `suggestedRating: null`.
- After the advice (plan 104, К4), text works and live speech alike. Self-rating (any of the three) sends the rules of the remarks as `atoms_flagged`
  with source `ai_advisory` — only when the review was `ready` before the rating. `PUT …/attempts/:id/advisory/remarks/:index { disputed }` («Я сказал
  другое») withdraws a remark: its rule is not sent; 409 `ALREADY_RATED` once rated. `PUT …/advisory/speech-marks/:index { disputed }` («Не согласен»)
  only records, at any time. Index = place in the answer's list; both answer the `advisory`, rows carry `disputed`; 404 `NO_ADVISORY_REVIEW` /
  `ROW_NOT_FOUND`. Stored as `disputedAt` inside `ai_advisory` by one `jsonb_set`; the points, the mark and the suggestion never change. Text works have
  task marks too: `speechTasks` beside the subject of `review_advisory` (tasks with criteria only), top-level `speechMarks` in the write.

Dictionary word said on its card (plan 106, К3; module `word-checks`, outside any attempt; gateway `location /api/v1/word-checks`):
- `POST word-checks { vocabularyItemId, word?, recordingAssetId, explain?, explanationLanguage? }` — the text is content's word cleaned by `spokenText` (shared kernel `text/spoken-text.ts`,
  the same function VoxOrd's card voice uses); `word` = one word of the expression (trainer). The take is a `submission_recording` of the caller with `entityId` = the
  `vocabularyItemId` (else 422 `RECORDING_NOT_FOUND`, untouched). Always 200 with `ok` / `refused` / `failed` of `sentence-checks`; 404 `WORD_NOT_FOUND`, 422
  `WORD_NOT_IN_ENTRY` / `NOTHING_TO_SAY` / `RECORDING_FAILED`, 503 `PAYER_UNKNOWN` / `CONTENT_UNAVAILABLE` / `MEDIA_UNAVAILABLE`. The take is deleted after every outcome except
  `recording_not_ready` (send it again). No table, no event, no card, no progress. `explain` is `false` unless asked (≈ ten times the price).
- `GET word-checks/access` → `{ available, reason, periodEnd, languages }` (nothing called or counted; unknown → 503, never «no»). `GET word-checks/items/:id/reference?word=` — the
  trainer's word reference; a whole expression → `none` / `not_a_word`.
- Payer (`WordCheckPayer`): `SoundSessionPayer.termsForLearner` — the school when its `ai-precheck` is on, with the lower of its and its plan's `perLearnerMonthlyCredits`; else the
  learner. Organization, setting or plan unreadable → `PAYER_UNKNOWN`, nobody is charged.

### 7. Media Service (NestJS)
Upload, storage, processing of media files. S3-compatible storage.
Simplified structure acceptable.
Database: `media_db`
Reference clips of words (plan 88): `POST media/pronunciation/reference` (authors) and
`POST internal/media/pronunciation/reference` (`x-internal-token`, plan 86 step 13.2c — drill scripts); refusals are 422
with the code as `message`, `NOT_AVAILABLE` / `SYNTHESIS_FAILED` are 503.
`POST internal/media/assets/:assetId/discard { ownerId }` (`x-internal-token`) — the engine deletes a pronunciation
session's take once it is measured (plan 86, step 13.4d).
Word clips by a cloud voice (plan 86, step 4z.3): `POST internal/media/pronunciation/clip` takes an optional `voice`
(`nb-NO-FinnNeural`) — the word alone from ai-service `internal/reference-clips/word`, stored as mp3 like piper's; no
`voice` = piper. Azure pads a word alone to ~1.8 s: the WAV is cut to the sound (−50 dB of the peak, 100 ms before,
150 ms after; `trimSilence` in `infrastructure/audio/wav.ts`, step 4z.6) before encoding. Extra refusals: `NOT_A_WORD` /
`REFERENCE_REJECTED` → 422, `NOT_AVAILABLE` → 503. Which contrast may use
which voice is the kernel pack's `ContrastFamily.checkedVoices` (nb `kjsj`: Finn; `tone`: none).
Word references of the pronunciation trainer (plan 95, step 2): `POST internal/media/pronunciation/word-reference { language, word, retry? }`
(`x-internal-token`) — the word alone, said by the language's voices in order (env `WORD_REFERENCE_VOICES`, `nb:Finn|Pernille|Iselin`;
plan 91, 1.8-145: a voice whose clip the toneme check rejects hands the word to the next, a refusal of the word ends the walk, the
earliest voice's kept clip answers) and toneme-checked by ai-service (`checkTone`). The pronunciation session's sounds use the same clips. Made once per (language, word, voice) for everyone and kept in `word_reference_clips`
(`media_db`); asset kind `word_reference_clip` is platform-owned (any signed-in user reads it, nobody uploads it, sweeps do not list it).
Stored as WAV, not mp3 (an encoder delay would shift the sound times); silence trimmed by `trimSilenceAt`; `peaks` (100) and
`durationMs` come from the trimmed PCM, sound times are shifted by the cut front. Refusals and rejections are kept;
`NOT_AVAILABLE` / `SYNTHESIS_FAILED` and failures are not (`retry: true` asks again). `playback` of this kind returns the WAV original.

Sweeps in the admin panel (plan 90, phase 8, steps 3–4; module `sweeps`): four passes `orphan_recordings` /
`superseded_narrations` / `abandoned_uploads` / `orphan_content`, all run through `SweepRunner` (the nightly worker and
`internal/media/assets/sweep-*`, trigger `operator`, keep their paths) and written to `sweep_runs` (`kind`, `mode`, `trigger`
nightly / admin / operator, `actor_id`, `report` jsonb, `error`; 90 days, trimmed after each nightly run; a history write
failure is only logged). `GET admin/media/sweeps` (level `support`) → per kind `schedule`, `nightlyMode` (env
`MEDIA_ORPHAN_SWEEP_MODE`, one value for all four — it is not switched from the panel, Q7), `minAgeDays` + `ageBasis`,
`maxPerRun`, `recentRuns[]` (10, `summary { scanned, kept, candidates, deleted, aborted, skipped }`), plus `historyDays`.
`POST admin/media/sweeps/:kind/run { dryRun, reason }`: dry-run level `admin`, deleting `super` (the command checks it) and
`reason` required (400 `REASON_REQUIRED`); synchronous; a pass already running → 409 `SWEEP_RUNNING` (set `inFlight`, set
before the first `await`; the skipped nightly / operator run is still written as `skipped`). Only a deleting run goes to the
journal: `admin_audit` + `outbox` in `media_db` (relay from `@ssz/messaging`), event `admin.action.performed` on `media.events`,
action `media.sweep.deleted`, targetType `media_sweep`, targetId = kind, `after` = report + `runId` (a failed run: `after { error }`).
The journal is written after the run in its own transaction; a failure is only logged (files are already gone, the answer is 200).
Gateway: `location /api/v1/admin/media` in both nginx configs.
Deleted while it is converted (plan 106, К3): the audio and image workers write the asset with `updateLive` (only a row that is there and not deleted; `save` would bring it back,
or create an erased row anew); nothing updated → `settleGoneAsset` deletes the variants written since, the job is `COMPLETED`, no `media.processed`.
Learner's data archive (plan 96, step 15): `POST internal/media/data-exports?ownerId=&exportId=&filename=` (`x-internal-token`,
body = the zip itself, `Content-Type: application/zip`, ≤ 100 MB; raw parser in `main.ts`) → `{ assetId, sizeBytes, created }`;
asset kind `data_export` (`DATA_EXPORT_ASSET_KIND`), owned by the user, READY at once, private bucket, no variants; a repeat for
one `exportId` answers the kept one. Signed through `internal/media/assets/playback`. Deleted `DATA_EXPORT_RETENTION_DAYS` (7)
after it was stored by the hourly maintenance job `expire-data-exports` (`AssetPurger`, not a sweep, no `sweep_runs` row) or with
the account; no orphan sweep lists the kind; media's own export section does not link it.

### 8. Notification Service (NestJS)
Push (FCM), email, in-app notifications. Study reminders.
Simplified structure acceptable.
Database: `notifications_db`
School lifecycle letters to the owner (plan 90, phase 5, step 9): `school.suspended` (with the closing date), `school.closed`
(with the purge date), `school.restored`, `school.purge.reminder` 30 / 7 days — queue `notification-service.organization`.
Address and language come from user-profile `GET internal/profiles/:userId/contact` (`x-service-token`): 404 → no letter,
no error; another failure → one retry. `school.reactivated` sends nothing. Templates in uk / ru / nb / en by `uiLocale`
(else en). Env `PROFILE_SERVICE_URL`. Log rows `notifications` type `GENERAL`, `templateKey = school-lifecycle-<letter>`.
A reminder names the days really left, counted from `purgeAt` when the letter goes out (rounded up, ≥ 1); the event's `daysLeft`
(30 / 7) only says which reminder fired.
Invitation letters (plan 90, session 16 remark 3): `school.invitation.sent` / `tutoring.invitation.sent` in uk / ru / nb / en.
Language (`InvitationLocaleResolver`): an address with an account — its `uiLocale` (`recipientUserId`, else user-profile
`internal/users/lookup?email=`); a new address — the school's `defaultExplanationLanguage` (event `schoolLanguage`), else the
owner's / tutor's `uiLocale` (event `ownerId` / `tutorId`), else en. Never throws: a profile failure costs only the language.
Registration letters (plan 97, step 5): `email-verification` (the six-digit code large and first, then the button and the link;
`code: null` → the link only) and `welcome` (the questionnaire paragraph for students only, by the event's `roles`) in uk / ru / nb /
en by the event's `locale`, else en. The code is never in the subject or in `notifications.template_data` (`withCode`, `locale`
only). Subject `<BRAND_NAME>: …`; env `BRAND_NAME` (default `Voxamica`; `EMAIL_FROM_NAME` is separate — change both with the brand, OQ-23).

Learner notices of a tutor's SOLO workspace (plan 91, 1.8-49): `school.enrollment.approved` / `school.enrollment.group_assigned`
carry `schoolKind` and `tutorName` (owner's display name, null when unknown). Accepting a SOLO invitation sends one notice — `approved`
(«you study with <tutor>») or, for a real target group, `group_assigned`; the hidden default group is never named. A tutor adding an
active learner to a real group (`add-group-member`) sends `group_assigned`. Clients word SOLO rows by the tutor, never by `schoolName`.
Data export letter (plan 96, step 15): `ops.data_export.ready` on `operations.events` (queue `notification-service.operations`,
prefetch 1, `processed_events`) → «your data is ready» in uk / ru / nb / en by `uiLocale` (user-profile `internal/profiles/:userId/contact`;
404 → no letter), linking the web `/<locale>/account/security` — never the archive. Log row `GENERAL`, `templateKey = data-export-ready`.

### 9. Analytics Service (NestJS)
Analytics for schools/tutors and students. Aggregation, reports, export.
Follows Clean Architecture.
Database: `analytics_db`
Platform admin journal (plan 90, phase 1, step 6): module `admin-audit` consumes `admin.action.performed` from
`auth.events` and `subscription.events` (queues `analytics-service.admin-audit.auth` / `.subscription`, prefetch 1,
dedup via `processed_events` key `admin-audit-log`) into `admin_audit_log` (id = source eventId). `service` comes from the
exchange, never from the payload. `GET api/v1/admin/audit?service=&actorId=&targetType=&targetId=&from=&to=&cursor=`
(level `support`; newest first, keyset on (`occurredAt`, `id`), `limit` 1–200 default 50, `from` inclusive, `to`
exclusive; `from > to` or a foreign cursor → 400) → `{ items, nextCursor }`. Malformed message → nack without requeue;
DB failure → one requeue. Sources: `auth.events`, `subscription.events` and (phase 3) `ai.events` (queue `analytics-service.admin-audit.ai`,
`service: 'ai'`). This journal is separate from the school activity feed (`audit` module).
Weak grammar rules (plan 85): consumes `exercise.feedback.atoms_flagged` into `weak_rules_daily` (facts keyed by
day, learner, exercise, atom, source). `GET analytics/groups/:groupId/weak-rules?window=7|30|course` and
`GET analytics/students/:studentId/weak-rules?window=&courseId=`; learners selected by group membership + course, not by `group_id`.
Catalogue address changes (plan 101, G5): `AtomAddressBook` moves `atom_evidence` and `weak_rules_daily` (unique keys respected); the old id
goes to `atom_evidence.course_atom_id`; queue `analytics-service.grammar-atoms.address-changed`, table `atom_aliases` (same shape as learning's).
Visibility of a grammar fact to a teacher (plan 101, G8, OQ-180/185/188): `StudentAccessService.visibleCourses` — the learner sees all; a teacher
sees courses the learner is enrolled in through the teacher's school, plus the course of a group of that school (`group_membership` +
`group_directory`); extra materials of the group are asked from organization. Used by «knows one way only», «what's next» and weak rules.
Catalogue names: `?locale=` on `modality-gap` and `weak-rules` gives `title` from the catalogue and `courseTitle` when a course is selected.
Admin journal also reads `organization.events` (queue `analytics-service.admin-audit.organization`, `service: 'organization'`);
rows from the timer or the owner carry `actorLevel: null`.
Admin journal also reads `media.events` (phase 8, step 5; queue `analytics-service.admin-audit.media`, `service: 'media'`,
filter `service=media`; no migration, the column is TEXT).
School lifecycle (plan 90, Q13): school screens check access against the `school_membership` projection; `MembershipConsumer`
(queue `analytics-service.projections.membership`, prefetch 1) moves a school's rows to `closed_school_membership` on
`school.closed` (no role in `closed`, as in organization → 404, the owner too), back on `school.restored`; `school.purged`
deletes both, groups and their members, `school_activity` and `review_term_acceptances`. The learner's history
(`enrollment_projection`, evidence, mastery, `weak_rules_daily`) stays. `suspended` changes nothing.
School dashboard wording (plan 90 §8, step 11): `GET analytics/schools/:id/kpis` items carry `hintValues` (`active_students_7d`
{ enrolled }, `lessons_completed_7d` { courses }, `at_risk` { days }) and `activity` items `eventType`; `hint` / `what` stay English for old
clients — the web words them itself.
Weekly AI usage by agent (phase 8, step 1): `admin/ai/usage?groupBy=week` gives each week `byCapability[]` (same figures as
a row; a capability without calls that week is omitted; one query over `ai_usage_daily`, folded in `admin-usage.ts`).
AI review gate (plan 90, phase 7, step 10): `ai_draft_quality_daily` has `template_code` (old rows `null` = "template not
recorded", not restorable) and `drafts_settled`; the unique key includes the template (NULLS NOT DISTINCT) — roll the image
and the migration out together (the old image fails on `ON CONFLICT`). `GET admin/ai/review-gate?from=&to=` (level `support`,
optional days, default all time) → per (template, model): settled drafts, kept / edited / discarded / untouched, shares,
learner disputes and teacher-flipped `review_direct` verdicts (reference only); `verdict` `passed` / `failed` / `insufficient`
/ `not_recorded` on exact counts against `AI_REVIEW_GATE_MIN_DRAFTS` (100), `…_MIN_KEPT` (0.85), `…_MAX_DISCARDED` (0.10).
The gate is shown only: nothing enforces it, so `ai.review_direct` stays out of every plan (plan 90 §7, Q6).
AI spend per payer (step 12): `GET admin/ai/usage?from=&to=&groupBy=capability|payer|week&payerType=&limit=` over
`ai_usage_daily` (level `support`; `from`/`to` both or neither, default last 30 days, ≤ 366; `limit` 1–100, default 20) →
`{ from, to, groupBy, payerType, total, items }`; `payer` adds `payers` and `others` (everything below the top; top + `others`
= `total`); money is `credits` as a six-decimal string, sorted by exact micro-credits. Names of schools are not here — the
panel reads them from organization `admin/schools?ids=`. Both routes need an exact nginx `location =` (`/api/v1/admin/ai/
review-gate`, `/api/v1/admin/ai/usage`): ai-service owns `admin/ai/usage/:payerType/:payerId` and everything under the gate.
Advisory agreement (plan 91, 1.8-91, step 5): table `ai_advisory_agreement_daily` (day of hand-in × template × model × prompt; `requested`,
`rated`, suggested × chosen; no userId), queue `analytics-service.ai-advisory-agreement` (`advisory_requested` + every
`attempt.completed`; only self-ratings with `advisoryRequested` are written; `processed_events` key `ai-advisory-agreement-daily`).
`GET admin/ai/advisory-agreement?from=&to=` (level `support`; exact nginx `location =` in both configs) → `{ from, to, totals,
templates[] { …counts, models[] { modelId, confirmed, agreed, agreementRate, matrix } } }`; `unconfirmed` = requested − rated. The newest
days over-state unconfirmed (learners have not rated yet). Nothing goes into `ai_draft_quality_daily` (the gate).

### 10. API Gateway (nginx — exists)
Request routing, rate limiting, CORS, SSL termination.
Configs in `infrastructure/nginx`: `nginx.dev.conf` (mounted by dev compose) is the reference, `nginx.prod.conf` (mounted by prod
compose) must route the same. After adding a controller or a `location` run
`node --experimental-strip-types infrastructure/scripts/check-gateway-routes.mts` (plan 91, 1.8-87): it compares the configs (service,
read timeout, body size, regex order), checks that every public controller route reaches its own service, and refuses any `location`
under `/api/v1/internal` — internal routes are never exposed (1.8-188: analytics `internal/events`, now behind `x-internal-token`).
The event archive (`analytics_db.event_archive`) drops links, codes and invitation tokens before writing (`archivedPayload`, 1.8-189); a new
event carrying such a secret adds its field there.
Rate limits (plan 91, OQ-140): `api_limit` counts by session (tail of the access token's signature, unverified — a key only; no token →
the address), prod 20 r/s burst 50; `ip_limit` caps the address, prod 100 r/s burst 200; both are set once at server level.
`/api/v1/auth` has its own `auth_limit` by address only. A refusal is 503. Changing a zone's key needs an nginx **restart**: a reload is
rejected (`[emerg]` in the log) and the old config stays.

### 11. API Docs Service (static + nginx)
Aggregated Swagger UI for all microservices via multi-spec dropdown.
Reads OpenAPI JSON from each service and displays them in a unified UI.

### 12. AI Service (NestJS)
The only path from the platform to an LLM (plan 77, umbrella plan 48). Registry of providers,
models and prices; adapters `anthropic`, `openai` / `openai_compatible` / `azure_openai`, `google`
and `fake` (dev/tests); agent → model bindings with a fallback and a per-model circuit breaker;
access gate (payer policy, regions, entitlements, quotas); call ledger with cost in credits.
Agents call the gateway, never a provider directly. Provider keys live only here
(`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `AZURE_OPENAI_API_KEY`, `AZURE_SPEECH_KEY`; the registry
names the variable per provider).
Agent `review_draft` (plan 79): consumes `exercise.attempt.routed_for_review`, reads the submission
beside its key from exercise-engine (`GET /api/v1/internal/attempts/:id/ai-review-subject`) and the
school's explanation language from organization-service, calls the gateway with the school as payer
(surface `review_queue`) and writes the draft back (`PUT /api/v1/internal/attempts/:id/ai-draft`).
Speech (plan 82): a separate port `SpeechAssessor` (audio + reference + language → words with timings,
optional pronunciation scores), priced per hour of audio (`audio_per_hour`, `ai_calls.audio_ms`). Adapters
`whisper_local` (sidecar `infrastructure/whisper`, NB-Whisper via faster-whisper, :8001, no key), `azure_speech`
(Pronunciation Assessment, `nb-NO`; REST up to 30 s, Speech SDK beyond; `AZURE_SPEECH_KEY`) and `fake`.
Capabilities `voice_review` and `voice_review_pronunciation` consume `exercise.attempt.routed_for_review` for
`read_aloud` (mode `read`), read WAV `speech` variants from media-service and PUT `reading.prompts[]` back; the
verdict is computed by exercise-engine from the transcript, not by ai-service. Keys `ai.voice_review`,
`ai.voice_review_pronunciation`.
Empty hearing (plan 91, 1.8-79): a plain recognition (no pronunciation assessment asked) that hears no word in an audible
take (`heardNothingInVoice`, `recording-level`) is refused by the router as a billed `invalid_response`, retryable — the
fallback is asked, else the call fails (the review gives up, never "0 % read"). The whisper sidecar decodes an empty
window again phrase by phrase (VAD, 250 ms pauses); since plan 104, К2 also any stretch of voice ≥ 1.5 s left without a word in a
recording that was otherwise heard (`fill_gaps` — a long recording loses whole windows). `voice_review` falls back to Azure. Shadow run: `POST /api/v1/admin/ai/evals/voice_review/run { modelId, pronunciation? }`.
Model comparison (plan 79, step 1.6): `POST /api/v1/admin/ai/evals/review_draft/run { modelId, promptVersion? }`
reruns teachers' settled drafts (exercise-engine `GET /api/v1/internal/ai-review-cases`) on a candidate
via `ModelCaller` (named model, no gate/fallback/breaker, surface `admin_eval`) and scores it against
what teachers kept and discarded; runs in `ai_eval_runs` (counts only, no text), compared at `GET …/runs`.
Student assistant (plan 83, key `ai.student_assist`, capability `student_assist@1`): a tool loop (≤ 4 rounds,
each round a separate gated/recorded call, surface `assistant_<kind>`) over read-only tools served by
content-service (`internal/assist/*`), exercise-engine (`internal/attempts/:id/assist-review`,
`assist-scope`) and scheduling-service (`internal/sessions/:id/assist`); the model never sees an answer key.
Payer by the server (`AssistPayerResolver`): the school pays only for an active enrolment of its active
student that organization-service's `assistantAllowed` lets through (school setting
`GET/PUT /api/v1/schools/:id/assistant-access`, modes `off` / `all_students` / `selected_groups` /
`selected_students`); anything else → the learner's own plan. Learner routes (`StudentGuard`, role `student`):
`GET ai/assist/availability`, `POST ai/assist/messages` (JSON, or SSE with `?stream=1` — events `delta`,
`reset`, `answer`, `refused`, `unavailable`; `X-Accel-Buffering: no`, no nginx change), `POST ai/assist/feedback`
(→ `ai.assist.feedback`, folded into `ai_assist_quality_daily`), `GET ai/usage/me?feature=`. Redis:
`ai:assist:rl:<userId>` (rate limit 20 / 10 min, `AI_ASSIST_RATE_LIMIT`, `AI_ASSIST_RATE_WINDOW_MS`).
Eval: `POST /api/v1/admin/ai/evals/student_assist/run { modelId, promptVersion? }` over the hand-written
`assist-set@1` (20 cases).
Pre-hand-in rehearsal "Проверить" (plan 84): `POST /api/v1/internal/precheck` (`x-internal-token`, synchronous, always 200)
`{ schoolId, userId, exerciseId, attemptId, subject, limits }` → `ok { feedback }` / `refused { reason, detail }`
(`unaskable`, `not_available`, `pool_empty`, `template_not_supported`, `exercise_limit`, `learner_limit`) /
`failed { errorCode }`. Agents `practice` (text, `practice@1`) and `practice_voice` (speech, one call per passage,
words only). Key `ai.practice`, surface `precheck`; `ai_calls.exercise_id` / `check_id`. Limits: school pool
(`payer_id`), per learner per UTC month in credits, per (learner, exercise) by distinct `check_id` (the engine
reads them from the school setting). Output is `AiFeedback` (`packages/contracts/src/dto/ai`). The rehearsal
creates no `attempt.completed` and touches no progress or SRS cards. Entry point in exercise-engine:
`POST /api/v1/exercises/:exerciseId/attempts/:attemptId/check` `{ draftAnswer }`, which takes the key first and
calls the model only when the key does not settle the answer.
Spent pool (plan 96, step 5): the gate's `quota_exhausted` carries the period's end, so `pool_empty` of `precheck`, `sentence-checks` and
the sound-session door answers `periodEnd` (ISO; absent when unknown); the engine passes it on (`check` → `ai.periodEnd`,
`sentence-check`, 422 `POOL_EMPTY { periodEnd }` of a session start) and the web hides «Проверить» until then.
Without a school (plan 91, step 1a.2): `schoolId: null` → payer `user` (the learner), and the ledger usage
(`PrismaPracticeUsageReader`) is counted under that payer; the engine sends its own limits (3 per exercise).
Grammar atoms (plan 85): `practice@2` and `review_draft@3` get the learner's atoms ∩ the course catalog and may return an
optional `atomRef` (`atomId` is not an enum — an unknown id becomes `null`); `review_draft@3` sends `atomRef` to the
engine only when the request carried a catalog. Catalog from content-service; any failure = empty catalog.
Sound explanations (plan 86, step 9.2): `pronunciation_explain@2` (also `voice_review_explain`, same prompts) adds
content-service's articulation base (`internal/sound-atoms`, in the explanation language) to the inventory notes;
`commonError` only for ru/uk readers, `ukNote` only for uk; one `SoundExplainer` serves rehearsal, sentence drill and
hand-in; any failure = inventory notes only. The model not answering (off, unbound, failed) → the remark is the base's
«how to say it» in the learner's language (`explanationsFromBase`; an English base or none → the inventory's note); only the model's
answer counts as explained in a session.
Sound-level pronunciation (plan 88): Azure's Pronunciation Assessment times and scores each sound but leaves `nb-NO`
symbols empty; the sounds are named by the NB Uttale lexicon (Språkbanken, CC0, østnorsk; table `pronunciation_lexicon`,
`alignWord` fits Azure's sounds to a variant) — a word outside the lexicon or whose sounds do not count up is judged at word
level, no sound invented. Known lexicon faults are corrected as rows are read (`domain/lexicon-corrections.ts`, through
`LEXICON_OF_LANGUAGE`; the table keeps the source): the *tj* of *tjene* / *tjue* and their compounds, written `T J` by NB Uttale, is
read `KJ` (plan 99, §7.1; real t + j — *stafett-jentene*, *gytje-n* — stays). Reference clips `POST internal/reference-clips { language, word }` (`x-internal-token`; caller
media-service): the word in the carrier *Nå sier jeg … igjen.*, synthesized voice by voice and self-checked (heard back,
aligned, toneme by F0 against the lexicon, bounds 1.5 / 2.5); toneme-ambiguous homographs refused; platform pays (surface
`authoring`). Toneme check `POST internal/toneme-checks` (`x-internal-token`, not routed by the gateway; school's
`ai.practice`, else the learner's plan; surface `pronunciation_drill`): the learner's take of the carrier against the
reference's stored score, verdict on the raw score (`LEARNER_TONEME_BOUNDS` 0.5 / 3.5, `MIN_GAP_FROM_REFERENCE` 3) —
`like_reference` / `other_tone` (`atomRef` `nb:tone`) / `unsure` / `not_measured`, both melodies returned. Step 9.5 (OQ-2,
variant A): the voice's range in the carrier (p90 − p10 of voiced F0 on the carrier's words, the word left out, ≥ 10 points)
is measured for the take and the reference (`comparison.frameRange`, the reference's `tries[].frameRange`; a clip kept
before 9.5 is measured around its word) and each measured take is kept in `toneme_measurements` (one row per paid call, no
audio, no text but the word; a failed write is only logged). Nothing reads the range yet — thresholds on a normalised
scale wait for recordings of several speakers (plan 89 §4.1, OQ-30).
Reference words pre-check (plan 86, step 13.2c): `POST internal/reference-clips/check { language, words[] }` — the refusals a
reference clip makes before synthesis (`not_in_lexicon`, `tone_ambiguous` by all variants, …), one lexicon read, nothing billed;
content-service's `prisma/tools/sound-drill.ts` fails a drill word refused here.
Word clips (plan 86, step 4z.2): `POST internal/reference-clips/word { language, word, voice }` — the word alone by the voice
asked for (`reference_synthesis`), heard back by `reference_check` (kept at accuracy ≥ 60 on that word), no carrier and no
toneme check; platform pays (surface `authoring`); always 200 `ok { clip { wav, audioMs, voice, accuracy } }` / `rejected`
/ `refused { not_a_word | not_available }` (a voice not bound = `not_available`) / `failed`. Caller: media-service.
Pronunciation session door (plan 86, step 14.1): `POST internal/sound-sessions/admit { userId, schoolId, resume? }`
(`x-internal-token`, always 200) — gate (`practice_voice` under `ai.practice`), then the learner's sessions per UTC day
(`AI_SOUND_SESSION_DAILY_LIMIT` 3, Redis `ai:sound-session:day:`) → `admitted { budget { payer, metered, remainingCredits,
estimatedCredits, periodEnd } }` / `refused { session_limit | not_available | pool_empty }`. `sentence-checks` and
`toneme-checks` take an optional `sessionId`: surface `pronunciation_session`, the session's take cap
(`AI_SOUND_SESSION_TAKE_LIMIT` 40, `ai:sound-session:takes:`) instead of the sentence's daily tries. `budget.estimatedCredits`
= `AI_SOUND_SESSION_ESTIMATED_CREDITS` (35, step 14.2 ledger). `sentence-checks` `explain: false` measures without
`pronunciation_explain` (a session's diagnostic); `toneme-checks` takes an optional `exerciseId` for the ledger.
Session verdict (plan 86, step 13.3): `internal/sentence-checks` takes an optional `target { atomId, words, context:
'word'|'fluent', explained[] }` and answers `target { measured, reason?, passed, weakest { key, … }, explained }` — our
verdict by the native thresholds on the target words only; a miss whose `key` is already in `explained` is not sent to the
model again. Refusals before any call: `target_not_scored` (the toneme stays with `toneme-checks`), `target_not_in_sentence`.
Pronunciation analysis (plan 86, steps 4–5c, 9): `prosody_markup` (`ai.authoring`, prompt `@1`) marks a phrase's prosody
layer via `internal/prosody/phrase-marks`; `internal/prosody/word-stresses` (lexicon + spaCy, Redis 7 days) returns word
stresses and per-word `sounds`. The sound atoms `nb:<family>` / `nb:tone` are the analysis vocabulary; `pronunciation_explain@2`
explains a mistake with the articulation base from content-service. Pitch (F0) and sex-of-voice handling run in the
`whisper` sidecar (`infrastructure/whisper`).
Platform admin (plan 90, phase 3): `PUT admin/ai/payer-policies/:payerType/:payerId` requires `reason` (≤ 500) and writes
`admin_audit` in `ai_db` (`recordAdminAction(tx, entry)`, same transaction; action `payer_policy.changed`, targetType
`workspace` / `user`, `before` absent when no policy existed — the default was "on, any region") and the event
`admin.action.performed` on `ai.events` through the outbox (envelope as subscription's). Other admin changes join the journal
in phase 7 (see below). `GET admin/ai/usage/:payerType/:payerId` (level `support`) → per AI key
(`AI_FEATURE_KEYS` in `domain/entitlement.ts` — mirrors subscription's seven `ai.*` keys, add a key in both places):
`feature`, `enabled`, `used`, `total`, `periodEnd`, `limits`, plus the effective `policy`. The spend is the learner
`ai/usage/me` calculation (`FeatureUsage`: max(call ledger, gate counter), the counter is never created); `enabled` is
the tariff only, `policy.aiEnabled: false` overrides it; an unknown payer = free plan of its audience; tariff or
ledger unreadable → 503.
School not active (plan 90, phase 5, step 6): projection `payer_workspace_status` fed by `school.*` (no row = `active`;
`SchoolStatusConsumer`, queue `ai-service.school-status`; a stale event never overwrites a newer one). A workspace payer that
is not `active` → refusal `school_not_active` before policy and tariff (`AccessGate`); unreadable status → `gate_unavailable`
(fail closed). `AssistPayerResolver` then falls back to the learner's own plan; precheck and the sound-session door answer
`not_available`.
Agent models and platform spend (plan 90, phase 7, part 1): `PUT admin/ai/bindings/:capability` (`super`) requires `reason`
(≤ 500) and, in the same transaction, writes `admin_audit` (action `binding.changed`, targetType `capability`, `before` /
`after` = settings + `version`, `before` absent on create, read inside the transaction) and `admin.action.performed` through
the outbox; `expectedVersion` → 409, an unfit model → 422 with the reasons. `GET admin/ai/spend?from=&to=` (level `support`;
UTC days `YYYY-MM-DD`, both ends inclusive, default last 30 days, > 366 or `from > to` → 400; module `registry`,
`PrismaSpendReader` — one `$queryRaw` over `ai_calls` grouped by day, model, capability; domain `platform-spend.ts`) →
`totals { costByCurrency, calls, failed, unpricedCalls }`, `models[]` (provider, model — `null` if gone from the registry —
`boundTo[]`, calls, failed, `fallbackCalls`, `unpricedCalls`, tokens in / out / cache, `audioMs`, `characters`,
`costByCurrency`, `byCapability[]`), `daily[]` (every day, zeros included). Money is a string with six decimals from
`cost_micros`, never a float; a call without a price counts in `unpricedCalls` and adds no cost; calls without a model (gate
refusals) are not counted; a bound model with no calls is a zero row. Spend is read from `ai_calls`, not from analytics
`ai_usage_daily` (no `audio_ms`, `characters` or money there).
Route log and the payer (plan 96, step 2; П-14, П-20): each `ai_calls.attempts[]` entry of a called model carries
`latencyMs` and `errorMessage` (provider's or the schema check's, ≤ 200 chars, never the request's text); an answer that came
back — kept or refused (cut at the output limit) — adds `usage`, `costMicros` and `currency` at that model's price; a failure
with no answer (timeout, 503) carries neither; a skipped model has `latencyMs: null`. The payer pays for an answer that served
only: a call whose every model failed is written with `usage: null` and cost 0 — the refused answer's price is the platform's
loss, on its attempt. Rows before plan 96 carry only `role`, `modelId`, `outcome`, `reason`.
Platform loss in `admin/ai/spend` (plan 96, step 3): every usage block (`totals`, each model, each `byCapability`) has
`lost { attempts, billed, unpriced, cost[] }` — failed attempts (`outcome: 'error'`) of calls of any outcome, counted on the
attempt's own model (a primary that failed before its fallback answered; a model with losses only is listed with zero calls),
by the call's day and capability. `billed` = an answer came back and was refused (the attempt has `costMicros`), `unpriced` =
billed with no price; money is never in `cost` and never in `daily`. Read by a second `$queryRaw` over
`jsonb_array_elements(attempts)` (`ISpendReader.lostAttempts`).
Providers, breakers, model test (plan 90, phase 7, part 2): `PUT admin/ai/providers/:id { enabled, reason }` and
`PUT admin/ai/models/:id/status { status, reason }` (`super`, reason ≤ 500, same value → 200 without a write or journal row;
port `IRegistryWriter`, row under `FOR UPDATE`); journal `provider.toggled` / `model.status_changed` (targetType `provider` /
`model`, targetId = row uuid) + outbox event. Enabling a provider without a key → 422 with `missing`; the answer carries
`strandedCapabilities[]` (enabled bindings left with no serving model; the breaker is not counted). `GET admin/ai/breakers`
(`support`) → `{ settings, storeAvailable, items[] }` per registry model (`state` open / closed / `unknown`, `reopensInMs`,
`recentFailures`, `bindings[]`), open first; `POST admin/ai/breakers/:modelId/reset { reason }` (`admin`, journal
`breaker.reset`; a clean breaker → `changed: false`; Redis down or `unknown` → 503 `breaker_store_unavailable`). The admin port
`IBreakerInspector` is separate from the router's fail-open `ICircuitBreaker`: an unreadable store is `unknown`, never
"closed". `POST admin/ai/models/:id/test { reason? }` (`admin`; speech / tts → 422) writes `model.tested` (`after { outcome,
errorCode, latencyMs, callId, providerCode, providerModelId }`; no reason = `''` in `admin_audit`, `null` in the event); a
journal failure never takes the answer away (the call is already made and paid) — logged only. Eval runs and runs list: see
the evals above. Gateway `location`s for these are covered by `/api/v1/admin/ai`, except the two analytics routes below.
Pronunciation trainer (plan 95): `internal/reference-clips/word` takes `checkTone` (step 1) — the clip's toneme is measured by F0
and checked against the lexicon for both tonemes; a mismatch is `rejected` (`tone_mismatch` / `tone_unsure` / `not_measured` /
`not_aligned`), `not_in_lexicon` / `tone_ambiguous` are refused before synthesis. `clip.sounds` carry `startMs` / `durationMs`
on the WAV before the trim. `internal/pronunciation/passage-words { language, text }` (step 4) → the passage's words with the
function words marked (same tagger and lexicon as the review). Named sounds of a result (`namedSoundsOf`, one place for
«Сказать», rehearsal and hand-in review) carry `startMs` / `durationMs` (`AiFeedbackPhoneme`, step 3).
Take trim (step 13а, `providers/domain/take-trim.ts`): `sentence-checks` cuts a trainer take to its voice before Azure. Not
media's `trimSilence` (a phone take's room noise is near −50 dB): 20 ms frames over the take's own floor
(`floor + max(8 dB, 0.35 · contrast)`), voice = a run of ≥ 60 ms (a «stop» click is not voice), margin 150 ms before and
250 ms after. Every time Azure answers is moved back by `leadMs` (`shiftSpeechResult`) so it matches the media peaks of the
whole recording; `audioMs` stays the full take. Less than 200 ms of voice → `refused` `no_speech`, Azure is not called and
the limit is still spent. Applies to every `sentence-checks` (trainer and session takes), not to the hand-in review.
Take envelope (plan 91, 1.8-107, 1.8-121): every `sentence-checks` `ok` carries `envelope { stepMs: 10, levels[] }` — the RMS
of each 10 ms frame of the whole take (before the trim, the axis of the shifted times), loudest = 1; null when not 16-bit PCM or
over 1 500 frames (`providers/domain/take-envelope.ts`). The engine passes it on as `envelope` of a session's take answer
(null for a toneme take); the clients draw the step's word from it instead of media's 100 peaks (those stay the fallback).
Toneme syllables (plan 91, П-25; OQ-144 (в)): `toneme-checks` `ok` also carries `syllables { labels, reference, learner }` — two arrows
`up` / `down` / `level` per take (`pronunciation/domain/toneme-syllables.ts`). 1.8-120: the first = the change inside the stressed vowel
(Azure's timing of the take, the stored `stressedVowel` of the reference; < 1 semitone = level, < 3 voiced frames → `null`); the second = the
step to the next syllable from each take's toneme score (`onset − post`): down past `LEANING_AT` (2, the verdict's own line), up at ≤ −1, else
level — the reference's from its stored score. A learner's value within `SYLLABLE_SAME_WITHIN` (1.5 semitones) of the reference's gets the
reference's arrow; not measured → `null`. Labels split by spelling, `null` when the vowel groups do not match the sounds' syllables. The
verdict is unchanged. The engine passes `syllables` beside `melody` (kept for older apps); the clients draw the arrows, not the curves.
Toneme window (plan 91, 1.8-122): a post-tonic vowel with no voiced frame (a reduced *e* said as a syllabic *l*, *onkel*) is read over its
whole syllable — to the next syllabic sound or the word's end, +30 ms (`TonemeWindow.postFallback`); a score with |score| ≥ `MAX_TONEME_SCORE`
(10) is the tracker's octave error → not measured (a reference is then not kept). A reference kept before the sidecar's octave fix (plan 88,
step 9.4) can carry one: `onkel` on dev was remade 07.12.
Second hearing of a toneme take (plan 91, OQ-151 (в), 1.8-151): under the carrier Azure lays the word's sounds over another word of as
many sounds, so below `TRUSTED_TAKE_WORD_ACCURACY` (75) a take is judged only when NB-Whisper (port `IWordHearing`, the whisper sidecar,
env `WORD_HEARING_URL` / `WORD_HEARING_MODEL`, free, no ledger row; asked beside the Azure call) wrote the word down — `heardWord`
forgives the recogniser's look-alikes (`nb`: y ~ i) and doubled letters; else `unheard { word_not_heard }`. A hearing that fails leaves
the old floor (`MIN_TAKE_WORD_ACCURACY` 20).
Sound families `l` and `h` (plan 91, pronunciation phase 5, F5; `nb-sounds.data.ts`, NoFAbet `L` / `H`): judged on a word said alone only
(`assess.word` 80, `fluent: null` — not judged in a phrase), atoms `nb:l` / `nb:h`. Both thresholds come from synthesised voices; a
native speaker's recordings are to check them (plan 91-pronunciation, phase 7).
Advisory review (plan 91, 1.8-91, step 3): agent `review_advisory` (module `capabilities/review-advisory`; own pool → key
`ai.review_advisory`, in `AI_FEATURE_KEYS` and `ai/usage/me`; prompts `review_direct@3` with audience `self_study`, surface
`self_study_advisory`; seed binding `google/gemini-3.5-flash`). `AdvisoryRequestedConsumer` (queue `ai-service.review-advisory`,
prefetch 1) takes `exercise.attempt.advisory_requested`, reads the subject from the engine, calls the gateway with the learner as payer
and writes `PUT internal/attempts/:id/ai-advisory` (`ready` / `failed` / `refused`). No `processed_events` (not in `ai_db`): a repeat
gets `ADVISORY_EXISTS` from the engine and the model is not called. A gate refusal or a failure closes nothing — the learner keeps the
plain self-check.
Prompt `review_direct@3` (plan 104, К4) = `@2` + the learner's grammar atoms (`atomRef` on remarks) and the work's speech tasks; `review_direct` itself passes
neither, so for it `@3` is `@2`. Task rules, schema and reading are one module for text and speech: `capabilities/speech-tasks` — a change of wording there
changes `speech_review` too, so it needs a new version of both.
Live speech, two hearings (plan 104, К2; module `capabilities/speech-review`): `LiveSpeechHearing.hear(context,
language, wav)` has a take of a monologue or dialogue heard at once by `speech_review_hearing` (NB-Whisper, the whole take: cut close it makes up endings)
and `speech_review_second_hearing` (Azure, plain recognition, `trimTake`, times put back). Both are sold under `ai.review_advisory` (`SOLD_UNDER`) and must
have **no fallback** and different models (`same_recognizer` → `failed`). Neither gets the example or the situation: `SpeechRequest.referenceText` may be
`null` (then `pronunciation` is `invalid_request`). `compareHearings` (pure): words in order, ≤ 500 ms apart, compounds written apart joined; a word is
`agreed` or not, `text` is Azure's where they differ, `marked` is the model's form `{first | second}`; share = agreed / the longer hearing, below
`MADE_OUT_SHARE` (0.40, working value) → `unclear`. No voice or a click → `unclear` with nobody asked; no word heard by one of them → `unclear`, not a
failure; both agents pass the gate before the paid one is called; busy (`overloaded` / `rate_limited` / `unavailable` / open breaker) → asked again after
3 / 5 / 10 / 15 / 30 s; one hearing alone is `failed`. Speech models take 190 s (`maxAudioSeconds`; was 120). Fixture of the 27 measured takes:
`two-hearings.fixture.ts`. Live check: `infrastructure/scripts/plan-104-hearing-live.mjs` (free without `PAID=1`).
Live speech, the review (plan 104, К3): agent `speech_review` (own binding `google/gemini-3.5-flash`, no fallback, prompt `speech_review@3`, sold under
`ai.review_advisory`). `SpeechReviewConsumer` (queue `ai-service.speech-review`, prefetch 1) takes `exercise.attempt.advisory_requested` of `read_aloud` only;
`AdvisoryRequestedConsumer` passes `read_aloud` over (shared base `AdvisoryQueueConsumer`, writer `AdvisoryWriter`). Order: subject → gate (`admits`, before
anything is paid) → recordings (`fetchRecordings`; `recording_missing` / `recording_not_ready` → `failed`) → every take heard one by one (the first refusal or
failure settles the whole record) → one model call about all answers made out → `PUT …/ai-advisory`. No answer made out → `ready` with `verdict: null`, the model is
not asked. A task of the whole work is marked only when every answer was heard. A busy model is waited for (3–30 s), an unusable answer is asked for once more.
Aspects `grammar` / `order` / `lexis` / `register` — never spelling, pronunciation or pace. `ruleOnRemark` (`domain/remark-filter.ts`) holds the rule the prompt only
asks for: a remark is kept only on words both recognizers heard (`contested`, `not_in_answer`), not when the correction sounds the same (*og* / *å*, *-tion-* / *-sjon-*, a compound
written apart: `sounds_the_same`; add a language's look-alikes there), and not without a correction (`no_correction` — such a remark was words both
recognizers misheard alike). Nothing in the code reads a `reason` or the `summary`: that they name no error outside `items` is held by the prompt alone. The log carries counts, never the learner's words. `ready` remarks carry `atomRef` when the
course has a catalogue. `refused` carries `availableAt` (the gate's `periodEnd`), for the text agent too. Live: `infrastructure/scripts/plan-104-speech-live.mts`
(free: a tone, no model is asked); the prompt on known transcripts — `plan-104-review-live.mjs` (free without `PAID=1`, 10 calls, ≈ 60 credits with it). Change of wording =
a new prompt version, and the seven correct texts are run again (bar: at most one false remark in all seven).
Explanation language (OPEN-QUESTIONS П-10; plan 97, Р5): every agent explains in the school's `defaultExplanationLanguage`, else
the learner's `explanationLanguage`, else their `uiLocale` (both from one read of user-profile `internal/profiles/:userId`; port
`ILearnerLanguageReader.explanationLanguage`; an older profile without the field → `uiLocale`), else its own default — one
`ExplanationLanguage` (`capabilities/application/explanation-language.ts`), also used by the assistant and the direct review.
Rule — a new model with thinking (plan 91, W9): before it is bound to an agent that explains (`pronunciation_explain`, `voice_review_explain`,
`review_draft`, `student_assist`), set its `features.thinkingReserve` on purpose — unset means a 2048-token ceiling on thinking, paid as output. Measured
on `gemini-3.5-flash` (10 sounds × 2048 / 1024 / 512 / 0, one sound per request, no articulation base): 2048, 1024 and 512 all spend 0 thinking tokens,
≈ 685 tokens per call (≈ 2.5–4 credits in the ledger). Thinking depends on the request, though: with the base and two sounds (prompt 1229) 2048 still spent 0,
yet a live call (one sound, base in the prompt, 12.12) wrote ≈ 1000 thinking tokens — so a plain run understates it, and the budget for a heavy request is
not measured yet; `0` does **not** switch thinking off — the mapper then sends no `thinkingConfig` and the model thinks by itself
(≈ 940 tokens, total ≈ 1600, the 12–13 credits seen before 1.8-48 capped it), so never use `0` on a thinking model to save money. Run `infrastructure/scripts/plan-91-explain-budget.mts` (`MODEL=<id>
BUDGETS=2048,512,0`, from `services/ai-service`, `GEMINI_API_KEY` in env; Google models only, `MAX_CALLS` per run, resumable) on ~10 weak sounds, read the
texts beside the cost (`totalTokenCount`, not `thoughtsTokenCount`) and keep the smaller budget only where the explanations do not lose quality. Record the
figures in the plan's cost notes (Q2 / OQ-117). A free-tier key allows 20 requests a day per model — use a paid key for a full run. Other providers: the
admin eval (`admin/ai/evals`) instead.
Follows Clean Architecture.
Port: `3010`. Database: `ai_db`. Exchange: `ai.events` (`ai.call.completed`, folded by
analytics-service into `ai_usage_daily`). Redis DB `6`, key prefix `ai:`.
Gateway routes: `/api/v1/ai/*`, `/api/v1/admin/ai/*` (`platform_admin`).

Dictionary words (plan 106, К3): `sentence-checks` takes `wordCheck { perLearnerMonthlyCredits }` → surface `word_check` and refusal `learner_limit { periodEnd }` (before a daily try is
counted); the learner's monthly credits at a school are now counted over `precheck` + `word_check` together (`LEARNER_CAPPED_SURFACES`). `POST internal/word-checks/access`
(`x-internal-token`, always 200) → `available { languages }` / `refused { not_available | pool_empty | learner_limit, periodEnd? }` / `failed { gate_unavailable }`.

### 13. Subscription Service (NestJS)
Plans, subscriptions and feature keys for every payer (plan 78, umbrella plan 48). Entitlements are
data, not code: a plan is a set of versioned rows (`plans` → immutable `plan_versions` →
`plan_features`), a subscription points at a plan version, so editing a plan never silently changes
existing subscribers. Payer (`BillingAccount`) is a `workspace` (school, SOLO included) or a `user`
(self-study student). Feature keys (`ai.review_draft`, `ai.review_direct`, `ai.student_assist`,
`ai.practice`, `ai.authoring`; later `scheduling`, `payments`) live in a code catalog with their limit
kind; monthly AI credits per key. Manual grants add a key/credits on top of the plan for a period.
No payment yet — `platform_admin` assigns plans; billing is a separate future plan.
Entitlements resolution: open subscription → its plan version; none → free plan of the audience
(`free_workspace` / `free_individual`); active grants on top. Snapshot `version` = account revision.
Consumes `school.created` and `auth.user.registered` (students) → account + free subscription.
Publishes full snapshots `subscription.entitlements.changed` via an outbox; a refresh job (every 60 s)
expires subscriptions and republishes when time changes rights (`validUntil`). ai-service projects
the snapshots into `ai_payer_entitlements` and reads through the internal API on a miss.
UI reads `GET /api/v1/subscriptions/me[?workspaceId=]` and only hides buttons (`useCan()` in web);
the services enforce.
Follows Clean Architecture.
Port: `3011`. Database: `subscriptions_db`. Exchange: `subscription.events`. No Redis.
Internal: `GET /api/v1/internal/entitlements?type=&id=` (`x-internal-token`, not exposed by gateway).
Gateway routes: `/api/v1/subscriptions/*`, `/api/v1/admin/subscriptions/*` (`platform_admin`).
Platform admin (plan 90, phase 1): every `admin/*` route is guarded by `AdminLevelGuard` + `@RequireAdminLevel` (reads
`support`; PUT subscription, grants, revoke, DELETE subscription — `admin`; plan catalog create/patch/versions/archive —
`super`); a route without a level admits only `super`; `platform_admin` token without `admin_level` → 403
`ADMIN_LEVEL_REQUIRED`. Actor via `@CurrentAdmin()`.
Journal: table `admin_audit` in `subscriptions_db` (`actor_id`, `actor_level`, `reason` NOT NULL, `before` / `after` jsonb)
written by `recordAdminAction(tx, entry)` in the same transaction as the change, plus the outbox row (outbox is plain rows).
`reason` (non-empty, ≤ 500) is required on PUT subscription, POST grants (it is the grant's reason), POST grants/:id/revoke,
POST plans, PATCH plans/:code, POST plans/:code/versions, POST plans/:code/archive; DELETE subscription takes `?reason=`.
Actions: `subscription.assigned` / `subscription.canceled` / `grant.issued` / `grant.revoked` (targetType `workspace` /
`user`, targetId = schoolId / userId) and `plan.created` / `plan.renamed` / `plan.revised` / `plan.archived` (targetType
`plan`). Admin events use envelope `eventVersion: '1.0'`, `source: 'subscription-service'` (auth's envelope is numeric
`version` — readers must accept both).
Optimistic lock (plan 90, live check): `GET admin/subscriptions/accounts/:type/:externalId` (and `history`) answer
`account.revision` (`billing_accounts.revision`; grows with every subscription / grant change, refresh job and migration
included; a payer never seen = 0). PUT subscription, POST grants, POST grants/:id/revoke take an optional
`expectedRevision` in the body, DELETE subscription as `&expectedRevision=`; a mismatch → 409 `account_changed`
(`details { expectedRevision, revision }`), nothing written; omitted = no check. The panel always sends it.
Batch read: `POST admin/subscriptions/accounts/lookup { type, ids[] }` (1–200 UUIDs, duplicates answered once) →
`{ items }` in request order; unknown id → `hasAccount: false` on the free plan, never 404. Rule as in entitlements:
no account / no open subscription / expired → free plan of the audience.
Switching a key off (plan 90, phase 3, step 1): a grant has `enabled` (default `true`); `enabled: false` is a switching-off
grant — no credits, no limits (else 422) — and is applied last, so it turns the key off over the plan and over any
switching-on grants, whatever the row order; revoking it brings the plan back. `grant.issued` carries `after.enabled`;
`/subscriptions/me` lists in `grants` only the grants that give a key (an off key is `enabled: false` in `features`);
`validUntil` counts its end; the entitlements event is unchanged. The payer policy `aiEnabled: false` stays the
"all AI of the school" switch.
Student seats (plan 90, phase 4, steps 1–2): feature key `seats.students` (kind `seats`, no credits, `limitNames: ['max']`,
`requiredLimits` — `max` is required on an enabled plan row; audience `workspace` only, a plan or grant for a learner → 422
`feature_not_for_audience`). Only students; no `seats.teachers`. Plan 96: `tutor_pro` v3 carries `school.review_ai_policy` (a tutor may switch on `ai_then_teacher` / `ai_with_sampling`; `free_workspace` still cannot — only by grant); design partners get `tutor_pro` from the panel.
Seed (plan versions v2): `free_workspace` 5, `tutor_pro` 30,
`school` 100. Subscribers of older versions have no limit ("existing ones untouched"). A grant with `limits.max` only raises
the plan's limit; a grant on a plan without a limit does nothing; a switching-off grant on `seats.students` → 422
`grant_disable_not_applicable`. `studentSeatLimit()` / `resolveStudentSeatLimit()` (`entitlements.ts`) is the one rule for the
snapshot and for `accounts/lookup`, which answers `seats: { max } | null`. Organization projects the limit from the snapshot.
`SEED_REVISE=1` turns a drifted seed plan into a new version (no `admin_audit` row, `created_by = seed`).
Individual plans for the launch (plan 91, step 1a.1; `prisma/seed-data/plans.json`, pinned by `plans/domain/seed-plans.spec.ts`):
`free_individual` — `ai.practice` 150, `ai.student_assist` 20, the rest off; `student_plus` — `ai.practice` 6 000,
`ai.student_assist` 1 500, `ai.voice_review` 200, `ai.voice_review_pronunciation` 5 000 (≈ 5 h of audio). `ai.review_direct` is off
on every plan until a template passes the review gate (plan 90 Q6, OQ-64). A running database gets them with `SEED_REVISE=1`.
Dashboard stats: `GET admin/subscriptions/stats?withinDays=7` (level `support`, `withinDays` 1–90) → `plans[]` (every plan,
archived too: `subscribers`, `trial`, `byVersion` — a version below `currentVersion` is a subscriber not moved),
`payers.workspace|user { accounts, withSubscription, withoutSubscription }` (a payer without an account is on the free
plan and unknown here, so not counted), `endingSoon.grants` (with `enabled`, scheduled ones too) and
`endingSoon.subscriptions` (up to 100 each, `truncated`).
School closed (plan 90, phase 5, step 5): `PayerCreatedConsumer` also takes `school.closed` (workspace payers only). An open
subscription is cancelled by the same command as `DELETE`, journal `subscription.canceled` with `actor_id = 'system'` and
`reason = 'school closed'` (the event omits `actorLevel`); every live grant (running or scheduled) is revoked the same way
(`grant.revoked`, `system`, `school closed`, one row each; plan 90 live check, step 6). `school.restored` / `school.purged` do
nothing — restoring a school brings back neither its tariff nor its grants; an admin assigns them.
Moving subscribers to a plan's current version (plan 90, phase 8, step 6): `POST admin/subscriptions/plans/:code/migrate
{ toVersion, fromVersions?, dryRun, reason }` (`super`; `toVersion` must be the current one, else 422
`migration_target_not_current`; archived plan → 422 `plan_archived`; bad sources → 422 `invalid_source_versions`).
`dryRun: true` → `{ dryRun, total, sources[{ version, subscribers, changes[] }] }` (`changes` from `plans/domain/plan-diff.ts`:
`added` / `removed` / `changed`; credits compared as numbers; no `reason` needed). A run → `{ dryRun: false, batchId, moved,
skipped, remaining }`, up to 200 accounts per call; the panel repeats the call, passing the first answer's `batchId`, until
`remaining` is 0 (`moved = 0` with `remaining > 0` means stop). Per account, its own transaction: the old row is closed
(`endedBy`), a new one opens on `toVersion` with the same `status`, `periodStart`, `periodEnd` (the start is the credit-month
anchor, so a move gives no fresh month), the account revision grows, a snapshot goes to the outbox; an account changed in
between (raced) is `skipped` and taken by the next call. Grants stay. Journal: one `admin_audit` row per account
(`subscription.migrated`, `before` / `after { planVersion }`, `batchId` in `after`; Q8). Seats below the taken ones: as in
phase 4, nobody is evicted.
Archiving the free plan of an audience is refused (422 `free_plan_not_archivable`): new accounts would open without a
subscription (`no_free_plan`).
Advisory key (plan 91, 1.8-91, step 2): `ai.review_advisory` (kind `ai_credits`, audience `individual` only — a workspace plan → 422
`feature_not_for_audience`). `student_plus` v4 carries it (1 500 credits), `free_individual` v4 has it off. A subscriber on v3 has no key
until moved by `plans/student_plus/migrate`.

### 14. Scheduling Service (NestJS)
Lessons, slots, review blocks, absences and exam marks for schools and tutors.
Database: `scheduling_db`
School lifecycle (plan 90, phase 5, step 8): `SchoolLifecycleConsumer` (queue `scheduling-service.school-lifecycle`).
`suspended` → nothing (Q14: short and reversible, the timetable stays under the banner; the queue's old binding is taken off
on start). `closed` → lessons from today in `scheduled` / `moved` become `cancelled` (note `School closed`), review blocks
from today are removed, a running series is cut at yesterday; `restored` brings none back. `purged` → everything the school
has in scheduling is deleted, exam marks included (Q12: deleted, not anonymised; analytics holds no copy). New records in a non-active school → 409 `SCHOOL_NOT_ACTIVE` (creating a slot, replacing
slots, creating a lesson, booking a review block), checked through `OrgServiceHttpClient.assertSchoolActive`
(`internal/schools/:id/status`, fail open). Editing existing rows is not gated.

### 15. Operations Service (NestJS)
Platform operations about a user as a data subject (plan 96): the learner's data export (GDPR art. 15 / 20), the erasure ledger and other services' job reports. It never runs another service's jobs — only collects and shows.
Follows Clean Architecture. Port `3012`. Database: `operations_db`. Exchange: `operations.events` (outbox). No Redis.
Data export (step 15, module `data-export`): `POST api/v1/me/data-export` (any signed-in user) → 202 request `pending`; at most
once per `DATA_EXPORT_MIN_INTERVAL_DAYS` (30) from the last user request that did not fail (a running one included; support's
`admin` ones do not count) → 429 `EXPORT_RATE_LIMITED { nextAllowedAt }`; per-user advisory lock. `GET api/v1/me/data-export` →
`{ latest, nextAllowedAt }`. `GET …/:id/download` and `GET …/:id/files/:assetId` → `{ url, expiresAt }` signed for one hour on every
call (media playback) — the caller's own request, `ready` and before `expiresAt`, a file only if the archive lists it; else 404
`EXPORT_NOT_FOUND` / 409 `EXPORT_NOT_READY` / 410 `EXPORT_EXPIRED` / 410 `FILE_GONE`. Collector (`DataExportWorker`, poll
`DATA_EXPORT_POLL_INTERVAL_MS` 5 s, `claimNext` with `FOR UPDATE SKIP LOCKED`, one at a time): auth's section first (its
`account[0].email` goes to notification and organization as `?email=`), the other eleven at once; each section two tries of
`DATA_EXPORT_SECTION_TIMEOUT_MS` (30 s); one missing → `failed { reason: sections_missing, services }`, no partial archive. Zip
(own writer on `node:zlib`, no dependency): `README.md`, `data/<service>.json` as answered, `files.json` (one link per asset,
first section wins) with links `<DATA_EXPORT_LINK_BASE_URL>/api/security/data-export/<id>/files/<assetId>` (the web BFF,
step 19). Stored in media (`data_export`), then `ready` + `expiresAt` (+7 days) and `ops.data_export.ready` through the outbox in
one transaction. `auth.user.deleted` (queue `operations-service.auth.user-deleted`) deletes the user's requests; a collector
finishing after that discards its archive. Upkeep hourly: `ready` past `expiresAt` → `expired`, `collecting` > 15 min →
`failed { interrupted }`, rows > 90 days deleted. Env: the twelve `*_SERVICE_URL` (auth `:5062` dev / `:5000` prod).
Gateway: `location /api/v1/me/data-export` (longer than content's `/api/v1/me`) and `/api/v1/operations/` in both configs.
Reports (plan 96, steps 16–17): every service that handles `auth.user.deleted` publishes `ops.user.erased` (`userErasedPayload` from
`packages/contracts`; outcome `erased` / `nothing_to_erase`, zero counts dropped) on its own exchange, and each service's timed pass
publishes `ops.job.reported` through the shared `OpsJobReporter` (port `OPS_JOB_REPORTER`); operations binds both keys on every
exchange listed in contracts. Known passes are `OPS_JOBS` (18); a pass with no run within three expected periods is `silent`.
Admin reads (level `support`; gateway `location /api/v1/admin/operations`): `GET admin/operations/jobs` (silent first, then failed),
`…/jobs/:service/:job/runs` (keyset cursor, foreign cursor → 400), `GET admin/operations/erasures[/:userId]` (`?status=complete|overdue|…`;
`OPS_ERASURE_OVERDUE_HOURS`), `GET/POST admin/operations/exports` (POST — `super`; an off-schedule archive,
`trigger: admin`, not counted against the learner's 30 days). Support actions go to `admin.action.performed` (analytics journal `service=operations`).

## API Documentation Strategy

Each microservice exposes its own Swagger UI locally for development, plus JSON spec endpoint for aggregation.

### Per-service setup

- Swagger UI: `http://<service>:<port>/api/docs`
- OpenAPI JSON: `http://<service>:<port>/api/docs-json`
- NestJS: `@nestjs/swagger` with `DocumentBuilder`
- C# Auth Service: Swashbuckle on `/swagger/v1/swagger.json`

### Aggregated documentation

A dedicated `api-docs-service` (static HTML + nginx) hosts a single Swagger UI bundle configured with `urls` parameter pointing to each service's JSON spec. Users switch between services via dropdown.

- Accessed through API Gateway at `/api/docs`
- Each service registered in `docs-config.json`
- No merging of specs — each service keeps its own namespace

### Documentation conventions

All services must document:
- Every endpoint with `@ApiOperation`, `@ApiResponse`
- All DTOs with `@ApiProperty` including descriptions and examples
- Authentication via `@ApiBearerAuth`
- Tags grouped by feature (`@ApiTags`)
- Error response schemas

## Inter-Service Communication

- **Synchronous**: HTTP/gRPC for immediate responses
- **Asynchronous**: RabbitMQ events with idempotent consumers (via `processed_events` table)
- **Settling a delivery**: never call `channel.ack` / `channel.nack` directly — use `settleMessage(channel, msg, 'ack' | 'requeue' | 'drop', this.logger)`
  from `@ssz/contracts` (plan 91, 1.8-118): on a closed channel it logs instead of throwing out of the consume callback.

### Event naming convention

`<domain>.<entity>.<action>` — e.g., `user.registered`, `profile.created`, `school.member.added`

### Event payload convention

All events include: `eventId` (UUID), `eventType` (string), `timestamp` (ISO 8601), `payload` (domain data), `version` (schema version).

## Client Applications

- **Web (schools/tutors)**: Dashboard for content creation, student management, analytics
- **Web (students)**: Personal dashboard, lesson completion, statistics
- **Mobile (students)**: VoxOrd (React Native) — primary mobile learning interface

## Development Order

1. **Phase 1**: User Profile Service + Organization Service + API Docs Service
2. **Phase 2**: Content Service + Media Service
3. **Phase 3**: Exercise Engine + Learning Service
4. **Phase 4**: Notification Service + Analytics Service

## Shared Packages (planned)

- `@ssz-platform/shared-kernel` — base domain classes, Result type, common interfaces
- `@ssz-platform/events-contracts` — TypeScript interfaces for all RabbitMQ events
- `@ssz-platform/swagger-conventions` — shared Swagger decorators and error schemas

## Conventions

- CI (`.github/workflows/ci.yml`, plan 91, 4-2): on every PR and push to `dev` — build, typecheck and tests of every NestJS
  service, contracts tests, auth `dotnet test`, `check-gateway-routes.mts`, `check-compose-env.mts` (dummy values in
  `.github/ci/compose.env` — add a new required compose variable there). A new service joins the matrix. ESLint is report-only
  (OQ-178); install is `npm install`, not `npm ci`, until the lock files are in step (OQ-177).
- Code comments in English only
- Detailed command explanations in responses
- When context is ambiguous, share full file contents
- Prefer complete file rewrites over partial snippets
- Git Flow branching with PRs
- Each development step must be small enough to test and debug in isolation before moving to the next
- **User installs all dependencies manually to control versions — Claude Code must LIST required packages and their purpose, but must NOT run `npm install` / `yarn add` automatically. Wait for user confirmation that packages are installed before proceeding.**
- After each development step, stop and wait for the user to test and confirm before moving to the next step