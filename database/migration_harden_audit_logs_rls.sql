-- ============================================
-- MIGRATION: Harden audit_logs insert policy
-- ============================================
-- WHY: The original INSERT policy allowed rows with `user_id IS NULL` for the
-- actions 'login_failed' / 'signup_failed'. Combined with client-side logging,
-- this let an authenticated caller forge audit entries (arbitrary email metadata,
-- null user_id, client-controlled user_agent) — audit data the subject can fake
-- has little forensic value. The client no longer writes failed-login/signup
-- events (those calls were removed from AuthContext), so the null-user branch is
-- now both unused and a liability.
--
-- This restricts inserts to authenticated users writing rows attributed to
-- THEMSELVES (user_id = auth.uid()). Proper failed-login auditing belongs in a
-- server-side boundary (Edge Function) and can be added later.
--
-- CAVEAT: if email confirmation is ENABLED, sign-up does not create a session,
-- so the post-signup 'signup' audit insert will be silently skipped (no session
-- => auth.uid() is null). Login, logout, and password-change audits are
-- unaffected because a session exists when they run.
--
-- Run this in the Supabase SQL Editor. Safe to run more than once.
-- ============================================

DROP POLICY IF EXISTS "Allow audit log inserts" ON public.audit_logs;
DROP POLICY IF EXISTS "Users can insert own audit logs" ON public.audit_logs;

CREATE POLICY "Users can insert own audit logs"
ON public.audit_logs
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() IS NOT NULL AND user_id = auth.uid());

-- The SELECT policy ("Users can view own audit logs") and the grants to the
-- `authenticated` role from migration_audit_logs.sql remain unchanged.
-- The `anon` role has no table grant on audit_logs and so cannot insert.

-- ============================================
-- Verification (optional):
--   SELECT polname, pg_get_expr(polwithcheck, polrelid)
--   FROM pg_policy WHERE polrelid = 'public.audit_logs'::regclass;
-- ============================================
