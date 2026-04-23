-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- ── Profiles ──────────────────────────────────────────────────────────────────
create table public.profiles (
  id uuid references auth.users(id) on delete cascade primary key,
  email text not null,
  name text not null default '',
  avatar_url text,
  age int not null default 25,
  gender text not null default 'other' check (gender in ('male','female','other')),
  height_cm numeric(5,1) not null default 170,
  weight_kg numeric(5,1) not null default 70,
  body_fat_pct numeric(4,1),
  activity_level text not null default 'moderate'
    check (activity_level in ('sedentary','light','moderate','active','very_active')),
  goal text not null default 'maintain'
    check (goal in ('lose_fat','maintain','build_muscle','recomp')),
  diet_type text not null default 'standard'
    check (diet_type in ('standard','vegetarian','vegan','keto','paleo','mediterranean')),
  dietary_restrictions text[] not null default '{}',
  meals_per_day int not null default 3 check (meals_per_day between 3 and 6),
  subscription_status text not null default 'trialing'
    check (subscription_status in ('active','trialing','inactive','canceled')),
  stripe_customer_id text,
  stripe_subscription_id text,
  onboarding_complete boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
create policy "Users can view own profile" on public.profiles for select using (auth.uid() = id);
create policy "Users can update own profile" on public.profiles for update using (auth.uid() = id);
create policy "Users can insert own profile" on public.profiles for insert with check (auth.uid() = id);

-- ── Body Metrics ───────────────────────────────────────────────────────────────
create table public.body_metrics (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  recorded_at timestamptz not null default now(),
  weight_kg numeric(5,1) not null,
  body_fat_pct numeric(4,1),
  muscle_mass_kg numeric(5,1),
  bmi numeric(4,1),
  source text not null default 'manual'
    check (source in ('apple_healthkit','oura','google_fit','renpho','manual'))
);

alter table public.body_metrics enable row level security;
create policy "Users access own body metrics" on public.body_metrics using (auth.uid() = user_id);

create index idx_body_metrics_user_date on public.body_metrics(user_id, recorded_at desc);

-- ── Foods ──────────────────────────────────────────────────────────────────────
create table public.foods (
  id text primary key,  -- barcode or uuid for custom
  name text not null,
  brand text,
  serving_size_g numeric(7,2) not null default 100,
  serving_description text not null default '100g',
  calories_per_100g numeric(7,2) not null default 0,
  protein_per_100g numeric(6,2) not null default 0,
  carbs_per_100g numeric(6,2) not null default 0,
  fat_per_100g numeric(6,2) not null default 0,
  fiber_per_100g numeric(6,2) not null default 0,
  alcohol_per_100g numeric(6,2),
  barcode text,
  source text not null default 'openfoodfacts'
    check (source in ('openfoodfacts','custom','usda')),
  created_at timestamptz not null default now()
);

-- Foods are read-only for all authenticated users (public nutrition data)
alter table public.foods enable row level security;
create policy "All authenticated users can read foods" on public.foods for select to authenticated using (true);
create policy "Service role can insert foods" on public.foods for insert to service_role with check (true);

create index idx_foods_name on public.foods using gin(to_tsvector('english', name));
create index idx_foods_barcode on public.foods(barcode);

-- ── Food Logs ──────────────────────────────────────────────────────────────────
create table public.food_logs (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  food_id text not null references public.foods(id),
  meal_slot text not null
    check (meal_slot in ('breakfast','morning_snack','lunch','afternoon_snack','dinner','evening_snack')),
  serving_qty numeric(6,2) not null default 1,
  serving_size_g numeric(7,2) not null,
  logged_at timestamptz not null default now(),
  -- Denormalized for fast aggregation
  calories numeric(7,2) not null default 0,
  protein_g numeric(6,2) not null default 0,
  carbs_g numeric(6,2) not null default 0,
  fat_g numeric(6,2) not null default 0,
  fiber_g numeric(6,2) not null default 0,
  alcohol_g numeric(6,2)
);

alter table public.food_logs enable row level security;
create policy "Users access own food logs" on public.food_logs using (auth.uid() = user_id);

create index idx_food_logs_user_date on public.food_logs(user_id, logged_at desc);

-- ── Meal Plans ─────────────────────────────────────────────────────────────────
create table public.meal_plans (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  date date not null,
  -- Targets
  target_calories int not null,
  target_protein_g numeric(6,1) not null,
  target_carbs_g numeric(6,1) not null,
  target_fat_g numeric(6,1) not null,
  target_fiber_g numeric(6,1) not null,
  -- Actuals (updated in real-time)
  actual_calories int not null default 0,
  actual_protein_g numeric(6,1) not null default 0,
  actual_carbs_g numeric(6,1) not null default 0,
  actual_fat_g numeric(6,1) not null default 0,
  actual_fiber_g numeric(6,1) not null default 0,
  actual_alcohol_g numeric(6,1) not null default 0,
  -- Meals (stored as JSONB array for flexibility)
  meals jsonb not null default '[]',
  adjustment_reason text,
  generated_at timestamptz not null default now(),
  last_adjusted_at timestamptz not null default now(),
  unique(user_id, date)
);

alter table public.meal_plans enable row level security;
create policy "Users access own meal plans" on public.meal_plans using (auth.uid() = user_id);

create index idx_meal_plans_user_date on public.meal_plans(user_id, date desc);

-- ── Health Signals ─────────────────────────────────────────────────────────────
create table public.health_signals (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  date date not null,
  sleep_hours numeric(4,1),
  sleep_quality int check (sleep_quality between 1 and 5),
  resting_heart_rate int,
  hrv numeric(5,1),
  steps int,
  active_calories int,
  illness_flag boolean not null default false,
  illness_severity int check (illness_severity between 1 and 3),
  stress_level int check (stress_level between 1 and 5),
  notes text,
  source text not null default 'manual'
    check (source in ('apple_healthkit','oura','google_fit','renpho','manual')),
  created_at timestamptz not null default now(),
  unique(user_id, date, source)
);

alter table public.health_signals enable row level security;
create policy "Users access own health signals" on public.health_signals using (auth.uid() = user_id);

create index idx_health_signals_user_date on public.health_signals(user_id, date desc);

-- ── Coach Messages ─────────────────────────────────────────────────────────────
create table public.coach_messages (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  plan_adjustment jsonb,
  created_at timestamptz not null default now()
);

alter table public.coach_messages enable row level security;
create policy "Users access own coach messages" on public.coach_messages using (auth.uid() = user_id);

create index idx_coach_messages_user on public.coach_messages(user_id, created_at desc);

-- ── Progress Snapshots ─────────────────────────────────────────────────────────
create table public.progress_snapshots (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  date date not null,
  weight_kg numeric(5,1),
  body_fat_pct numeric(4,1),
  calories_consumed int,
  calories_target int,
  adherence_pct int,
  created_at timestamptz not null default now(),
  unique(user_id, date)
);

alter table public.progress_snapshots enable row level security;
create policy "Users access own progress" on public.progress_snapshots using (auth.uid() = user_id);

create index idx_progress_user_date on public.progress_snapshots(user_id, date desc);

-- ── Trigger: auto-create profile on signup ─────────────────────────────────────
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
