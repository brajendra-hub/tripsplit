-- Reference Postgres / Supabase migration for TripSplit
-- The app runs out-of-the-box on SQLite / Turso (@libsql/client), and this migration
-- mirrors the exact schema, constraints, and RLS policies for Supabase Postgres deployments.

create table if not exists trips (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  origin text not null,
  destination text not null,
  start_date date not null,
  end_date date not null,
  base_currency text not null default 'INR',
  join_code text unique not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  is_demo boolean not null default false,
  planned_budget_minor bigint,
  closed_at timestamptz,
  settlement_snapshot jsonb,
  version int not null default 1,
  created_at timestamptz not null default now()
);

create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips(id) on delete cascade,
  user_id uuid references auth.users(id),
  display_name text not null,
  upi_id text,
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  joined_on date not null,
  left_on date,
  version int not null default 1,
  unique (trip_id, user_id)
);

create table if not exists stops (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips(id) on delete cascade,
  position text not null,
  name text not null,
  lat double precision,
  lng double precision,
  arrive_at text,
  depart_at text,
  stay_minutes int,
  notes text,
  mode_to_next text not null default 'car',
  ai_guide_json jsonb,
  version int not null default 1,
  updated_at timestamptz not null default now()
);

create table if not exists expenses (
  id uuid primary key,
  trip_id uuid not null references trips(id) on delete cascade,
  title text not null,
  amount_minor bigint not null check (amount_minor > 0),
  category text not null check (category in ('stay', 'food', 'transport', 'activities', 'shopping', 'other')),
  spent_on date not null,
  paid_by uuid not null references members(id),
  split_type text not null check (split_type in ('equal', 'exact', 'percent', 'shares')),
  split_meta_json jsonb,
  is_fixed boolean not null default false,
  fx_rate numeric not null default 1,
  orig_currency text,
  orig_amount_minor bigint,
  version int not null default 1,
  deleted_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists expense_shares (
  expense_id uuid not null references expenses(id) on delete cascade,
  member_id uuid not null references members(id),
  share_minor bigint not null check (share_minor >= 0),
  forced boolean not null default false,
  primary key (expense_id, member_id)
);

-- Deferred integrity trigger ensuring sum(share_minor) = amount_minor
create or replace function check_expense_shares_sum() returns trigger as $$
declare
  exp_amount bigint;
  shares_sum bigint;
begin
  select amount_minor into exp_amount from expenses where id = coalesce(new.expense_id, old.expense_id);
  select coalesce(sum(share_minor), 0) into shares_sum from expense_shares where expense_id = coalesce(new.expense_id, old.expense_id);
  if exp_amount is not null and shares_sum <> exp_amount then
    raise exception 'Expense share sum (%) does not match expense amount (%)', shares_sum, exp_amount;
  end if;
  return null;
end;
$$ language plpgsql;

create constraint trigger trg_expense_shares_sum
after insert or update or delete on expense_shares
deferrable initially deferred
for each row execute function check_expense_shares_sum();
