-- =============================================================================
-- Sift AI — Supabase RLS lockdown (remove "allow everyone" policies)
-- =============================================================================
-- WHY: Most tables have policies like "Allow all for anon and auth" (ALL, USING true).
--      Anyone holding the anon key (which was shipped in the browser bundle) can read,
--      modify and delete every row — bypassing all checks in the BO API.
--
-- HOW IT WORKS: The service_role key BYPASSES RLS. Once these policies are removed,
--      only server code using the service_role / secret key can access the tables.
--      With RLS enabled and no policy for anon, anon gets nothing.
--
-- !!! BEFORE RUNNING ANY PHASE !!!
--   1. Deploy the BO version that contains /api/health/security, log in as system_admin
--      and open /api/health/security. "supabase_key_ok_for_strict_rls" MUST be true.
--      If it is false, set SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY on Vercel and redeploy.
--   2. Check every OTHER system that uses this database (AI triage service, Telegram bot,
--      n8n, scripts...). Any of them using the anon key will stop working for the tables
--      you lock. Switch them to the service_role key first.
--      Bot repo: "npm run check-key" must pass for the bot's .env and for the BO env file.
--      Tip: Supabase Dashboard → Logs → API, filter role = anon, to see who still uses anon.
--   3. Run ONE phase at a time, then test the BO and the bot before the next phase.
--      Each phase has a ROLLBACK block (commented out) to restore access if something breaks.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- STEP 0 — save the current state first (read-only). Keep both results for a rollback.
-- -----------------------------------------------------------------------------
-- select tablename, rowsecurity from pg_tables where schemaname = 'public' order by tablename;
-- select tablename, policyname, roles, cmd, qual, with_check from pg_policies where schemaname = 'public' order by tablename;


-- -----------------------------------------------------------------------------
-- PHASE A — users (most sensitive: password hashes, roles). Used by the BO and by the bot (login, /api/users).
-- -----------------------------------------------------------------------------
drop policy if exists "Allow all for anon and auth" on public.users;

