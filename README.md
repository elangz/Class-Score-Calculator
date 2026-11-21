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
  - Optional account: courses saved to MySQL and available on any device

- **Accounts**: email and password sign-in, password change, password reset by email, and an admin user list

## Tech Stack

- Next.js 16 (App Router)
- TypeScript
- React 19
- Tailwind CSS 4
- Radix UI primitives
- Recharts
- Zod validation
- MySQL or MariaDB (`mysql2`) for accounts and saved courses
- Nodemailer for password reset email
- Vitest for testing

## Getting Started

### Installation

```bash
npm install --legacy-peer-deps
```

`--legacy-peer-deps` is needed because vitest 5.1 asks for `@types/node` 22 or newer, and this project uses `^20`.

### Development

The calculator works without a database: signed-out use saves to the browser. Accounts need MySQL or MariaDB.

1. Create a database and a user for it, then put the connection string in `.env.local` (git ignores it):

   ```
   DATABASE_URL=mysql://user:password@localhost:3306/class_score_calculator
   ```

2. Create the tables. This is safe to run again:

   ```bash
   npm run db:migrate
   ```

3. Start the dev server:

   ```bash
   npm run dev
   ```

Open [http://localhost:3000](http://localhost:3000). In development, password reset links are printed in the dev server's output instead of being emailed.

To make an account an admin, sign up on the site first, then run this. The person has to sign in again to see the Admin page.

```bash
npm run make-admin -- you@example.com
```

### Testing

```bash
npm test           # Run tests once
npm run test:watch # Watch mode
```

The MySQL tests in `src/lib/auth/mysql-repo.integration.test.ts` are skipped unless `TEST_DATABASE_URL` points at a throwaway database whose name ends in `_test`. They delete every row in its tables.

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
- **Signed in:** courses are saved to the account in MySQL and load on any device. They're held in memory only, not in localStorage, because every site on a shared domain such as `csclub.uwaterloo.ca/~user` can read localStorage.
- **Signing in on a browser with saved courses:** a prompt asks whether to move them into the account. Nothing is uploaded without asking. Moved courses are removed from the browser.
- **Editing the same course on two devices:** the most recent save wins.
- Export to JSON for backup, and import JSON to restore.

### Schema Version

The data schema is versioned for future migrations. Current version: **2**. Version 2 removed letter grades: courses saved or exported with version 1 still load and import, and their old letter grade scale is dropped.

## Accounts and Security

- **Passwords:** 10 to 128 characters, stored as salted scrypt hashes.
- **Sessions:** a random token in an `httpOnly`, `SameSite=Lax` cookie, `Secure` in production. The database stores only a SHA-256 hash of the token. Sessions last 30 days.
- **Rate limits:** sign-in and password-reset requests are limited to 5 per 15 minutes for each email, and for each IP when `TRUST_PROXY=true`.
- **Password reset:** links last 1 hour and work once. The forgot-password page shows the same message whether or not the email has an account.
- **Changing your password** signs out your other devices. **Resetting it** signs out every device.
- **Admins** can list accounts and delete them. Deleting an account removes its courses and sessions. Admins can't delete their own account, and admin rights can only be granted with `npm run make-admin`.
- Forms are Server Actions, which reject requests from other sites. The course API checks the `Origin` header the same way.

## Environment Variables

| Variable | When | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Always, for accounts | `mysql://user:password@host:3306/database` |
| `NEXT_BASE_PATH` | At build time | Path the app is served under, e.g. `/~tzha/class-score-calculator`. Empty for local dev. Changing it needs a rebuild. |
| `APP_URL` | Production | Full public URL, used in reset emails, e.g. `https://csclub.uwaterloo.ca/~tzha/class-score-calculator` |
| `MAIL_TRANSPORT` | Production | `sendmail` (use the machine's `sendmail`) or `smtp` |
| `MAIL_FROM` | Production | Sender address for reset emails |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE` | With `MAIL_TRANSPORT=smtp` | SMTP server settings |
| `SENDMAIL_PATH` | Optional | Defaults to `/usr/sbin/sendmail` |
| `TRUST_PROXY` | Behind Apache | `true` to rate-limit by the client IP in `X-Forwarded-For` |
| `SERVER_ACTIONS_ALLOWED_ORIGINS` | Only if forms fail with an origin error | Extra hosts allowed to submit forms, comma-separated |

## Hosting on CSC

These steps follow the [CSC web hosting](https://wiki.csclub.uwaterloo.ca/Web_Hosting), [MySQL](https://wiki.csclub.uwaterloo.ca/MySQL) and [mail](https://wiki.csclub.uwaterloo.ca/Mail) wiki pages. Replace `tzha` with your username. The steps haven't been run on CSC yet. Ask syscom@csclub.uwaterloo.ca before relying on them, especially about keeping a Node process running.

**Run it on caffeine.** CSC's database only accepts connections from caffeine (`csclub.uwaterloo.ca`), the machine that runs Apache, so the app needs to run there too. CSC runs MariaDB rather than MySQL; this app works with both.

1. **Get a database.** SSH to caffeine, run `ceo`, and choose "Create MySQL database". The login details are written to `~/ceo-mysql-info`. The wiki currently notes that the database service may return 503.

2. **Put the source outside `www`,** for example in `~/class-score-calculator`. Apache serves everything in `~/www`, which would expose the source and `.env.local`.

3. **Create `~/class-score-calculator/.env.local`,** then run `chmod 600 .env.local` so only you can read it:

   ```
   DATABASE_URL=mysql://tzha:PASSWORD@localhost:3306/DATABASE
   NEXT_BASE_PATH=/~tzha/class-score-calculator
   APP_URL=https://csclub.uwaterloo.ca/~tzha/class-score-calculator
   MAIL_TRANSPORT=sendmail
   MAIL_FROM=Class Score Calculator <tzha@csclub.uwaterloo.ca>
   TRUST_PROXY=true
   ```

   Use the username, password and database name from `~/ceo-mysql-info`.

4. **Install, create the tables and build** in `~/class-score-calculator`. Build on the server rather than copying `node_modules` from a Mac, which leaves out the Linux binaries.

   ```bash
   npm ci --legacy-peer-deps
   npm run db:migrate
   npm run build
   ```

5. **Start the server** on a high port. The wiki asks for a port that's blocked from off campus and says not to use 28000 to 28500. Check with syscom which port to use. This example runs it inside `tmux` so it keeps running after you log out:

   ```bash
   tmux new -s calculator 'npx next start -H 127.0.0.1 -p 31337'
   ```

   `-H 127.0.0.1` keeps the port reachable only from caffeine itself, so all traffic goes through Apache.

6. **Point Apache at it.** Create `~/www/class-score-calculator/.htaccess` containing only this. Nothing else goes in that folder.

   ```apache
   RewriteEngine On
   RewriteRule "^(.*)$" "http://127.0.0.1:31337/~tzha/class-score-calculator/$1" [P,L]
   ```

   The path after the port has to match `NEXT_BASE_PATH`, because the app expects to receive requests at that path.

7. **Make yourself an admin:** sign up on the site, then run `npm run make-admin -- you@example.com` in `~/class-score-calculator`.

**Updating:** pull or copy the new source, run `npm ci --legacy-peer-deps`, `npm run db:migrate` and `npm run build`, then restart the server in `tmux`.

**Logs:** password reset emails that fail to send are logged in the server's output, while the page still shows its usual message.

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
│   ├── auth/              # Passwords, sessions, rate limits, MySQL storage
│   ├── db.ts              # MySQL connection pool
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
db/schema.sql              # Tables
scripts/                   # db:migrate and make-admin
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
