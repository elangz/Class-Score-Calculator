# Class Score Calculator

A polished, responsive web application that calculates a student's current weighted course score from completed homework, quizzes, tests, projects, and other customizable categories.

## Features

- **Two Grading Modes**:
  - **Category Weighted**: Each category has a weight (e.g., Homework 25%, Exams 50%)
  - **Points Based**: Simple total points earned / total points possible

- **Real-time Calculations**:
  - Current normalized grade (performance on completed work)
  - Weighted points earned toward final grade
  - Course completion percentage
  - Required average to reach target grade
  - Best/worst case projections

- **Scenario Planner**: Compare Conservative, Expected, and Optimistic outcomes with hypothetical assignments

- **Visual Charts**: Progress donut and category contribution bar charts

- **Full Data Control**:
  - JSON import/export
  - CSV export for assignments
  - Saved in the browser when signed out
  - Optional account: courses saved to Filebase and available on any device

- **Accounts**: email and password sign-in, password change, password reset by email, and an admin user list

## Tech Stack

- Next.js 16 (App Router)
- TypeScript
- React 19
- Tailwind CSS 4
- Radix UI primitives
- Recharts
- Zod validation
- Filebase (S3-compatible object storage, via `@aws-sdk/client-s3`) for accounts and saved courses
- Nodemailer for password reset email
- Vitest for testing

## Getting Started

### Installation

```bash
npm install --legacy-peer-deps
```

`--legacy-peer-deps` is needed because vitest 5.1 asks for `@types/node` 22 or newer, and this project uses `^20`.

### Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). No setup is needed: without Filebase settings, the dev server keeps accounts in memory, so they're lost when it restarts. Password reset links are printed in the dev server's output instead of being emailed.

