# Gym Bestie — Working Plan (pick-up doc)

_Last updated: 2026-05-31. Written at the end of a working session for a future session to resume._

---

## 1. Where we are right now

`origin/main` is current (everything below is pushed). Recent session shipped, in order:

| Commit | Summary |
|--------|---------|
| `e326f21` | Security: removed exploitable lockout / CSRF / rate-limit / forgeable audit; +DB migrations |
| `3ff2b50` | Fixed timezone-dependent calendar dates (local parsing in `lib/utils/dateFormat.ts`) |
| `da92d32` + `6b87e4c` | Full black/lime restyle of ~25 components |
| `94d17df` | Analytics test suite (`__tests__/lib/analytics.test.ts`) |
| `ae88250` | Removed dead audit-logging code (table never existed) |
| `5dc7b16` | Removed dead CSP-violation reporting |
| `fdc16ef` | Excluded cardio from weight-based Personal Records |

**State:** `tsc` 0 errors · 256 tests pass · `next build` clean. UI visually reviewed by the user and approved.

### Done & verified
- Security hardening (code) + the 2 DB migrations that mattered are **applied in Supabase**.
- Timezone correctness, full restyle, analytics tests, dead-code removal.

### Pending from the USER (not us)
- Nothing blocking. SQL is done (migrations 1 & 2 applied; migration 3 obsolete and deleted).

---

## 2. Environment / workflow gotchas (READ FIRST)

- **Supabase access = anon key only.** We CANNOT apply DDL/migrations. Any schema change = we write `database/*.sql`, the **user runs it in the Supabase SQL Editor**. (This is how every migration in `database/` was applied.)
- **Vercel CLI is installed** (v54) but not needed for this work.
- **Auth is client-side only** (`middleware.ts` allows all; `ProtectedRoute`/page redirects). Server-side auth is deliberately deferred — see `NAVIGATION_BUG_CONTEXT.md` (it previously broke the app).
- **Dev/verify commands:**
  - `npx vitest run` (full suite) · `npx tsc --noEmit` (typecheck) · `npx next build` (prod build)
  - `npx next dev` → http://localhost:3000 (app needs a real Supabase login to see authed screens; we have no test login, so the user verifies UI).
  - After deleting a route/page, `tsc` may report a STALE `.next/types` error — `rm -rf .next` then re-check; it's not a real error.
- **Git rhythm used this session:** work on a short branch → `tsc`+`vitest`+`build` green → commit (Co-Authored-By: Claude trailer) → `git checkout main && git merge --ff-only <branch>` → `git branch -d <branch>` → `git push origin main`. CRLF "LF will be replaced" warnings are benign (Windows).
- **Pre-existing untracked clutter** in repo root (not ours): `AI-COACH-PLAN.md`, `AI-COACH-IMPLEMENTATION-PLAN.md`, `PROJECT-ROADMAP.md`, `FEATURE_ROADMAP.md`, `screenshots/`. `.claude/settings.local.json` shows as modified — leave it.

---

## 3. PRIMARY NEXT TASK — Progress page UX overhaul

**Why:** We assessed `app/progress/page.tsx` from a UX/insight-value lens. Verdict: it answers "what happened" (history charts) well but "so what / what now" (interpretation + action) poorly — AND **8 analytics components are already built, styled, and rendered NOWHERE.**

### 3a. The 8 orphaned components (confirmed via import grep)

**Bucket A — overlapping duplicates of what's already shown → RETIRE (delete after picking the better of each pair):**
- `app/components/charts/WeeklyProgressionChart.tsx` ↔ `WeightProgressionChart` (used)
- `app/components/charts/VolumeLoadTrendChart.tsx` ↔ `VolumeProgressionChart` (used)
- `app/components/charts/WorkoutFrequencyHeatmap.tsx` ↔ `WorkoutCalendar` (used)
- _Note:_ `WeeklyProgressionChart` does add a "progression status" colour read (improving/plateau/declining bars) that the raw line lacks — decide deliberately before deleting.

**Bucket B — genuinely missing high-value insight → SURFACE on the Progress page:**
- `app/components/GoalsDashboard.tsx` — goal progress (current vs target, on-track status, projected completion). **BIGGEST GAP**: goals are created in Settings (`GoalManagement`) but progress is never shown.
- `app/components/charts/WeekComparisonCard.tsx` — week-over-week volume + biggest improvements/declines across ALL lifts (automatic cross-exercise insight).
- `app/components/charts/AdvancedMetricsPanel.tsx` — estimated 1RM + all-time gain.
- `app/components/PredictiveInsights.tsx` — projected milestones / plateau & trend detection (the "wow").
- `app/components/SetConsistencyAnalysis.tsx` — set-by-set consistency / fatigue (advanced).

### 3b. Problems with what IS currently shown
1. **History without interpretation** — charts plot lines but don't state verdicts ("+2.3 kg/month", "plateaued 4 weeks", "legs untrained 11 days"). The math already exists (`fetchProgressRate`, slope helpers in `lib/api/analytics.ts`).
2. **Insight discovery is manual** — Weight/Volume/Overload all gated behind ONE exercise dropdown; user must flip through every lift. `WeekComparisonCard` fixes this automatically.
3. **Overload panel is half-filler** — `ProgressiveOverloadPanel.tsx` top half (confidence, current→target, consistency %, "ready to progress") is excellent; bottom half is **4 hardcoded generic TipCards** ("Rest Between Sets", "Deload Weeks"…) identical for everyone. Replace with data-driven micro-insights or cut.
4. **No emotional payoff** — PRs are a data grid; no "🎉 New PR" / streak-milestone celebration. App runs on motivation.
5. **No time-range control** — everything is all-time; add 30/90/all toggles.
6. **Backwards info hierarchy** — most motivating content (goals, week summary, PRs) is buried at the bottom or absent. Lead with summary/insight, follow with per-exercise detail.
7. **Snappiness** — switching exercise refetches the whole table each time (see §4 perf item).

