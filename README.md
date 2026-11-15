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
  - LocalStorage persistence
  - No account required

## Tech Stack

- Next.js 16 (App Router)
- TypeScript
- React 19
- Tailwind CSS 4
- Radix UI primitives
- Recharts
- Zod validation
- Vitest for testing

## Getting Started

### Installation

```bash
npm install
```

### Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Testing

```bash
npm test           # Run tests once
npm run test:watch # Watch mode
```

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

## Default Letter Grade Scale

| Grade | Range |
|-------|-------|
| A+ | 90–100% |
| A | 85–89.99% |
| A- | 80–84.99% |
| B+ | 77–79.99% |
| B | 73–76.99% |
| B- | 70–72.99% |
| C+ | 67–69.99% |
| C | 63–66.99% |
| C- | 60–62.99% |
| D | 50–59.99% |
| F | 0–49.99% |

*These are customizable defaults, not universal institutional standards.*

## Data Storage

- All data stored in browser localStorage
- No server, no database, no account
- Export to JSON for backup
- Import JSON to restore
- Data persists across sessions

### Schema Version

The data schema is versioned for future migrations. Current version: **1**

## Assumptions and Limitations

1. **Grading Structure**: Calculations assume the user has entered an accurate representation of their course's grading scheme.

2. **Category Weights**: Should sum to 100% for accurate projections. The app allows editing when under/over but shows warnings.

3. **No Curve Handling**: Does not account for curves, drops (beyond manual "dropped" status), or other adjustments your instructor might apply.

4. **Rounding**: Internal calculations use full precision. Display values are rounded to 2 decimal places.

5. **Extra Credit**: When disabled, scores exceeding points possible show a warning. When enabled, grades can exceed 100%.

6. **Points-Based Mode**: Category weights are ignored; every point counts equally.

7. **Letter Grades**: Boundaries are inclusive on the lower end (e.g., exactly 90.00% = A+).

8. **Time Zones**: Dates (if used) are stored in ISO format without timezone conversion.

## Project Structure

```
src/
├── app/                    # Next.js App Router
│   ├── page.tsx           # Main calculator page
│   ├── providers.tsx      # Context providers
│   ├── layout.tsx         # Root layout
│   └── globals.css        # Global styles + CSS variables
├── components/
│   ├── calculator/        # Calculator-specific components
│   │   ├── course-header.tsx
│   │   ├── course-setup-card.tsx
│   │   ├── category-editor.tsx
│   │   ├── assignment-table.tsx
│   │   ├── results-summary.tsx
│   │   ├── scenario-planner.tsx
│   │   ├── explanation-panel.tsx
│   │   └── weight-status-bar.tsx
│   ├── charts/            # Recharts visualizations
│   │   └── grade-charts.tsx
│   └── ui/                # Reusable UI primitives
├── hooks/
│   └── use-course.tsx     # Course state management
├── lib/
│   ├── calculations.ts    # Pure calculation functions
│   ├── calculations.test.ts # 67 unit tests
│   ├── persistence.ts     # localStorage read/write
│   ├── export.ts          # JSON/CSV export
│   ├── import.ts          # JSON import + validation
│   └── utils.ts           # Utilities (cn, generateId, debounce)
├── types/
│   ├── course.ts          # Domain types
│   └── calculations.ts    # Result types
└── constants/
    └── defaults.ts        # Default values, sample data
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
