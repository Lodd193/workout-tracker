-- ============================================
-- MIGRATION: Remove the account-lockout system
-- ============================================
-- WHY: The previous lockout implementation was exploitable and provided
-- negative security value:
--   * clear_account_lockout() / record_failed_login() were EXECUTE-granted to
--     the `anon` role, so an attacker could call clear_account_lockout(email)
--     after every guess to reset the counter (defeating the lockout entirely),
--     OR call record_failed_login(victim_email) 10x to lock any user out of
--     their own account for an hour (targeted denial of service).
--   * All RLS policies on account_lockouts were USING(true) / WITH CHECK(true),
--     allowing account enumeration and arbitrary writes.
--
-- Supabase Auth already enforces server-side rate limiting on sign-in, which is
-- not bypassable from the client. We rely on that instead.
--
-- Run this in the Supabase SQL Editor. Safe to run more than once.
-- ============================================

-- Drop the SECURITY DEFINER functions (revokes their anon/authenticated grants)
DROP FUNCTION IF EXISTS public.record_failed_login(character varying);
DROP FUNCTION IF EXISTS public.check_account_lockout(character varying);
DROP FUNCTION IF EXISTS public.clear_account_lockout(character varying);

-- Drop the table (cascades its RLS policies, indexes, and sequence)
DROP TABLE IF EXISTS public.account_lockouts CASCADE;

-- ============================================
-- Verification (optional):
--   SELECT proname FROM pg_proc
--   WHERE proname IN ('record_failed_login','check_account_lockout','clear_account_lockout');
--   -- expect 0 rows
--   SELECT to_regclass('public.account_lockouts');  -- expect NULL
-- ============================================