-- Dropping policies changes nothing on a table whose RLS is off (supabase_setup.sql turns it off), so turn it on:
do $$ declare t text; begin
  foreach t in array array['users'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
    end if;
  end loop;
end $$;

-- ROLLBACK A:
-- If RLS was off before (see STEP 0), also run:
-- alter table public.users disable row level security;
-- create policy "Allow all for anon and auth" on public.users
--   for all to anon, authenticated using (true) with check (true);


-- -----------------------------------------------------------------------------
-- PHASE B — companies (client_secret) + BO admin tables.
-- ⚠ If the AI service verifies client_id/client_secret by reading `companies`
--   with the anon key, switch it to service_role BEFORE this phase.
-- -----------------------------------------------------------------------------
drop policy if exists "Allow all for anon and auth" on public.companies;
drop policy if exists "Allow Update Companies"      on public.companies;
drop policy if exists "Allow Select Companies"      on public.companies;
drop policy if exists "Allow Insert Companies"      on public.companies;
drop policy if exists "Allow all for anon and auth" on public.activity_logs;
drop policy if exists "Allow all for anon and auth" on public.system_ip_whitelist;
drop policy if exists "Allow all for anon and auth" on public.categories;

-- Dropping policies changes nothing on a table whose RLS is off (supabase_setup.sql turns it off), so turn it on:
do $$ declare t text; begin
  foreach t in array array['companies', 'activity_logs', 'system_ip_whitelist', 'categories'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
    end if;
  end loop;
end $$;

-- ROLLBACK B:
-- If RLS was off before (see STEP 0), also run:
-- alter table public.companies disable row level security;
-- alter table public.activity_logs disable row level security;
-- alter table public.system_ip_whitelist disable row level security;
-- alter table public.categories disable row level security;
-- create policy "Allow all for anon and auth" on public.companies           for all to anon, authenticated using (true) with check (true);
-- create policy "Allow all for anon and auth" on public.activity_logs       for all to anon, authenticated using (true) with check (true);
-- create policy "Allow all for anon and auth" on public.system_ip_whitelist for all to anon, authenticated using (true) with check (true);
-- create policy "Allow all for anon and auth" on public.categories          for all to anon, authenticated using (true) with check (true);


-- -----------------------------------------------------------------------------
-- PHASE C — customer chat data (the AI pipeline most likely WRITES these).
-- ⚠ Switch the AI triage service to service_role first.
-- The "Users can only see chats of their own company" policy on chats is kept
-- (it only matches Supabase-auth JWTs and grants anon nothing).
-- -----------------------------------------------------------------------------
drop policy if exists "Allow all for anon and auth" on public.chats;
drop policy if exists "Allow all for anon and auth" on public.chat_issues;
drop policy if exists "Allow all for anon and auth" on public.customers;

-- Dropping policies changes nothing on a table whose RLS is off (supabase_setup.sql turns it off), so turn it on:
do $$ declare t text; begin
  foreach t in array array['chats', 'chat_issues', 'customers'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
    end if;
  end loop;
end $$;

-- ROLLBACK C:
-- If RLS was off before (see STEP 0), also run:
-- alter table public.chats disable row level security;
-- alter table public.chat_issues disable row level security;
-- alter table public.customers disable row level security;
-- create policy "Allow all for anon and auth" on public.chats       for all to anon, authenticated using (true) with check (true);
-- create policy "Allow all for anon and auth" on public.chat_issues for all to anon, authenticated using (true) with check (true);
-- create policy "Allow all for anon and auth" on public.customers   for all to anon, authenticated using (true) with check (true);


-- -----------------------------------------------------------------------------
-- PHASE D — AI / bot tables (prompts, knowledge, training, Telegram).
-- ⚠ Switch the AI service and Telegram bot to service_role first.
-- -----------------------------------------------------------------------------
drop policy if exists "Allow all for anon and auth"                       on public.prompt_configs;
drop policy if exists "Allow all for anon and auth"                       on public.knowledge_base;
drop policy if exists "Allow all for anon and auth"                       on public.training_examples;
drop policy if exists "Allow public access on training_examples"          on public.training_examples;
drop policy if exists "Allow all for anon and auth"                       on public.benchmark_results;
drop policy if exists "Allow public access on benchmark_results"          on public.benchmark_results;
drop policy if exists "Allow all for anon and auth"                       on public.audit_results;
drop policy if exists "Allow all for anon and auth"                       on public.audit_tasks;
drop policy if exists "Allow all for anon and auth"                       on public.telegram_chat_logs;
drop policy if exists "Allow public select and insert on telegram_chat_logs" on public.telegram_chat_logs;
drop policy if exists "Full access to telegram_group_members"             on public.telegram_group_members;
drop policy if exists "Full access to telegram_groups"                    on public.telegram_groups;

-- Insert-only policies the bot needed while it used the anon key
do $$ begin
  if to_regclass('public.agent_audit_logs') is not null then
    drop policy if exists "Bot inserts agent audit logs" on public.agent_audit_logs;
  end if;
  if to_regclass('public.classification_audit_logs') is not null then
    drop policy if exists "Bot inserts classification audit logs" on public.classification_audit_logs;
  end if;
end $$;

-- Dropping policies changes nothing on a table whose RLS is off (supabase_setup.sql turns it off), so turn it on:
do $$ declare t text; begin
  foreach t in array array['prompt_configs', 'knowledge_base', 'training_examples', 'benchmark_results', 'audit_results', 'audit_tasks', 'telegram_chat_logs', 'telegram_group_members', 'telegram_groups', 'agent_audit_logs', 'classification_audit_logs'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
    end if;
  end loop;
end $$;

-- ROLLBACK D:
-- If RLS was off before (see STEP 0), also run:
-- alter table public.prompt_configs disable row level security;
-- alter table public.knowledge_base disable row level security;
-- alter table public.training_examples disable row level security;
-- alter table public.benchmark_results disable row level security;
-- alter table public.audit_results disable row level security;
-- alter table public.audit_tasks disable row level security;
-- alter table public.telegram_chat_logs disable row level security;
-- alter table public.telegram_group_members disable row level security;
-- alter table public.telegram_groups disable row level security;
-- alter table public.agent_audit_logs disable row level security;
-- alter table public.classification_audit_logs disable row level security;
-- and recreate the specific policy that broke, e.g.
-- create policy "Allow all for anon and auth" on public.telegram_chat_logs for all to anon, authenticated using (true) with check (true);


-- -----------------------------------------------------------------------------
-- VERIFY — after all phases, this should only list the chats company policy.
-- -----------------------------------------------------------------------------
-- select tablename, policyname, roles, cmd, qual
-- from pg_policies where schemaname = 'public' order by tablename;

-- Every table must show rowsecurity = true:
-- select tablename, rowsecurity from pg_tables where schemaname = 'public' and not rowsecurity;

-- Functions that run with their owner's rights ignore RLS. Any row here that anon can execute is still an open door:
-- select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
-- where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute');

-- Views also ignore RLS unless security_invoker is set:
-- select viewname from pg_views where schemaname = 'public';


-- -----------------------------------------------------------------------------
-- PHASE E — vw_triage_export. A view ignores RLS unless security_invoker is on, so anon could still read every chat
-- with customer names, emails and phones through it (found 2026-12-24 after phases A-D).
-- -----------------------------------------------------------------------------
alter view public.vw_triage_export set (security_invoker = on);
revoke all on public.vw_triage_export from anon, authenticated;

-- ROLLBACK E:
-- alter view public.vw_triage_export set (security_invoker = off);
-- grant select on public.vw_triage_export to anon, authenticated;
