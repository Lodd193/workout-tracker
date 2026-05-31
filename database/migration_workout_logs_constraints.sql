-- ============================================
-- MIGRATION: Value-level integrity constraints on workout_logs
-- ============================================
-- WHY: Until now, ALL value validation (weight/reps/sets ranges) lived only in
-- the browser (lib/inputValidation.ts). RLS enforces row ownership but NOT value
-- sanity, so any authenticated user could bypass the UI and insert garbage
-- (negative weights, absurd numbers) straight through the Supabase client.
-- These CHECK constraints enforce the same bounds at the database level.
--
-- NOTE ON CARDIO: cardio rows currently store duration-in-minutes in the `reps`
-- column with weight_kg = 0 (see lib/hooks/useWorkoutPersistence.ts). The reps
-- upper bound below (9999) is therefore deliberately the loose duration bound,
-- not the 999-rep strength bound, so this migration does not reject cardio rows.
-- A proper fix is to give cardio its own duration_minutes column (separate task).
--
-- Run this in the Supabase SQL Editor. Safe to run more than once (idempotent).
-- ============================================

-- 1. Pre-flight: surface any existing rows that would violate the constraints.
--    If these return rows, clean them up before the ALTERs below will succeed.
DO $$
DECLARE
  bad_count integer;
BEGIN
  SELECT count(*) INTO bad_count FROM public.workout_logs
  WHERE weight_kg < 0 OR weight_kg > 1000
     OR reps < 1 OR reps > 9999
     OR set_number < 1;
  IF bad_count > 0 THEN
    RAISE WARNING 'workout_logs has % row(s) outside the new bounds. '
      'The ADD CONSTRAINT statements below will FAIL until these are fixed.', bad_count;
  END IF;
END $$;

-- 2. Constraints (drop-then-add makes this re-runnable).
ALTER TABLE public.workout_logs DROP CONSTRAINT IF EXISTS workout_logs_weight_chk;
ALTER TABLE public.workout_logs
  ADD CONSTRAINT workout_logs_weight_chk CHECK (weight_kg >= 0 AND weight_kg <= 1000);

ALTER TABLE public.workout_logs DROP CONSTRAINT IF EXISTS workout_logs_reps_chk;
ALTER TABLE public.workout_logs
  ADD CONSTRAINT workout_logs_reps_chk CHECK (reps >= 1 AND reps <= 9999);

ALTER TABLE public.workout_logs DROP CONSTRAINT IF EXISTS workout_logs_set_number_chk;
ALTER TABLE public.workout_logs
  ADD CONSTRAINT workout_logs_set_number_chk CHECK (set_number >= 1);

-- 3. Enforce user_id NOT NULL (the original auth migration left this commented).
--    Only applied if there are no orphaned rows, so it is always safe to run.
DO $$
DECLARE
  null_count integer;
BEGIN
  SELECT count(*) INTO null_count FROM public.workout_logs WHERE user_id IS NULL;
  IF null_count = 0 THEN
    ALTER TABLE public.workout_logs ALTER COLUMN user_id SET NOT NULL;
  ELSE
    RAISE NOTICE 'Skipping user_id SET NOT NULL: % row(s) have a NULL user_id. '
      'Assign or delete them, then re-run.', null_count;
  END IF;
END $$;

-- ============================================
-- Verification (optional):
--   SELECT conname, pg_get_constraintdef(oid)
--   FROM pg_constraint
--   WHERE conrelid = 'public.workout_logs'::regclass AND contype = 'c';
-- ============================================