To use a real bucket locally, put the Filebase settings and an `AUTH_SECRET` in `.env.local` (git ignores it). See [Environment Variables](#environment-variables).

To make an account an admin, sign up on the site first, then run this with the same Filebase settings and `AUTH_SECRET` as the app. The person has to sign in again to see the Admin page.

```bash
npm run make-admin -- you@example.com
```

### Testing

```bash
npm test           # Run tests once
npm run test:watch # Watch mode
```

Account tests run against an in-memory copy of the storage. `src/lib/storage/filebase.live.test.ts` checks a real bucket supports conditional writes and read-after-write, and is skipped unless `FILEBASE_TEST_BUCKET`, `FILEBASE_ACCESS_KEY` and `FILEBASE_SECRET_KEY` are set. Use a bucket you don't mind it writing to; it cleans up after itself.

### Production Build

```bash
npm run build
npm start
```

## Calculation Formulas

### Category-Weighted Mode

**Category Percentage**
```
categoryPercentage = (Σ points earned on graded assignments / Σ points possible on graded assignments) × 100
```

**Category Contribution**
```
categoryContribution = categoryPercentage × categoryWeight / 100
```

**Weighted Points Earned**
```
weightedPointsEarned = Σ categoryContribution (for all categories with graded work)
```

**Completed Weight**
```
completedWeight = Σ weights (of categories that have at least one graded assignment)
```

**Current Normalized Grade**
```
currentGrade = (weightedPointsEarned / completedWeight) × 100
```

**Required Average for Target**
```
requiredAverage = (targetGrade - weightedPointsEarned) / remainingWeight × 100
```

### Points-Based Mode

```
grade = (total points earned / total points possible) × 100
```

### Example Calculation

| Category | Weight | Performance | Contribution |
|----------|--------|-------------|--------------|
| Homework | 25%    | 80%         | 20 pts       |
| Quizzes  | 20%    | 90%         | 18 pts       |
| Midterm  | 25%    | (not graded)| 0 pts        |
| Final    | 30%    | (not graded)| 0 pts        |

**Results:**
- Weighted Points Earned: 38 / 100
- Completed Weight: 45%
- Current Grade: 38 ÷ 45 × 100 = **84.44%**
- Remaining Weight: 55%
- Required for 80% target: (80 - 38) / 55 × 100 = **76.36%**

## Assignment Status Rules

| Status | Included in Calculations |
|--------|-------------------------|
| Graded | ✓ Yes |
| Ungraded | ✗ No |
| Excused | ✗ No |
| Dropped | ✗ No |

- A zero on a graded assignment **does count** (it's not blank)
- Blank/null scores are excluded
- Extra credit (score > possible) allowed when enabled
- Points possible must be > 0

## Data Storage

- **Signed out:** courses are saved in the browser's localStorage, as before.
- **Signed in:** courses are saved to the account in Filebase and load on any device. They're held in memory only, not in localStorage, because every site on a shared domain such as `csclub.uwaterloo.ca/~user` can read localStorage.
- **Signing in on a browser with saved courses:** a prompt asks whether to move them into the account. Nothing is uploaded without asking. Moved courses are removed from the browser.
- **Editing the same course on two devices:** the most recent save wins.
- Export to JSON for backup, and import JSON to restore.

### Schema Version

The data schema is versioned for future migrations. Current version: **2**. Version 2 removed letter grades: courses saved or exported with version 1 still load and import, and their old letter grade scale is dropped.

## Accounts and Security

- **Passwords:** 10 to 128 characters, stored as salted scrypt hashes.
- **Sessions:** a random token in an `httpOnly`, `SameSite=Lax` cookie, `Secure` in production. Storage holds only a SHA-256 hash of the token, so the bucket never contains a usable token. Sessions last 30 days.
- **Rate limits:** sign-in and password-reset requests are limited to 5 per 15 minutes for each email, and for each IP when `TRUST_PROXY=true`.
- **Password reset:** links last 1 hour and work once. The forgot-password page shows the same message whether or not the email has an account.
- **Changing your password** signs out your other devices. **Resetting it** signs out every device.
- **Admins** can list accounts and delete them. Deleting an account removes its courses and sessions. Admins can't delete their own account, and admin rights can only be granted with `npm run make-admin`.
- Forms are Server Actions, which reject requests from other sites. The course API checks the `Origin` header the same way.
- **Logs:** sign-up, sign-in, sign-out and password reset events are logged as one JSON line each (`AUTH_LOGIN_SUCCESS`, `AUTH_LOGIN_FAILURE`, `AUTH_SIGNUP`, `AUTH_LOGOUT`, `PASSWORD_RESET_CREATED`, `PASSWORD_RESET_COMPLETED`), with a user id or a short email hash. Passwords, hashes, tokens and keys are never logged.

### How accounts are stored

Each record is a JSON object in the Filebase bucket:

| Key | Contents |
| --- | --- |
| `users/{userId}.json` | The account, with its scrypt password hash |
| `email-index/{hash}.json` | Which user owns an email. The key is an HMAC of the email using `AUTH_SECRET`, so the bucket listing doesn't reveal emails. |
| `sessions/{tokenHash}.json` | A signed-in browser |
| `password-resets/{tokenHash}.json` | A reset link |
| `rate-limits/{hash}.json` | Sign-in and reset attempt counts |
| `courses/{userId}/{courseId}.json` | A saved course |

- **Unique emails** are enforced by creating the email index with `If-None-Match`, so two sign-ups with the same email can't both succeed. Reset links are used up with `If-Match`, so a link works once.
- **Signing in** reads two objects (the email index, then the user) and never lists the bucket.
- **Signing out other devices** and cancelling old reset links work by updating counters on the user record, so the app doesn't have to find each session.
- **Cleanup:** expired sessions and reset links are refused when used, and a daily Vercel Cron job (`/api/cron/cleanup`) deletes them.

## Environment Variables

| Variable | When | Purpose |
| --- | --- | --- |
| `FILEBASE_ACCESS_KEY`, `FILEBASE_SECRET_KEY` | Production | Filebase access keys (Filebase dashboard > Access Keys) |
| `FILEBASE_BUCKET` | Production | Bucket name. Use a private (not IPFS) S3 bucket. |
| `AUTH_SECRET` | Production | At least 32 random characters. Used to hash emails into lookup keys, so **it must never change** once accounts exist, or nobody can sign in. Generate one with `openssl rand -base64 48`. |
| `APP_URL` | Production | Full public URL, used in reset emails, e.g. `https://your-app.vercel.app` |
| `CRON_SECRET` | Production | Random string. Vercel sends it to the cleanup job, which refuses anything else. |
| `MAIL_TRANSPORT` | Production | `smtp` on Vercel (`sendmail` only works on a machine that has it) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE` | With `MAIL_TRANSPORT=smtp` | SMTP server, e.g. an email provider's SMTP relay. Port 587 uses STARTTLS; set `SMTP_SECURE=true` for 465. |
| `MAIL_FROM` | Production | Sender address for reset emails, e.g. `Class Score Calculator <noreply@yourdomain>` |
| `TRUST_PROXY` | On Vercel | `true` to rate-limit by the client IP in `X-Forwarded-For`, which Vercel sets |
| `NEXT_BASE_PATH` | At build time | Only if the app is served under a sub-path. Leave empty on Vercel. |
| `FILEBASE_ENDPOINT` | Optional | Defaults to `https://s3.filebase.com` |
| `SERVER_ACTIONS_ALLOWED_ORIGINS` | Only if forms fail with an origin error | Extra hosts allowed to submit forms, comma-separated |
| `LEGACY_DATABASE_URL` | Migration only | The old MySQL database, read by `npm run migrate:filebase` |

## Deploying to Vercel

1. **Create a Filebase bucket** (S3, not IPFS) and an access key with access to it.

2. **Check the bucket** supports what the app relies on. With `FILEBASE_TEST_BUCKET` and the keys in `.env.local`, run the live test. It should report 4 passed, not skipped:

   ```bash
   npx vitest run src/lib/storage/filebase.live.test.ts
   ```

3. **Create the Vercel project.** Install the CLI with `npm i -g vercel`, then in the project folder run `vercel` and follow the prompts. Vercel detects Next.js; keep the default build settings.

4. **Set the install command** to `npm ci --legacy-peer-deps` (Project Settings > Build and Deployment > Install Command), because of the `@types/node` conflict above.

5. **Add the environment variables** from the table above under Project Settings > Environment Variables, for Production. Leave `NEXT_BASE_PATH` unset.

6. **Deploy to production:**

   ```bash
   vercel --prod
   ```

7. **Make yourself an admin:** sign up on the live site, then run `npm run make-admin -- you@example.com` locally with the same Filebase settings and `AUTH_SECRET` in `.env.local`.

`vercel.json` schedules the cleanup job once a day. Vercel Cron runs on every plan; on the Hobby plan, the run time within the hour isn't exact.

### After deploying, check

- [ ] Sign up, and the header shows your email
- [ ] Add a course, sign out, sign in, and the course is still there
- [ ] Sign in from a second browser and see the same course
- [ ] Change your password, and the second browser is signed out
- [ ] "Forgot password" sends an email, and the link works once
- [ ] The Admin page lists accounts after `make-admin`
- [ ] Vercel's logs show `AUTH_SIGNUP` and `AUTH_LOGIN_SUCCESS` lines, with no emails or passwords
- [ ] In Vercel > Settings > Cron Jobs, run the cleanup job once and confirm it returns `{"deleted": …}`

## Moving Accounts from MySQL

If you ran an earlier version that stored accounts in MySQL, this copies them into Filebase. MySQL is only read, never changed.

1. Put `LEGACY_DATABASE_URL`, the Filebase settings, and the **same** `AUTH_SECRET` as Vercel in `.env.local`.
2. See what would be copied, without writing anything:

   ```bash
   npm run migrate:filebase -- --dry-run
   ```

3. Copy for real:

   ```bash
   npm run migrate:filebase
   ```

The report looks like `{ "sqlUsers": 150, "uploaded": 150, "skipped": 0, "failed": 0, "courses": { … } }`. Running it again skips accounts already copied, so it's safe to repeat. Password hashes copy unchanged, so everyone keeps their password, but they'll need to sign in once more. An account whose email is already used by a newer Filebase account is reported as failed and not overwritten.

**Rolling back:** the last version that used MySQL is commit `87416e5`. Redeploy it somewhere it can reach the database. Accounts created after the switch exist only in Filebase.

## Assumptions and Limitations

1. **Grading Structure**: Calculations assume the user has entered an accurate representation of their course's grading scheme.

2. **Category Weights**: Should sum to 100% for accurate projections. The app allows editing when under/over but shows warnings.

3. **No Curve Handling**: Does not account for curves, drops (beyond manual "dropped" status), or other adjustments your instructor might apply.

4. **Rounding**: Internal calculations use full precision. Display values are rounded to 2 decimal places.

5. **Extra Credit**: When disabled, scores exceeding points possible show a warning. When enabled, grades can exceed 100%.

6. **Points-Based Mode**: Category weights are ignored; every point counts equally.

7. **Percentages Only**: Grades are shown as percentages. The app doesn't convert them to letter grades, since scales differ between schools and courses.

8. **Time Zones**: Dates (if used) are stored in ISO format without timezone conversion.

## Project Structure

```
src/
├── app/                    # Next.js App Router
│   ├── page.tsx           # Main calculator page
│   ├── login/, signup/, forgot-password/, reset-password/
│   ├── account/           # Change password, sign out other devices
│   ├── admin/             # User list and account delete
│   ├── api/session/       # Who's signed in; sign out
│   ├── api/courses/       # Account course list, save, delete
│   ├── providers.tsx      # Context providers
│   ├── layout.tsx         # Root layout
│   └── globals.css        # Global styles + CSS variables
├── components/
│   ├── auth/              # Sign-in forms, account controls, import prompt
│   ├── calculator/        # Calculator-specific components
│   │   ├── course-header.tsx
│   │   ├── course-setup-card.tsx
│   │   ├── category-editor.tsx
│   │   ├── assignment-table.tsx
│   │   ├── results-summary.tsx
│   │   ├── scenario-planner.tsx
│   │   └── weight-status-bar.tsx
│   ├── charts/            # Recharts visualizations
│   │   └── grade-charts.tsx
│   └── ui/                # Reusable UI primitives
├── hooks/
│   └── use-course.tsx     # Course state management
├── lib/
│   ├── auth/              # Passwords, sessions, rate limits, sign-in logic
│   ├── storage/           # Filebase client and account storage
│   ├── log.ts             # Structured auth logs
│   ├── email.ts           # Password reset email
│   ├── course-store.ts    # Browser vs account storage
│   ├── calculations.ts    # Pure calculation functions
│   ├── calculations.test.ts
│   ├── persistence.ts     # localStorage read/write
│   ├── export.ts          # JSON/CSV export
│   ├── import.ts          # JSON import + validation
│   └── utils.ts           # Utilities (cn, generateId, debounce)
├── types/
│   ├── course.ts          # Domain types
│   └── calculations.ts    # Result types
├── constants/
│   └── defaults.ts        # Default values, sample data
└── proxy.ts               # Sends signed-out visitors from /account and /admin to sign-in
scripts/                   # make-admin and migrate:filebase
vercel.json                # Daily cleanup job
```

## Accessibility

- Semantic HTML structure
- Visible labels on all form controls
- Keyboard navigation support
- Focus indicators
- Color not used as sole indicator (icons + text accompany colors)
- Screen reader summaries for charts
- aria-live regions for calculation updates

## Browser Support

Modern browsers with ES2020+ support:
- Chrome/Edge 88+
- Firefox 78+
- Safari 14+

## License

MIT
