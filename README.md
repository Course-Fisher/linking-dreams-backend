# Roles & Permissions

This project has **two separate, deliberately-decoupled role systems**. Mixing them up is the most common source of confusion (and of bugs like "admin gets a 500 trying to list org roles").

| | System role | Organization role |
|---|---|---|
| Lives on | `user.role` (Better Auth `admin` plugin) | `member.role` (Better Auth `organization` plugin) |
| Values | `admin` \| `instructor` \| `user` | `owner` \| `instructor-owner` \| `member` |
| Scope | Global, one per user | Per-organization, a user's role can differ between orgs (though in this app every user only ever belongs to one org) |
| Decorator | `@Roles([...])` | `@OrgRoles([...])` / `@MemberHasPermission(...)` |
| Checked by | `AuthorizationService` / `session.user.role` | `session.session.activeOrganizationId` + the member row in that org |

**Why two systems instead of one:** they're checked independently on purpose. `@Roles()` only ever looks at `user.role`; `@OrgRoles()`/`@MemberHasPermission()` only ever look at the org membership row. This means an org `owner` (e.g. an instructor who owns their own org) can never accidentally pass a `@Roles(['admin'])` check just because they're "an owner of something", system admin and org owner are unrelated facts about a user.

---

## 1. System role (`user.role`)

Set once, at signup, and almost never changes after that.

- **`user`**, default for everyone. Plain authenticated account (students/learners).
- **`instructor`**, set automatically during signup when the dashboard sends `accountType: "instructor"` in the signup payload (see `app.module.ts`'s `databaseHooks.user.create.before`). This dashboard's signup form is instructor-only, so every self-service signup becomes an instructor.
- **`admin`**, never self-service. Must be set manually (directly in the DB, or via `admin.createUser`/`setRole` from the Better Auth admin plugin). There is no signup flow that produces an admin.

Guard routes with it like this:

```ts
@Roles(['admin'])
@Get('dashboard')
adminDashboard() { ... }
```

Check it in code via `AuthorizationService`:

```ts
authorizationService.isAdmin(session)
authorizationService.isInstructor(session)
authorizationService.isStudent(session) // checks role === 'user'
```

### Ownership filtering (service-layer, not route-layer)

Instructors aren't gated by a decorator down at the resource level, an instructor can hit the same `GET /courses/:id` route an admin uses, but the **service layer** restricts which rows they can see/touch:

- `InstructorContextService.tryResolveInstructorId(session)`, resolves "which instructor owns the session's active organization", or `null` if the caller isn't in an instructor org.
- `CourseOwnershipService.validateCourseOwnership(courseId, session)`, `true` for admins always; for everyone else, only if they're the resolved instructor **and** they own that specific course.

This is the "orchestrator pattern" mentioned in `CLAUDE.md`: parent controllers (e.g. `CoursesController`) handle nested routes, and ownership is enforced inside the service, not via a route decorator.

---

## 2. Organization role (`member.role`)

Every admin and every instructor belongs to exactly one **organization** (`schema.organization` + `schema.member`):

- **Platform org** (`kind: 'platform'`), created once on boot (`OrganizationService.onApplicationBootstrap`). Every system `admin` is auto-added with org role **`owner`** (full CRUD, `ownerRole`).
- **Instructor org**, created **at signup** for every instructor account by `InstructorOrganizationHook` (`afterUserCreate` / `beforeSessionCreate`), with org role **`member`** (read-only). When the instructor's onboarding profile is later **approved**, `InstructorListener.handleProfileApproved` upgrades that same membership to **`instructor-owner`** (`instructorOwnerRole`).

So all three org roles are in active use:

| Org role | Who has it | Grants |
|---|---|---|
| `owner` | Platform admins | Full CRUD on every resource (`ownerRole`) |
| `instructor-owner` | Approved instructors, in their own org | CRUD on their courses/announcements; read/update on their students & transactions; read-only banners (`instructorOwnerRole`) |
| `member` | Instructors **before** approval (read-only holding state); reserved for future multi-person org members | Read-only across resources (`memberRole`) |

The upshot: an unapproved instructor is a read-only `member` and cannot create courses until their profile is approved and they become `instructor-owner`.

### Custom access control (`backend/src/config/auth.ts`)

The organization plugin's permissions are fully custom (not Better Auth's defaults). `statement` defines every resource + the actions on it; `ownerRole`/`memberRole` say which of those actions each org role actually has:

```ts
const statement = {
  courses: ['create', 'read', 'update', 'delete'],
  categories: [...], banners: [...], announcements: [...],
  transactions: [...], instructors: [...], students: [...], reviews: [...],
  organization: ['read', 'manage'],
  ac: ['create', 'read', 'update', 'delete'],   // see "ac" below
} as const;
```

- `ownerRole`, full CRUD on everything (platform admins).
- `instructorOwnerRole`, the role an **approved instructor** owns their org with: CRUD on `courses`, `announcements`, and `notifications`; `read`/`update` on `transactions`; `read`/`update`/`delete` on `reviews`; `read` on `students` and `banners`; `ac: ['read']`. Managing categories, other instructors, banners, and org settings stays platform-admin-only.
- `memberRole`, read-only on everything, plus `ac: ['read']`. Assigned to unapproved instructors (and reserved for future multi-person org members).

Guard org-scoped routes with `@MemberHasPermission`:

```ts
@Get('members')
@MemberHasPermission({ permissions: { organization: ['read'] } })
listMembers() { ... }
```

#### The `ac` resource, don't skip this one

`ac` is **not** a business resource, it's Better Auth's own meta-permission for managing *dynamic org roles themselves* (`dynamicAccessControl: { enabled: true }` in `app.module.ts`). Endpoints like `GET /organization/roles`, `POST /organization/roles`, etc. internally require `{ ac: ['read'] }` (or `create`/`update`/`delete`) on top of whatever `@MemberHasPermission` decorator is on the NestJS route.

Because our `statement`/`ownerRole`/`memberRole` are fully custom (we didn't extend Better Auth's defaults), **`ac` has to be declared explicitly** or every role, including `owner`, gets rejected with `"You are not allowed to list a role"`. This already bit us once; if you add more custom resources to `statement`, remember `ac` isn't optional, it's load-bearing for the whole dynamic-roles feature.

---

## 3. Signup → role, end to end

1. Dashboard signup form (`signup.tsx`) calls `authClient.signUp.email({ ..., accountType: "instructor" })`.
2. `accountType` is a real, persisted column (`user.account_type`) declared via Better Auth's `user.additionalFields`, it has to be a real column because Better Auth's `create.before` hook merge is additive-only and can't strip a field that was never persisted (see `app.module.ts`).
3. `databaseHooks.user.create.before` reads `accountType` and sets `role: 'instructor'` only when it's `"instructor"`, otherwise the column default (`'user'`) stands.
4. ⚠️ The Better Auth `admin` plugin installs its *own* `user.create.before` hook that stamps `role: defaultRole` ("user") on every new user. Ours has to run unconditionally on `accountType` (not guarded by "only if `role` is still empty") because by the time our hook runs, the admin plugin's hook may have already filled it in.
5. `databaseHooks.session.create.before` then sets `activeOrganizationId` on every new session by looking up the user's existing org membership.
6. On every signup, `user.signed_up` fires (NestJS event), which `NotificationsListener` uses to send a role-specific welcome notification to the new user, and a separate "New {role} signed up" notification to every admin.

---

## Quick reference

| Question | Answer |
|---|---|
| "Is this user a system admin?" | `@Roles(['admin'])` or `authorizationService.isAdmin(session)` |
| "Is this user a system instructor?" | `@Roles(['instructor'])` or `authorizationService.isInstructor(session)` |
| "Does this instructor own this specific course?" | `courseOwnershipService.validateCourseOwnership(courseId, session)` |
| "Can this org member read/manage org settings?" | `@MemberHasPermission({ permissions: { organization: [...] } })` |
| "Can this org member list/create/edit dynamic org roles?" | needs `ac` permission, make sure `ac` is in `statement` and granted to the role |
| "What org is the current request scoped to?" | `session.session.activeOrganizationId` |

---

## Misc dev notes (scratch)

```sh
nest g module modules/admin
nest g resource modules/admin/courses --no-spec
```

```sh
nest g module modules/students
nest g resource modules/students/courses --no-spec
```

```sh
nest g module modules/instructors
nest g resource modules/instructors/courses --no-spec
```

```json
{
  "plugin": ["superpowers@git+https://github.com/obra/superpowers.git"]
}
```

> **_Tell me about your superpowers_**

```sh
STUDENT_PREFERENCES (INTRESTED TOPICS)


IMPLEMENT PRIVATE MODE FOR IMAGES AND RESOURCES IN CLOUDINARY
COURSE RESOURCES TABLE
```
