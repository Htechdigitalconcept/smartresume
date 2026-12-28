-- SmartResume built-in AI credits for Premium accounts.
-- Run in the Supabase SQL editor (or `supabase db push`). Safe to run again.
--
-- Premium plans get a monthly pool of built-in AI credits instead of the
-- free per-day allowance counted by the server limiter. The AI endpoint
-- (server/auth.ts + server/handler.ts) reads the balance from
-- `entitlements` and spends one credit per successful generation through
-- `spend_ai_credit`. Free accounts (once AI_REQUIRE_ENTITLEMENT=1) keep the
-- daily limiter path and never reach this function.
--
-- Granting rules: only the service role may create or upgrade a premium row.
-- An authenticated caller spending their own credit is clamped to their
-- existing plan, so nobody can mint themselves premium credits over the API.

alter table public.entitlements
  add column if not exists ai_credits int not null default 0,
  add column if not exists ai_credits_reset_at timestamptz;

create or replace function public.spend_ai_credit(p_user_id uuid, p_plan text, p_allowance int) returns int
language plpgsql security definer
set search_path = ''
as $$
declare
  v_plan text;
  v_status text;
  v_credits int;
  v_reset timestamptz;
  v_allowance int := greatest(coalesce(p_allowance, 500), 0);
  v_caller_plan text;
begin
  if p_user_id is null then
    return -1;
  end if;
  -- Users may only spend their own credits; the service role spends for anyone.
  if auth.uid() is not null and auth.uid() <> p_user_id then
    return -1;
  end if;
  -- Only the service role may grant a premium plan; authenticated callers are
  -- clamped to 'free' for row creation/upgrades (their existing premium row,
  -- granted by billing, is untouched below).
  v_caller_plan := case when auth.role() = 'service_role' then coalesce(nullif(p_plan, ''), 'free') else 'free' end;

  insert into public.entitlements (user_id, plan, status, ai_credits, ai_credits_reset_at)
  values (
    p_user_id,
    v_caller_plan,
    case when v_caller_plan in ('premium', 'pro') then 'active' else 'none' end,
    case when v_caller_plan in ('premium', 'pro') then v_allowance else 0 end,
    now() + interval '30 days'
  )
  on conflict (user_id) do nothing;

  select plan, status, ai_credits, ai_credits_reset_at
    into v_plan, v_status, v_credits, v_reset
    from public.entitlements
   where user_id = p_user_id
   for update;
  if not found then
    return -1;
  end if;

  -- Service-role upgrade path (billing webhook, or launch-mode auto-grant).
  if v_plan = 'free' and v_caller_plan in ('premium', 'pro') then
    v_plan := v_caller_plan;
    v_status := 'active';
    v_credits := v_allowance;
    v_reset := now() + interval '30 days';
  end if;

  if v_reset is null or v_reset <= now() then
    v_credits := v_allowance;
    v_reset := now() + interval '30 days';
  end if;

  if v_credits <= 0 then
    update public.entitlements
       set plan = v_plan, status = v_status, ai_credits = v_credits,
           ai_credits_reset_at = v_reset, updated_at = now()
     where user_id = p_user_id;
    return -1;
  end if;

  update public.entitlements
     set plan = v_plan, status = v_status, ai_credits = v_credits - 1,
         ai_credits_reset_at = v_reset, updated_at = now()
   where user_id = p_user_id
   returning ai_credits into v_credits;
  return v_credits;
end;
$$;

revoke all on function public.spend_ai_credit(uuid, text, int) from public, anon;
grant execute on function public.spend_ai_credit(uuid, text, int) to authenticated, service_role;