### 3c. Recommended execution order (do incrementally; user eyeballs each)
**Quick wins (~an afternoon):**
1. Add **GoalsDashboard** to `app/progress/page.tsx` (top priority — biggest gap). Sanity-check its numbers against real data when it goes in.
2. Add **WeekComparisonCard** near the top (auto cross-lift "what changed").
3. Add **AdvancedMetricsPanel** under the selected-exercise section.
4. **Trim/replace the Overload TipCards** (`ProgressiveOverloadPanel.tsx`, the `TipCard` grid lines ~124-145).
5. **Reorder the page:** hero → goals → week summary → per-exercise deep-dives (weight/volume/overload/1RM) → calendar+cardio → PRs.

**Medium:**
6. Surface **PredictiveInsights**. 7. Global **time-range toggle**. 8. Auto **"what's notable" strip** (plateaus, neglected muscle groups, recent PRs). 9. **PR celebration** moment.

**Bigger:** 10. Retire the 3 duplicates; move analytics aggregation into SQL/RPC so the page is instant.

### 3d. Key files
- Page: `app/progress/page.tsx` (renders hero + selector + WeightProgression + VolumeProgression + ProgressiveOverloadPanel + WorkoutCalendar + WeeklyCardioTracker + PersonalRecordsGrid).
- Data layer: `lib/api/analytics.ts` (has `fetchWeekComparison`, `fetchMuscleGroupProgress`, `fetchProgressRate`, 1RM helpers, etc. — already supports most of bucket B).
- Goals data: `lib/api/goals.ts`; Predictions: `lib/api/predictions.ts`; Overload: `lib/api/progressive-overload.ts`.
- **When surfacing a component, verify its data logic against the user's real numbers** (these were built earlier and only restyled this session — correctness not re-audited).

---

## 4. OTHER OUTSTANDING ITEMS (from the codebase assessment)

Ordered by value/effort. All independent of the Progress work.

### Tier 3 — data integrity & correctness
- **Cardio `duration_minutes` column** (schema smell). Cardio currently stores duration in the `reps` column with `weight_kg=0`. Plan:
  - Migration (user runs): `ALTER TABLE workout_logs ADD COLUMN duration_minutes integer;` + `CHECK (duration_minutes IS NULL OR (duration_minutes >= 1 AND duration_minutes <= 9999))`; backfill `duration_minutes = reps WHERE workout_type='cardio'`; set those `reps = 1` (to satisfy the existing `reps >= 1` CHECK we added).
  - Code: write to `duration_minutes` for cardio in `lib/hooks/useWorkoutPersistence.ts`; READ with fallback `duration_minutes ?? reps` (backward-compat) in `WeeklyCardioTracker`, `loadLastWorkout`, history display, `ExerciseCard`/`CardioInput`.
  - **Needs the user to be able to test the cardio flow** (we can't verify authed cardio entry). Do it on a branch, don't auto-merge until they test.
  - Benefit is modest (cardio doesn't pollute volume since weight=0; the one real bug — phantom 0kg cardio PRs — was already fixed in `fdc16ef`).
- **Constrain `workout_type` / `exercise_name`** (#10). Free-text columns caused the recurring `database/fix_*_workout_types.sql` scripts. Add a CHECK or lookup table.
- **Aggregate analytics in SQL** (#11). `fetchAllWorkoutLogs` does `select('*')` no limit; the progress page pulls the whole table 2-3× and each per-exercise component refetches on selector change. Move PRs/streaks/volume into Postgres views/RPC. Fixes both scale and page snappiness.

### Tier 4 — architectural (bigger, needs care)
- **Server-side auth** via `@supabase/ssr` + middleware (the long-deferred "Task 20"). Removes the login flash + gives real route protection. Broke the app before — test extensively.
- **Server Components / drop global `force-dynamic`** (`app/layout.tsx:46`). Whole app is `'use client'` + `useEffect` fetching. Big bundle/waterfall win, but large change; do after auth.
- **Nonce-based CSP** to drop `'unsafe-inline'`/`'unsafe-eval'` from `next.config.ts`.

### Tier 5 — housekeeping
- Replace scattered `console.error` in `lib/api/analytics.ts` etc. with the existing `lib/logger`.
- `lib/inputValidation.ts` `ValidationResult.sanitizedValue?: any` → proper generics.
- Pre-existing failing-test class is gone, but note: `inputValidation.test.ts`'s helper was timezone-fixed this session.
- Decide fate of the 3 duplicate chart components (delete).

---

## 5. Fast resume checklist
1. `git pull` · `npx vitest run` (expect 256 green) · `npx tsc --noEmit` (clean) · `npx next dev`.
2. User logs in at localhost:3000 (we have no test login).
3. Start §3c task #1 (GoalsDashboard onto Progress page) on a branch.
4. Verify each surfaced component's numbers against real data before merging.
