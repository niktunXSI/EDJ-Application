-- Ideas clients share from Online Access. The portal feedback agent files each one in Client Product Insights,
-- and the agents report its progress back through /api/agent/ideas/{id}.
create table ideas (
  id text primary key,
  household_id text not null references households(id) on delete cascade,
  submitted_by text not null,
  body text not null,
  status text not null default 'received'
    check (status in ('received', 'filed', 'in_development', 'delivered', 'not_filed')),
  status_message text,
  cpi_request_id text,
  summary text,
  pr_url text,
  -- Hand-off to the feedback agent: 'pending' until it accepts the idea, 'skipped' when no agent is connected.
  dispatch_status text not null default 'pending' check (dispatch_status in ('pending', 'sent', 'skipped')),
  dispatch_attempts integer not null default 0,
  dispatch_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ideas_household_idx on ideas(household_id, created_at desc);

create table idea_events (
  id bigserial primary key,
  idea_id text not null references ideas(id) on delete cascade,
  status text not null,
  message text not null,
  created_at timestamptz not null default now()
);
create index idea_events_idea_idx on idea_events(idea_id, created_at);
