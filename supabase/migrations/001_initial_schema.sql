-- ============================================================================
-- SHAPELIFT — Schéma relationnel PostgreSQL / Supabase complet (V1)
-- Sécurité : Row Level Security (RLS) activé et strict sur CHAQUE table.
-- Les données privées (journal intime, repas, humeur, mensurations, check-ins)
-- sont strictement isolées par utilisatrice (même les administrateurs n'y ont
-- pas accès via RLS).
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Rôles & Profils
-- ----------------------------------------------------------------------------

create table if not exists public.roles (
  code text primary key,
  label text not null,
  description text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.user_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null check (char_length(display_name) between 1 and 80),
  role text not null default 'client' references public.roles (code),
  adult_confirmed boolean not null default false,
  health_notice_accepted boolean not null default false,
  terms_accepted boolean not null default false,
  marketing_consent boolean not null default false,
  data_consent_accepted boolean not null default false,
  reminders_consent_accepted boolean not null default false,
  onboarding_completed boolean not null default false,
  country text,
  timezone text default 'Europe/Paris',
  age_range text,
  program_id text check (program_id in ('objectif-forme-30', 'minceur-maison-90')),
  goal text check (goal in ('energy', 'habits', 'gentle_balance', 'joy_of_movement', 'organize')),
  preferred_moment text check (preferred_moment in ('matin', 'midi', 'soir')),
  pace text check (pace in ('doux', 'regulier', 'dynamique')),
  activity_level text check (activity_level in ('debutante', 'moderee', 'active')),
  diet text check (diet in ('tout', 'vegetarien')),
  allergies text[] not null default '{}',
  cooking_time_min integer check (cooking_time_min is null or cooking_time_min between 5 and 180),
  equipment text,
  reminder_time text default '08:30',
  reminder_channel text not null default 'none' check (reminder_channel in ('device', 'email', 'none')),
  gentle_mode boolean not null default false,
  gentle_mode_reason text default 'none' check (gentle_mode_reason in ('none', 'postpartum', 'eating_disorder_history', 'preference')),
  theme text not null default 'auto' check (theme in ('light', 'dark', 'auto')),
  sound_ambient_enabled boolean not null default false,
  sound_ambient_type text not null default 'rain' check (sound_ambient_type in ('rain', 'wind', 'birds')),
  rest_days_used_weeks text[] not null default '{}',
  weekly_habits_done text[] not null default '{}',
  completed_weeks integer[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Fonctions utilitaires sécurisées
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.has_role(target_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_profiles up
    where up.id = auth.uid()
      and up.role = any (target_roles)
  );
$$;

create or replace function public.prevent_profile_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.has_role(array['super_admin']) then
    if new.role is distinct from old.role then
      raise exception 'Modification du rôle non autorisée.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_user_profiles_updated_at on public.user_profiles;
create trigger trg_user_profiles_updated_at
  before update on public.user_profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_user_profiles_role_guard on public.user_profiles;
create trigger trg_user_profiles_role_guard
  before update on public.user_profiles
  for each row execute function public.prevent_profile_privilege_escalation();

-- ----------------------------------------------------------------------------
-- 2. Offres, Promotions, Droits d'accès & Paiements
-- ----------------------------------------------------------------------------

create table if not exists public.offers (
  id text primary key,
  tier text not null unique check (tier in ('essentiel', 'transformation', 'premium', 'club')),
  name text not null,
  tagline text not null,
  price_eur numeric(10, 2) not null check (price_eur >= 0),
  price_xof integer not null check (price_xof >= 0),
  duration_label text not null,
  duration_days integer not null check (duration_days > 0),
  billing_type text not null check (billing_type in ('one_time', 'monthly')),
  linked_program text not null check (linked_program in ('objectif-forme-30', 'minceur-maison-90')),
  active boolean not null default true,
  highlighted boolean not null default false,
  access_conditions text not null default '',
  features jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.coupons (
  code text primary key check (code ~ '^[A-Z0-9_-]{3,40}$'),
  discount_type text not null check (discount_type in ('percent', 'fixed_eur', 'fixed_xof')),
  discount_value numeric(10, 2) not null check (discount_value > 0),
  applicable_tiers text[] not null default array['essentiel', 'transformation', 'premium', 'club'],
  max_uses integer check (max_uses is null or max_uses > 0),
  used_count integer not null default 0 check (used_count >= 0),
  active boolean not null default true,
  expires_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  program text not null check (program in ('objectif-forme-30', 'minceur-maison-90')),
  plan_tier text not null check (plan_tier in ('essentiel', 'transformation', 'premium', 'club')),
  active boolean not null default true,
  source text not null check (source in ('access_code', 'admin_grant', 'email_grant', 'payment_webhook')),
  code text,
  expires_at timestamptz,
  granted_at timestamptz not null default now()
);

create index if not exists idx_entitlements_user_id on public.entitlements (user_id);

create table if not exists public.access_codes (
  code text primary key check (code ~ '^[A-Z0-9-]{6,40}$'),
  program text not null check (program in ('objectif-forme-30', 'minceur-maison-90')),
  plan_tier text not null check (plan_tier in ('essentiel', 'transformation', 'premium', 'club')),
  status text not null default 'active' check (status in ('active', 'redeemed', 'revoked', 'expired')),
  redeemed_by uuid references auth.users (id) on delete set null,
  redeemed_at timestamptz,
  expires_at timestamptz,
  note text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.email_grants (
  id uuid primary key default gen_random_uuid(),
  email_lower text not null,
  program text not null check (program in ('objectif-forme-30', 'minceur-maison-90')),
  plan_tier text not null check (plan_tier in ('essentiel', 'transformation', 'premium', 'club')),
  claimed boolean not null default false,
  claimed_by uuid references auth.users (id) on delete set null,
  claimed_at timestamptz,
  expires_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_email_grants_email on public.email_grants (email_lower);

create table if not exists public.payment_events (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  provider text not null,
  event_type text not null check (event_type in (
    'payment.succeeded',
    'payment.failed',
    'payment.refunded',
    'subscription.renewed',
    'subscription.canceled'
  )),
  program text check (program in ('objectif-forme-30', 'minceur-maison-90')),
  plan_tier text check (plan_tier in ('essentiel', 'transformation', 'premium', 'club')),
  amount_minor integer,
  currency text check (currency in ('EUR', 'XOF')),
  status text not null default 'received',
  customer_email_hash text,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. Programmes (30 jours & 12 semaines) & Recettes
-- ----------------------------------------------------------------------------

create table if not exists public.programs (
  id text primary key check (id in ('objectif-forme-30', 'minceur-maison-90')),
  title text not null,
  subtitle text not null,
  duration_days integer not null,
  description text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.program_phases (
  id uuid primary key default gen_random_uuid(),
  program_id text not null references public.programs (id) on delete cascade,
  phase_number integer not null check (phase_number between 1 and 12),
  title text not null,
  weeks_label text not null,
  objective text not null,
  summary text not null,
  unique (program_id, phase_number)
);

create table if not exists public.program_weeks (
  id uuid primary key default gen_random_uuid(),
  program_id text not null references public.programs (id) on delete cascade,
  phase_number integer not null,
  week_number integer not null check (week_number between 1 and 52),
  title text not null,
  focus text not null,
  nutrition_theme text not null default '',
  sport_theme text not null default '',
  habit_goal text not null default '',
  unique (program_id, week_number)
);

create table if not exists public.program_days (
  id uuid primary key default gen_random_uuid(),
  program_id text not null references public.programs (id) on delete cascade,
  day_number integer not null check (day_number between 1 and 365),
  title text not null,
  session_title text not null,
  duration_min integer not null check (duration_min between 5 and 120),
  intensity text not null default 'douce' check (intensity in ('douce', 'moderee')),
  gentle_alternative_title text,
  gentle_duration_min integer,
  nutrition_focus text not null,
  hydration_tip text not null,
  mindfulness_tip text not null,
  unique (program_id, day_number)
);

create table if not exists public.recipes (
  id text primary key,
  title text not null,
  category text not null,
  origin text check (origin in ('africaine', 'europeenne', 'internationale')),
  duration_min integer not null check (duration_min > 0),
  prep_time_min integer,
  cook_time_min integer,
  servings integer not null default 2 check (servings > 0),
  vegetarian boolean not null default false,
  express boolean not null default false,
  no_cook boolean not null default false,
  budget_friendly boolean not null default false,
  image_key text,
  summary text not null default '',
  ingredients jsonb not null default '[]'::jsonb,
  steps jsonb not null default '[]'::jsonb,
  allergens text[] not null default '{}',
  storage_tip text,
  substitutions text,
  kcal_per_serving integer,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 4. Données privées utilisatrices (AUCUN accès admin via RLS)
-- ----------------------------------------------------------------------------

create table if not exists public.favorite_recipes (
  user_id uuid not null references auth.users (id) on delete cascade,
  recipe_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);

create table if not exists public.meal_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  week_key text not null check (week_key ~ '^\d{4}-W\d{2}$'),
  slots jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (user_id, week_key)
);

create table if not exists public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  week_key text not null check (week_key ~ '^\d{4}-W\d{2}$'),
  checked_keys text[] not null default '{}',
  custom_items text[] not null default '{}',
  updated_at timestamptz not null default now(),
  unique (user_id, week_key)
);

create table if not exists public.meal_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date_key text not null check (date_key ~ '^\d{4}-\d{2}-\d{2}$'),
  time_label text not null check (char_length(time_label) <= 8),
  meal_type text not null check (meal_type in ('petit_dejeuner', 'dejeuner', 'collation', 'diner', 'boisson')),
  title text not null check (char_length(title) between 1 and 120),
  foods text not null check (char_length(foods) between 1 and 400),
  quantity_note text check (quantity_note is null or char_length(quantity_note) <= 120),
  comment text check (comment is null or char_length(comment) <= 300),
  families text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists idx_meal_logs_user_date on public.meal_logs (user_id, date_key desc);

create table if not exists public.daily_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date_key text not null check (date_key ~ '^\d{4}-\d{2}-\d{2}$'),
  meals_done boolean not null default false,
  movement_done boolean not null default false,
  water_done boolean not null default false,
  sleep_done boolean not null default false,
  energy_level integer not null default 3 check (energy_level between 1 and 5),
  mood text not null default 'Sereine' check (char_length(mood) <= 60),
  resting_day boolean not null default false,
  day_started boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, date_key)
);

create table if not exists public.workout_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date_key text not null check (date_key ~ '^\d{4}-\d{2}-\d{2}$'),
  circuit_id text not null,
  circuit_title text not null,
  duration_sec integer not null check (duration_sec >= 0),
  rpe integer not null check (rpe between 1 and 10),
  completed boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_workout_logs_user_date on public.workout_logs (user_id, date_key desc);

create table if not exists public.weekly_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  week_key text not null check (week_key ~ '^\d{4}-W\d{2}$'),
  energy_score integer check (energy_score is null or energy_score between 1 and 5),
  sleep_score integer check (sleep_score is null or sleep_score between 1 and 5),
  movement_score integer check (movement_score is null or movement_score between 1 and 5),
  habits_score integer check (habits_score is null or habits_score between 1 and 5),
  proud_note text,
  challenge_note text,
  next_week_focus text,
  optional_weight_kg numeric(5, 2) check (optional_weight_kg is null or optional_weight_kg between 25 and 350),
  optional_waist_cm numeric(5, 1) check (optional_waist_cm is null or optional_waist_cm between 40 and 250),
  optional_hips_cm numeric(5, 1) check (optional_hips_cm is null or optional_hips_cm between 50 and 250),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_key)
);

create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date_key text not null check (date_key ~ '^\d{4}-\d{2}-\d{2}$'),
  mood text not null check (char_length(mood) <= 60),
  gratitude text,
  thought_of_day text,
  free_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_journal_entries_user_date on public.journal_entries (user_id, date_key desc);

-- ----------------------------------------------------------------------------
-- 5. Communauté & Modération
-- ----------------------------------------------------------------------------

create table if not exists public.community_groups (
  id text primary key,
  name text not null,
  description text not null,
  premium_only boolean not null default false,
  sort_order integer not null default 0
);

create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  group_id text not null references public.community_groups (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  author_name text not null check (char_length(author_name) between 1 and 80),
  content text not null check (char_length(content) between 2 and 1200),
  tag text check (tag is null or char_length(tag) <= 40),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_community_posts_group on public.community_posts (group_id, created_at desc);

create table if not exists public.community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  author_name text not null check (char_length(author_name) between 1 and 80),
  content text not null check (char_length(content) between 1 and 600),
  created_at timestamptz not null default now()
);

create table if not exists public.community_reactions (
  post_id uuid not null references public.community_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  reaction_type text not null check (reaction_type in ('soutien', 'bravo', 'inspiration')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.community_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts (id) on delete cascade,
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reason text not null check (char_length(reason) between 2 and 240),
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed', 'action_taken')),
  resolved_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- ----------------------------------------------------------------------------
-- 6. Espace Premium (Rendez-vous), Newsletter & Analytique agrégée (sans PII)
-- ----------------------------------------------------------------------------

create table if not exists public.premium_appointments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_name text not null check (char_length(client_name) between 1 and 80),
  specialist_role text not null check (specialist_role in ('dietitian', 'coach', 'mindset')),
  requested_date text not null check (char_length(requested_date) <= 40),
  topic text not null check (char_length(topic) between 2 and 240),
  status text not null default 'requested' check (status in ('requested', 'confirmed', 'completed', 'canceled')),
  specialist_note text check (specialist_note is null or char_length(specialist_note) <= 1000),
  meeting_url text check (meeting_url is null or meeting_url ~ '^https://'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_premium_appointments_user on public.premium_appointments (user_id, created_at desc);

create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email_hash text not null unique,
  email_lower text,
  consent_granted boolean not null default true,
  unsubscribed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.analytics_metrics (
  id uuid primary key default gen_random_uuid(),
  metric_type text not null check (metric_type in ('habit_completed', 'workout_completed', 'recipe_view', 'week_active')),
  program_id text check (program_id in ('objectif-forme-30', 'minceur-maison-90')),
  recipe_id text,
  week_number integer check (week_number is null or week_number between 1 and 52),
  cohort_key text,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 7. Activation RLS & Politiques de sécurité strictes
-- ----------------------------------------------------------------------------

alter table public.roles enable row level security;
alter table public.user_profiles enable row level security;
alter table public.offers enable row level security;
alter table public.coupons enable row level security;
alter table public.entitlements enable row level security;
alter table public.access_codes enable row level security;
alter table public.email_grants enable row level security;
alter table public.payment_events enable row level security;
alter table public.programs enable row level security;
alter table public.program_phases enable row level security;
alter table public.program_weeks enable row level security;
alter table public.program_days enable row level security;
alter table public.recipes enable row level security;
alter table public.favorite_recipes enable row level security;
alter table public.meal_plans enable row level security;
alter table public.shopping_lists enable row level security;
alter table public.meal_logs enable row level security;
alter table public.daily_checkins enable row level security;
alter table public.workout_logs enable row level security;
alter table public.weekly_reviews enable row level security;
alter table public.journal_entries enable row level security;
alter table public.community_groups enable row level security;
alter table public.community_posts enable row level security;
alter table public.community_comments enable row level security;
alter table public.community_reactions enable row level security;
alter table public.community_reports enable row level security;
alter table public.premium_appointments enable row level security;
alter table public.newsletter_subscribers enable row level security;
alter table public.analytics_metrics enable row level security;

-- Rôles (lecture authentifiée)
drop policy if exists "roles_select_auth" on public.roles;
create policy "roles_select_auth" on public.roles for select to authenticated using (true);

-- Profils (propriétaire uniquement en lecture/écriture ; rôle protégé par trigger)
drop policy if exists "profiles_owner_all" on public.user_profiles;
drop policy if exists "profiles_owner_select" on public.user_profiles;
drop policy if exists "profiles_owner_insert" on public.user_profiles;
drop policy if exists "profiles_owner_update" on public.user_profiles;
drop policy if exists "profiles_owner_delete" on public.user_profiles;
create policy "profiles_owner_select" on public.user_profiles
  for select to authenticated using (auth.uid() = id);
create policy "profiles_owner_insert" on public.user_profiles
  for insert to authenticated with check (auth.uid() = id and role = 'client');
create policy "profiles_owner_update" on public.user_profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy "profiles_owner_delete" on public.user_profiles
  for delete to authenticated using (auth.uid() = id);

drop policy if exists "profiles_admin_select" on public.user_profiles;
create policy "profiles_admin_select" on public.user_profiles
  for select to authenticated
  using (public.has_role(array['super_admin', 'admin', 'support']));

-- Catalogue public (offres, programmes, phases, groupes communautaires)
drop policy if exists "offers_public_read" on public.offers;
create policy "offers_public_read" on public.offers for select to anon, authenticated using (active = true or public.has_role(array['super_admin', 'admin']));
drop policy if exists "offers_admin_write" on public.offers;
create policy "offers_admin_write" on public.offers for all to authenticated using (public.has_role(array['super_admin', 'admin'])) with check (public.has_role(array['super_admin', 'admin']));

drop policy if exists "programs_public_read" on public.programs;
create policy "programs_public_read" on public.programs for select to anon, authenticated using (active = true);
drop policy if exists "programs_admin_write" on public.programs;
create policy "programs_admin_write" on public.programs for all to authenticated using (public.has_role(array['super_admin', 'admin', 'content_manager'])) with check (public.has_role(array['super_admin', 'admin', 'content_manager']));

drop policy if exists "phases_public_read" on public.program_phases;
create policy "phases_public_read" on public.program_phases for select to anon, authenticated using (true);
drop policy if exists "phases_admin_write" on public.program_phases;
create policy "phases_admin_write" on public.program_phases for all to authenticated using (public.has_role(array['super_admin', 'admin', 'content_manager'])) with check (public.has_role(array['super_admin', 'admin', 'content_manager']));

drop policy if exists "weeks_auth_read" on public.program_weeks;
create policy "weeks_auth_read" on public.program_weeks for select to authenticated using (true);
drop policy if exists "weeks_admin_write" on public.program_weeks;
create policy "weeks_admin_write" on public.program_weeks for all to authenticated using (public.has_role(array['super_admin', 'admin', 'content_manager'])) with check (public.has_role(array['super_admin', 'admin', 'content_manager']));

drop policy if exists "days_auth_read" on public.program_days;
create policy "days_auth_read" on public.program_days for select to authenticated using (true);
drop policy if exists "days_admin_write" on public.program_days;
create policy "days_admin_write" on public.program_days for all to authenticated using (public.has_role(array['super_admin', 'admin', 'content_manager'])) with check (public.has_role(array['super_admin', 'admin', 'content_manager']));

drop policy if exists "recipes_auth_read" on public.recipes;
create policy "recipes_auth_read" on public.recipes for select to authenticated using (active = true or public.has_role(array['super_admin', 'admin', 'content_manager', 'dietitian']));
drop policy if exists "recipes_admin_write" on public.recipes;
create policy "recipes_admin_write" on public.recipes for all to authenticated using (public.has_role(array['super_admin', 'admin', 'content_manager', 'dietitian'])) with check (public.has_role(array['super_admin', 'admin', 'content_manager', 'dietitian']));

-- Droits d'accès, coupons, codes, paiements (admin / serveur uniquement)
drop policy if exists "entitlements_owner_read" on public.entitlements;
create policy "entitlements_owner_read" on public.entitlements for select to authenticated using (auth.uid() = user_id);
drop policy if exists "entitlements_admin_all" on public.entitlements;
create policy "entitlements_admin_all" on public.entitlements for all to authenticated using (public.has_role(array['super_admin', 'admin'])) with check (public.has_role(array['super_admin', 'admin']));

drop policy if exists "coupons_admin_all" on public.coupons;
create policy "coupons_admin_all" on public.coupons for all to authenticated using (public.has_role(array['super_admin', 'admin'])) with check (public.has_role(array['super_admin', 'admin']));

drop policy if exists "access_codes_admin_all" on public.access_codes;
create policy "access_codes_admin_all" on public.access_codes for all to authenticated using (public.has_role(array['super_admin', 'admin', 'support'])) with check (public.has_role(array['super_admin', 'admin', 'support']));

drop policy if exists "email_grants_admin_all" on public.email_grants;
create policy "email_grants_admin_all" on public.email_grants for all to authenticated using (public.has_role(array['super_admin', 'admin', 'support'])) with check (public.has_role(array['super_admin', 'admin', 'support']));

drop policy if exists "payment_events_admin_read" on public.payment_events;
create policy "payment_events_admin_read" on public.payment_events for select to authenticated using (public.has_role(array['super_admin', 'admin']));

drop policy if exists "newsletter_admin_read" on public.newsletter_subscribers;
create policy "newsletter_admin_read" on public.newsletter_subscribers for select to authenticated using (public.has_role(array['super_admin', 'admin']));

-- Tables privées utilisatrices : STRICTEMENT auth.uid() = user_id
drop policy if exists "favorites_owner_all" on public.favorite_recipes;
create policy "favorites_owner_all" on public.favorite_recipes for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "meal_plans_owner_all" on public.meal_plans;
create policy "meal_plans_owner_all" on public.meal_plans for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "shopping_lists_owner_all" on public.shopping_lists;
create policy "shopping_lists_owner_all" on public.shopping_lists for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "meal_logs_owner_all" on public.meal_logs;
create policy "meal_logs_owner_all" on public.meal_logs for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "daily_checkins_owner_all" on public.daily_checkins;
create policy "daily_checkins_owner_all" on public.daily_checkins for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "workout_logs_owner_all" on public.workout_logs;
create policy "workout_logs_owner_all" on public.workout_logs for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "weekly_reviews_owner_all" on public.weekly_reviews;
create policy "weekly_reviews_owner_all" on public.weekly_reviews for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "journal_entries_owner_all" on public.journal_entries;
create policy "journal_entries_owner_all" on public.journal_entries for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Communauté & modération
drop policy if exists "groups_public_read" on public.community_groups;
create policy "groups_public_read" on public.community_groups for select to anon, authenticated using (true);

drop policy if exists "posts_auth_read" on public.community_posts;
create policy "posts_auth_read" on public.community_posts for select to authenticated using (hidden = false or public.has_role(array['super_admin', 'admin', 'moderator']));
drop policy if exists "posts_auth_insert" on public.community_posts;
create policy "posts_auth_insert" on public.community_posts for insert to authenticated with check (auth.uid() = author_id and hidden = false);
drop policy if exists "posts_owner_or_mod_delete" on public.community_posts;
create policy "posts_owner_or_mod_delete" on public.community_posts for delete to authenticated using (auth.uid() = author_id or public.has_role(array['super_admin', 'admin', 'moderator']));
drop policy if exists "posts_mod_update" on public.community_posts;
create policy "posts_mod_update" on public.community_posts for update to authenticated using (public.has_role(array['super_admin', 'admin', 'moderator']));

drop policy if exists "comments_auth_read" on public.community_comments;
create policy "comments_auth_read" on public.community_comments for select to authenticated using (true);
drop policy if exists "comments_auth_insert" on public.community_comments;
create policy "comments_auth_insert" on public.community_comments for insert to authenticated with check (auth.uid() = author_id);
drop policy if exists "comments_owner_or_mod_delete" on public.community_comments;
create policy "comments_owner_or_mod_delete" on public.community_comments for delete to authenticated using (auth.uid() = author_id or public.has_role(array['super_admin', 'admin', 'moderator']));

drop policy if exists "reactions_auth_read" on public.community_reactions;
create policy "reactions_auth_read" on public.community_reactions for select to authenticated using (true);
drop policy if exists "reactions_owner_all" on public.community_reactions;
create policy "reactions_owner_all" on public.community_reactions for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "reports_auth_insert" on public.community_reports;
create policy "reports_auth_insert" on public.community_reports for insert to authenticated with check (auth.uid() = reporter_id and status = 'open');
drop policy if exists "reports_mod_all" on public.community_reports;
create policy "reports_mod_all" on public.community_reports for select to authenticated using (public.has_role(array['super_admin', 'admin', 'moderator']));
drop policy if exists "reports_mod_update" on public.community_reports;
create policy "reports_mod_update" on public.community_reports for update to authenticated using (public.has_role(array['super_admin', 'admin', 'moderator']));

-- Rendez-vous Premium
drop policy if exists "appointments_owner_read" on public.premium_appointments;
create policy "appointments_owner_read" on public.premium_appointments for select to authenticated using (auth.uid() = user_id);
drop policy if exists "appointments_owner_insert" on public.premium_appointments;
create policy "appointments_owner_insert" on public.premium_appointments for insert to authenticated with check (auth.uid() = user_id and status = 'requested');
drop policy if exists "appointments_owner_cancel" on public.premium_appointments;
create policy "appointments_owner_cancel" on public.premium_appointments for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id and status = 'canceled');
drop policy if exists "appointments_staff_all" on public.premium_appointments;
create policy "appointments_staff_all" on public.premium_appointments for all to authenticated using (public.has_role(array['super_admin', 'admin', 'dietitian', 'coach'])) with check (public.has_role(array['super_admin', 'admin', 'dietitian', 'coach']));

-- Analytique agrégée sans PII
drop policy if exists "analytics_auth_insert" on public.analytics_metrics;
create policy "analytics_auth_insert" on public.analytics_metrics for insert to authenticated with check (true);
drop policy if exists "analytics_admin_read" on public.analytics_metrics;
create policy "analytics_admin_read" on public.analytics_metrics for select to authenticated using (public.has_role(array['super_admin', 'admin']));

-- ----------------------------------------------------------------------------
-- 8. Données initiales (idempotentes)
-- ----------------------------------------------------------------------------

insert into public.roles (code, label, description) values
  ('super_admin', 'Super Administratrice', 'Accès complet à la configuration, aux rôles et à la facturation.'),
  ('admin', 'Administratrice', 'Gestion des offres, membres, codes d’accès et statistiques agrégées.'),
  ('content_manager', 'Responsable Contenu', 'Gestion des programmes, recettes, articles et ressources.'),
  ('dietitian', 'Diététicienne', 'Validation nutritionnelle et suivi des rendez-vous Premium.'),
  ('coach', 'Coach Sportive', 'Séances guidées et rendez-vous individuels Premium.'),
  ('moderator', 'Modératrice', 'Modération de la communauté et traitement des signalements.'),
  ('support', 'Support Client', 'Aide à l’accès, déblocages et assistance technique.'),
  ('client', 'Membre', 'Accès à l’espace personnel selon la formule active.')
on conflict (code) do nothing;

insert into public.offers (id, tier, name, tagline, price_eur, price_xof, duration_label, duration_days, billing_type, linked_program, active, highlighted, access_conditions, features) values
  ('essentiel', 'essentiel', 'ESSENTIEL', 'Une première expérience accessible pour poser des bases sereines.', 19, 12500, '30 jours · Accès aux guides inclus', 30, 'one_time', 'objectif-forme-30', true, false, 'Paiement unique via prestataire externe, activation par code ou e-mail.', '["Programme de démarrage de 30 jours","Ebooks éducatifs & guide d’alimentation équilibrée","Bibliothèque de recettes (dont africaines & économiques)","Programme sportif débutant & marches guidées","Templates PDF imprimables & journal d’habitudes","Accès communautaire limité (lecture & charte)"]'::jsonb),
  ('transformation', 'transformation', 'TRANSFORMATION', 'L’expérience complète SHAPELIFT pour ancrer des habitudes durables.', 59, 39000, '90 jours · 12 semaines guidées', 90, 'one_time', 'minceur-maison-90', true, true, 'Paiement unique pour 90 jours, renouvelable ensuite via Shapelift Club.', '["Tout le contenu de l’offre ESSENTIEL","Programme structuré complet de 12 semaines (3 phases)","Application SaaS complète & Mon Jardin interactif","Suivi alimentaire, journal des repas & bilans hebdomadaires","Planificateur de menus & liste de courses par rayon","Accès complet à la communauté & défis mensuels","Coach IA éducatif (15 messages/jour, cadre non médical)"]'::jsonb),
  ('premium', 'premium', 'PREMIUM', 'Un accompagnement humain rapproché avec des intervenants qualifiés.', 149, 98000, '90 jours · Accompagnement renforcé', 90, 'one_time', 'minceur-maison-90', true, false, 'Créneaux de rendez-vous et qualifications des intervenants précisés avant confirmation. Accompagnement non médical.', '["Tout le contenu de l’offre TRANSFORMATION","Bilan initial personnalisé & plan d’organisation","Espace Premium : réservation de rendez-vous individuels","Comptes rendus partagés & suivi renforcé","Accès au groupe privé Premium","Bilan final & plan de continuité après les 90 jours"]'::jsonb),
  ('club', 'club', 'SHAPELIFT CLUB', 'Abonnement facultatif de continuité pour garder ton élan.', 12, 7900, 'Mensuel · Sans engagement', 30, 'monthly', 'minceur-maison-90', true, false, 'Résiliable à tout moment avant la prochaine échéance.', '["Accès continu à l’application & Mon Jardin","Nouvelles recettes & bibliothèque évolutive","Défis mensuels & communauté complète","Coach IA éducatif & bilans mensuels"]'::jsonb)
on conflict (id) do nothing;

insert into public.programs (id, title, subtitle, duration_days, description) values
  ('objectif-forme-30', 'Objectif Forme — 30 jours', 'Poser des bases douces et réalistes', 30, 'Un mois pour installer quatre repères quotidiens simples, des marches et circuits accessibles sans matériel.'),
  ('minceur-maison-90', 'Transformation — 12 semaines', '3 phases pour ancrer des habitudes durables', 90, 'Un parcours complet de 12 semaines combinant alimentation apaisée, mouvement progressif, organisation et autonomie.')
on conflict (id) do nothing;

insert into public.program_phases (program_id, phase_number, title, weeks_label, objective, summary) values
  ('minceur-maison-90', 1, 'Reprendre le contrôle', 'Semaines 1 à 4', 'Comprendre tes habitudes et créer tes premières routines.', 'Observer ton point de départ sans jugement, maîtriser les bases de l’assiette équilibrée et installer tes premiers repères de mouvement.'),
  ('minceur-maison-90', 2, 'Construire de nouvelles habitudes', 'Semaines 5 à 8', 'Développer une meilleure régularité au quotidien.', 'Optimiser tes courses, diversifier ta cuisine, progresser en forme physique et déjouer les baisses de motivation.'),
  ('minceur-maison-90', 3, 'Devenir autonome', 'Semaines 9 à 12', 'Consolider tes acquis sur le long terme.', 'Gérer les sorties, les imprévus et les semaines chargées afin de conserver ton équilibre en toute liberté.')
on conflict (program_id, phase_number) do nothing;

insert into public.program_weeks (program_id, phase_number, week_number, title, focus) values
  ('minceur-maison-90', 1, 1, 'Faire le point avec douceur', 'Observer tes rythmes actuels et poser un objectif réaliste.'),
  ('minceur-maison-90', 1, 2, 'Les bases de l’assiette équilibrée', 'Composer des repas variés sans restriction ni calcul obligatoire.'),
  ('minceur-maison-90', 1, 3, 'Hydratation & énergie quotidienne', 'Installer des repères simples d’eau, de tisanes et de sommeil.'),
  ('minceur-maison-90', 1, 4, 'Premières routines de mouvement', 'Ancrer 2 à 3 séances douces ou marches guidées dans la semaine.'),
  ('minceur-maison-90', 2, 5, 'Planifier sa semaine sans pression', 'Utiliser le planificateur et la liste de courses par rayon.'),
  ('minceur-maison-90', 2, 6, 'Cuisine simple, locale & économique', 'Préparer des plats savoureux africains et européens à petit budget.'),
  ('minceur-maison-90', 2, 7, 'Progression & souffle', 'Découvrir les variantes intermédiaires à ton propre rythme.'),
  ('minceur-maison-90', 2, 8, 'Traverser les baisses de motivation', 'S’appuyer sur le jour de repos offert et le bilan de mi-parcours.'),
  ('minceur-maison-90', 3, 9, 'Gérer les sorties & repas festifs', 'Profiter des moments conviviaux sans culpabilité.'),
  ('minceur-maison-90', 3, 10, 'Adapter son programme aux imprévus', 'Utiliser les recettes express et séances courtes de 10 minutes.'),
  ('minceur-maison-90', 3, 11, 'Consolider sa confiance', 'Mesurer le chemin parcouru sur l’énergie, le sommeil et la régularité.'),
  ('minceur-maison-90', 3, 12, 'Bilan final & plan de liberté', 'Construire ton rythme autonome après les 90 jours.')
on conflict (program_id, week_number) do nothing;

insert into public.community_groups (id, name, description, premium_only, sort_order) values
  ('bienvenue', 'Bienvenue & présentations', 'Fais connaissance avec la communauté et partage ton intention du moment.', false, 1),
  ('victoires', 'Petites victoires', 'Célèbre chaque pas accompli : une marche, un repas maison, une bonne nuit.', false, 2),
  ('recettes', 'Idées recettes & batch cooking', 'Échange tes adaptations africaines, européennes et astuces petit budget.', false, 3),
  ('mouvement', 'Mouvement & marches', 'Encourage-toi sur les séances guidées et les marches actives.', false, 4),
  ('entraide', 'Entraide & questions', 'Pose tes questions d’organisation quotidienne (hors sujets médicaux).', false, 5),
  ('defis', 'Défis mensuels', 'Participe aux petits défis bienveillants collectifs de chaque mois.', false, 6),
  ('premium', 'Cercle privé Premium', 'Espace réservé aux membres de l’accompagnement Premium.', true, 7)
on conflict (id) do nothing;
