-- Core schema: people, content, YouTube, measurement, money.
-- Every table has row level security on. Three kinds of caller exist:
--   anon           a visitor
--   authenticated  a signed-in member, or staff when profiles.role is editor/admin
--   service_role   the server only (secret key), which bypasses policies

create extension if not exists citext with schema extensions;

-- ---------------------------------------------------------------- types
create type public.member_role   as enum ('member', 'editor', 'admin');
create type public.contact_stage as enum ('subscriber', 'member', 'engaged', 'lead', 'customer', 'dormant');
create type public.video_status  as enum ('idea', 'scripted', 'production', 'ready', 'scheduled', 'published', 'archived');
create type public.resource_kind as enum ('prompt', 'document', 'template', 'link');
create type public.access_level  as enum ('public', 'member', 'paid');
create type public.deal_kind     as enum ('sponsorship', 'consultancy', 'workshop', 'programme', 'speaking', 'other');
create type public.deal_stage    as enum ('new', 'talking', 'proposal', 'won', 'lost');
create type public.income_kind   as enum ('sponsorship', 'workshop', 'programme', 'membership', 'consultancy', 'affiliate', 'speaking', 'other');

-- ---------------------------------------------------------------- people
create table public.contacts (
  id                uuid primary key default gen_random_uuid(),
  email             extensions.citext not null unique check (length(email::text) between 3 and 254),
  full_name         text check (length(full_name) <= 120),
  organisation      text check (length(organisation) <= 160),
  job_title         text check (length(job_title) <= 120),
  youtube_handle    text check (length(youtube_handle) <= 100),
  stage             public.contact_stage not null default 'subscriber',
  tags              text[] not null default '{}',
  source            text not null default 'direct',
  utm_medium        text,
  utm_campaign      text,
  landing_path      text,
  -- Marketing consent is separate from membership, and records what was agreed to.
  marketing_consent boolean not null default false,
  consent_at        timestamptz,
  consent_wording   text,
  consent_source    text,
  unsubscribed_at   timestamptz,
  unsubscribe_token uuid not null default gen_random_uuid() unique,
  confirmed_at      timestamptz,
  last_seen_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint consent_is_recorded check (not marketing_consent or (consent_at is not null and consent_wording is not null))
);
create index on public.contacts (stage);
create index on public.contacts (created_at desc);

create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  contact_id uuid not null unique references public.contacts (id) on delete cascade,
  role       public.member_role not null default 'member',
  plan       public.access_level not null default 'member' check (plan <> 'public'),
  created_at timestamptz not null default now()
);

create table public.contact_notes (
  id         uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts (id) on delete cascade,
  body       text not null check (length(body) between 1 and 5000),
  author     uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.contact_notes (contact_id, created_at desc);

-- What a known person did. Anonymous traffic goes to site_events instead.
create table public.contact_events (
  id         bigint generated always as identity primary key,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  kind       text not null check (kind in ('joined', 'confirmed', 'signed_in', 'video_opened', 'resource_opened', 'consent_given', 'consent_withdrawn', 'enquiry')),
  detail     jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.contact_events (contact_id, created_at desc);
create index on public.contact_events (kind, created_at);

-- ---------------------------------------------------------------- content
create table public.videos (
  id            uuid primary key default gen_random_uuid(),
  number        int not null unique check (number > 0),
  slug          text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title         text not null check (length(title) between 1 and 100),
  summary       text not null default '',
  level         text not null default 'Start here',
  minutes       numeric(5, 1),
  what_worked   text not null default '',
  what_didnt    text not null default '',
  the_tension   text not null default '',
  status        public.video_status not null default 'idea',
  youtube_id    text unique check (youtube_id ~ '^[A-Za-z0-9_-]{6,20}$'),
  publish_at    timestamptz,
  published_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Working material kept apart so that a public read of videos can never expose it.
create table public.video_production (
  video_id            uuid primary key references public.videos (id) on delete cascade,
  script              text not null default '',
  description         text not null default '',
  tags                text[] not null default '{}',
  chapters            text not null default '',
  first_comment       text not null default '',
  first_comment_id    text,
  synthetic_media     boolean not null default true,
  paid_placement      boolean not null default false,
  updated_at          timestamptz not null default now()
);

create table public.resources (
  id           uuid primary key default gen_random_uuid(),
  video_id     uuid references public.videos (id) on delete cascade,
  kind         public.resource_kind not null,
  title        text not null check (length(title) between 1 and 200),
  description  text not null default '',
  body         text,
  url          text check (url ~ '^https://'),
  storage_path text unique,
  access       public.access_level not null default 'member',
  position     int not null default 0,
  live         boolean not null default true,
  created_at   timestamptz not null default now(),
  -- None of the three means it has been announced but isn't made yet.
  constraint one_form check (num_nonnulls(body, url, storage_path) <= 1)
);
create index on public.resources (video_id, position);

-- ---------------------------------------------------------------- YouTube
create table public.youtube_connection (
  id                boolean primary key default true check (id),
  channel_id        text not null,
  channel_title     text not null,
  channel_handle    text,
  refresh_token_enc text not null,
  scopes            text not null,
  connected_at      timestamptz not null default now(),
  last_sync_at      timestamptz,
  last_sync_error   text,
  revenue_available boolean not null default false
);

create table public.publish_jobs (
  id             uuid primary key default gen_random_uuid(),
  video_id       uuid not null references public.videos (id) on delete cascade,
  status         text not null default 'uploading' check (status in ('uploading', 'processing', 'done', 'failed', 'cancelled')),
  file_name      text not null,
  file_type      text not null,
  file_size      bigint not null check (file_size > 0),
  bytes_sent     bigint not null default 0,
  upload_url_enc text,
  error          text,
  requested_by   uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  finished_at    timestamptz
);
create index on public.publish_jobs (video_id, created_at desc);

create table public.youtube_channel_daily (
  day                date primary key,
  views              bigint not null default 0,
  engaged_views      bigint,
  minutes_watched    bigint not null default 0,
  subscribers_gained int not null default 0,
  subscribers_lost   int not null default 0,
  likes              int not null default 0,
  comments           int not null default 0,
  shares             int not null default 0,
  -- Null means YouTube did not report money (not monetised), which is not the same as zero.
  revenue            numeric(12, 4),
  ad_revenue         numeric(12, 4),
  synced_at          timestamptz not null default now()
);

create table public.youtube_video_stats (
  video_id         uuid primary key references public.videos (id) on delete cascade,
  views            bigint not null default 0,
  likes            bigint not null default 0,
  comments         bigint not null default 0,
  minutes_watched  bigint,
  avg_view_percent numeric(5, 2),
  subscribers_gained int,
  revenue          numeric(12, 4),
  synced_at        timestamptz not null default now()
);

create table public.youtube_channel_totals (
  day         date primary key,
  subscribers bigint,
  views       bigint not null,
  videos      int not null
);

-- YouTube only shows subscribers who chose to be public, and never an email address.
-- Its policies allow this list to be kept for 30 days unless refreshed.
create table public.youtube_public_subscribers (
  channel_id    text primary key,
  title         text not null,
  subscribed_at timestamptz,
  fetched_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------- measurement
-- Cookieless. visitor_day is a hash that changes every day and can't be linked across days.
create table public.site_events (
  id           bigint generated always as identity primary key,
  kind         text not null check (kind in ('page_view', 'subscribe_click', 'watch_click', 'join_started', 'join_confirmed', 'resource_opened', 'enquiry')),
  path         text not null default '/' check (length(path) <= 300),
  source       text not null default 'direct' check (length(source) <= 80),
  utm_medium   text check (length(utm_medium) <= 80),
  utm_campaign text check (length(utm_campaign) <= 120),
  visitor_day  text,
  created_at   timestamptz not null default now()
);
create index on public.site_events (created_at);
create index on public.site_events (kind, created_at);

create table public.rate_limits (
  bucket  text not null,
  window_start timestamptz not null,
  hits    int not null default 1,
  primary key (bucket, window_start)
);

-- ---------------------------------------------------------------- money
create table public.deals (
  id          uuid primary key default gen_random_uuid(),
  contact_id  uuid references public.contacts (id) on delete set null,
  title       text not null check (length(title) between 1 and 200),
  kind        public.deal_kind not null,
  stage       public.deal_stage not null default 'new',
  value       numeric(12, 2) check (value >= 0),
  next_step   text not null default '',
  next_date   date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.income (
  id          uuid primary key default gen_random_uuid(),
  received_on date not null,
  kind        public.income_kind not null,
  amount      numeric(12, 2) not null,
  description text not null default '',
  deal_id     uuid references public.deals (id) on delete set null,
  created_at  timestamptz not null default now()
);

create table public.costs (
  id          uuid primary key default gen_random_uuid(),
  spent_on    date not null,
  amount      numeric(12, 2) not null check (amount > 0),
  description text not null check (length(description) between 1 and 200),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------- email
create table public.campaigns (
  id         uuid primary key default gen_random_uuid(),
  subject    text not null check (length(subject) between 1 and 200),
  body       text not null check (length(body) between 1 and 20000),
  status     text not null default 'draft' check (status in ('draft', 'sending', 'sent')),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create table public.campaign_recipients (
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  contact_id  uuid not null references public.contacts (id) on delete cascade,
  status      text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed', 'skipped')),
  error       text,
  sent_at     timestamptz,
  primary key (campaign_id, contact_id)
);
create index on public.campaign_recipients (status);

-- ---------------------------------------------------------------- settings
create table public.site_settings (
  id            boolean primary key default true check (id),
  brand_name    text not null default 'Channel name to come' check (length(brand_name) between 1 and 60),
  tagline       text not null default 'How a real organisation runs on AI, one job at a time.' check (length(tagline) <= 160),
  subtitle      text not null default '' check (length(subtitle) <= 70), -- beside the name: what it is and who it is for
  search_title  text not null default '' check (length(search_title) <= 70), -- after the name in search results
  search_description text not null default '' check (length(search_description) <= 200),
  headline      text not null default '' check (length(headline) <= 200), -- ~~struck out~~ and **emphasised**
  intro         text not null default 'Short, plain videos for people who run things. Each one shows a single job being done on screen, gives you the prompt to copy, and says what went wrong.',
  presenter     text not null default '',
  about         text not null default '',
  look          text not null default 'plain' check (look ~ '^[a-z0-9-]+$'),
  contact_email text not null default '',
  legal_name    text not null default '',
  legal_address text not null default '',
  currency      text not null default 'GBP' check (currency ~ '^[A-Z]{3}$'),
  updated_at    timestamptz not null default now()
);
insert into public.site_settings default values;

-- Brand looks live here, not in the code, so names under consideration stay private until one is chosen.
create table public.looks (
  slug  text primary key check (slug ~ '^[a-z0-9-]+$'),
  data  jsonb not null,
  css   text not null default '',
  art   text not null default ''
);

-- ---------------------------------------------------------------- helpers
create function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role in ('editor', 'admin'));
$$;
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin');
$$;
create function public.my_contact_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select contact_id from public.profiles where id = (select auth.uid());
$$;
create function public.can_open(level public.access_level) returns boolean
language sql stable security definer set search_path = '' as $$
  select case level
    when 'public' then true
    when 'member' then exists (select 1 from public.profiles where id = (select auth.uid()))
    else exists (select 1 from public.profiles where id = (select auth.uid()) and (plan = 'paid' or role in ('editor', 'admin')))
  end;
$$;
create function public.video_is_live(v public.videos) returns boolean
language sql stable set search_path = '' as $$
  select v.status = 'published' or (v.status = 'scheduled' and v.publish_at <= now());
$$;

create function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger touch before update on public.contacts         for each row execute function public.touch_updated_at();
create trigger touch before update on public.videos           for each row execute function public.touch_updated_at();
create trigger touch before update on public.video_production for each row execute function public.touch_updated_at();
create trigger touch before update on public.deals            for each row execute function public.touch_updated_at();
create trigger touch before update on public.site_settings    for each row execute function public.touch_updated_at();

create function public.add_production_row() returns trigger language plpgsql security definer set search_path = '' as $$
begin insert into public.video_production (video_id) values (new.id) on conflict do nothing; return new; end $$;
create trigger add_production after insert on public.videos for each row execute function public.add_production_row();

-- When someone proves they own an email address, they become a member and the CRM knows it.
create function public.on_email_confirmed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cid uuid;
begin
  if new.email is null or new.email_confirmed_at is null then return new; end if;
  if tg_op = 'UPDATE' and old.email_confirmed_at is not null and old.email is not distinct from new.email then return new; end if;

  select contact_id into cid from public.profiles where id = new.id;
  if cid is not null then
    update public.contacts set email = new.email where id = cid;
    return new;
  end if;

  insert into public.contacts (email, confirmed_at, stage) values (new.email, now(), 'member')
  on conflict (email) do update
    set confirmed_at = coalesce(public.contacts.confirmed_at, now()),
        stage = case when public.contacts.stage = 'subscriber' then 'member'::public.contact_stage else public.contacts.stage end
  returning id into cid;
  insert into public.profiles (id, contact_id) values (new.id, cid);
  insert into public.contact_events (contact_id, kind) values (cid, 'confirmed');
  return new;
end $$;
create trigger on_email_confirmed after insert or update of email, email_confirmed_at on auth.users
  for each row execute function public.on_email_confirmed();

-- A member edits only these fields of their own record.
create function public.update_my_details(p_name text, p_organisation text, p_job_title text, p_youtube text, p_consent boolean, p_wording text)
returns void language plpgsql security definer set search_path = '' as $$
declare cid uuid := public.my_contact_id(); had boolean;
begin
  if cid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select marketing_consent into had from public.contacts where id = cid for update;
  update public.contacts set
    full_name = nullif(trim(p_name), ''), organisation = nullif(trim(p_organisation), ''),
    job_title = nullif(trim(p_job_title), ''), youtube_handle = nullif(trim(p_youtube), ''),
    marketing_consent = p_consent,
    consent_at      = case when p_consent and not had then now() else consent_at end,
    consent_wording = case when p_consent and not had then p_wording else consent_wording end,
    consent_source  = case when p_consent and not had then 'account page' else consent_source end,
    unsubscribed_at = case when p_consent then null when had then now() else unsubscribed_at end
  where id = cid;
  if p_consent <> had then
    insert into public.contact_events (contact_id, kind) values (cid, case when p_consent then 'consent_given' else 'consent_withdrawn' end);
  end if;
end $$;

-- What a member may see about themselves. Stage, tags and notes are the team's working labels.
create function public.my_details() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('email', email, 'full_name', full_name, 'organisation', organisation, 'job_title', job_title,
    'youtube_handle', youtube_handle, 'marketing_consent', marketing_consent, 'consent_at', consent_at, 'joined_at', created_at)
  from public.contacts where id = public.my_contact_id();
$$;

create function public.record_my_event(p_kind text, p_detail jsonb default '{}') returns void
language plpgsql security definer set search_path = '' as $$
declare cid uuid := public.my_contact_id();
begin
  if cid is null then return; end if;
  if p_kind not in ('signed_in', 'video_opened', 'resource_opened') then raise exception 'not allowed' using errcode = '42501'; end if;
  if pg_column_size(p_detail) > 1000 then raise exception 'too big'; end if;
  insert into public.contact_events (contact_id, kind, detail) values (cid, p_kind, p_detail);
  update public.contacts set last_seen_at = now(),
    stage = case when p_kind = 'resource_opened' and stage in ('subscriber', 'member', 'dormant') then 'engaged'::public.contact_stage else stage end
  where id = cid;
end $$;

-- Titles of everything attached to live videos, so visitors can see what joining gives them.
create view public.resource_catalogue with (security_invoker = false, security_barrier = true) as
  select r.id, r.video_id, r.kind, r.title, r.description, r.access, r.position,
    num_nonnulls(r.body, r.url, r.storage_path) = 1 as ready
  from public.resources r left join public.videos v on v.id = r.video_id
  where r.live and (r.video_id is null or public.video_is_live(v));

create function public.hit_rate_limit(p_bucket text, p_seconds int, p_max int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_seconds) * p_seconds); n int;
begin
  insert into public.rate_limits as r (bucket, window_start) values (p_bucket, w)
  on conflict (bucket, window_start) do update set hits = r.hits + 1 returning hits into n;
  return n > p_max;
end $$;

-- Hands out queued emails one batch at a time; two runs never take the same row.
create function public.claim_campaign_batch(p_limit int)
returns table (campaign_id uuid, contact_id uuid, email text, full_name text, unsubscribe_token uuid, subject text, body text)
language plpgsql security definer set search_path = '' as $$
begin
  -- Anyone who withdrew consent after the campaign was queued is dropped here.
  update public.campaign_recipients r set status = 'skipped'
    from public.contacts c where c.id = r.contact_id and r.status = 'queued' and (not c.marketing_consent or c.confirmed_at is null);
  return query
    with picked as (
      select r.campaign_id, r.contact_id from public.campaign_recipients r
      where r.status = 'queued' limit p_limit for update skip locked
    ), taken as (
      update public.campaign_recipients r set status = 'sending' from picked p
      where r.campaign_id = p.campaign_id and r.contact_id = p.contact_id returning r.campaign_id, r.contact_id
    )
    select t.campaign_id, t.contact_id, c.email::text, c.full_name, c.unsubscribe_token, m.subject, m.body
    from taken t join public.contacts c on c.id = t.contact_id join public.campaigns m on m.id = t.campaign_id;
end $$;

-- Runs daily. Keeps personal data no longer than it is useful.
create function public.housekeeping() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.rate_limits where window_start < now() - interval '2 days';
  delete from public.site_events where created_at < now() - interval '14 months';
  delete from public.youtube_public_subscribers where fetched_at < now() - interval '29 days';
  delete from public.contacts c where confirmed_at is null and stage = 'subscriber' and created_at < now() - interval '90 days'
    and not exists (select 1 from public.deals d where d.contact_id = c.id)
    and not exists (select 1 from public.contact_notes n where n.contact_id = c.id);
end $$;

create function public.start_campaign(p_id uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  update public.campaigns set status = 'sending', started_at = now() where id = p_id and status = 'draft';
  if not found then raise exception 'This email has already been sent.'; end if;
  insert into public.campaign_recipients (campaign_id, contact_id)
    select p_id, id from public.contacts where marketing_consent and confirmed_at is not null;
  get diagnostics n = row_count;
  if n = 0 then update public.campaigns set status = 'sent', finished_at = now() where id = p_id; end if;
  return n;
end $$;

-- ---------------------------------------------------------------- dashboard
create function public.funnel(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'staff only' using errcode = '42501'; end if;
  -- One person on one day is one visit, credited to the first place they came from, so sources add up to the total.
  return (with first_visit as (
    select distinct on (visitor_day) visitor_day, source from public.site_events
    where kind = 'page_view' and visitor_day is not null and created_at >= p_from and created_at < p_to order by visitor_day, created_at, id
  ) select jsonb_build_object(
    'visitor_days',   (select count(*) from first_visit),
    'from_youtube',   (select count(*) from first_visit where source = 'youtube'),
    'subscribe_clicks', (select count(*) from public.site_events where kind = 'subscribe_click' and created_at >= p_from and created_at < p_to),
    'joined',         (select count(*) from public.contacts where created_at >= p_from and created_at < p_to),
    'confirmed',      (select count(*) from public.contacts where created_at >= p_from and created_at < p_to and confirmed_at is not null),
    'engaged',        (select count(*) from public.contacts c where c.created_at >= p_from and c.created_at < p_to and c.confirmed_at is not null
                         and exists (select 1 from public.contact_events e where e.contact_id = c.id and e.kind = 'resource_opened')),
    'returned',       (select count(*) from public.contacts where created_at >= p_from and created_at < p_to and confirmed_at is not null
                         and last_seen_at > confirmed_at + interval '1 day'),
    'leads',          (select count(*) from public.contacts where created_at >= p_from and created_at < p_to and confirmed_at is not null and stage in ('lead', 'customer')),
    'customers',      (select count(*) from public.contacts where created_at >= p_from and created_at < p_to and confirmed_at is not null and stage = 'customer'),
    'consented',      (select count(*) from public.contacts where marketing_consent and confirmed_at is not null),
    'members',        (select count(*) from public.contacts where confirmed_at is not null),
    'by_source',      coalesce((select jsonb_agg(s order by (s ->> 'visitor_days')::int desc) from (
                         select jsonb_build_object('source', e.source, 'visitor_days', count(*),
                           'joined', (select count(*) from public.contacts c where c.source = e.source and c.created_at >= p_from and c.created_at < p_to)) s
                         from first_visit e group by e.source order by count(*) desc limit 8) q), '[]'),
    'by_campaign',    coalesce((select jsonb_agg(s order by (s ->> 'joined')::int desc) from (
                         select jsonb_build_object('campaign', c.utm_campaign, 'joined', count(*)) s from public.contacts c
                         where c.utm_campaign is not null and c.created_at >= p_from and c.created_at < p_to
                         group by c.utm_campaign order by count(*) desc limit 8) q), '[]')
  ));
end $$;

-- ---------------------------------------------------------------- row level security
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
revoke all on public.resource_catalogue from anon, authenticated;
grant select on public.resource_catalogue to anon, authenticated, service_role;

grant select on public.site_settings, public.videos, public.resources to anon, authenticated;
create policy "anyone reads settings"  on public.site_settings for select using (true);
grant select on public.looks to anon, authenticated;
create policy "only the look in use is public" on public.looks for select using (
  slug = (select look from public.site_settings) or (select public.is_staff()));
create policy "live videos are public" on public.videos        for select using (public.video_is_live(videos));
create policy "open what you may open" on public.resources     for select using (
  live and public.can_open(access)
  and (video_id is null or exists (select 1 from public.videos v where v.id = video_id and public.video_is_live(v))));

grant select on public.profiles to authenticated;
create policy "read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));

-- Staff: full use of the working tables. Token, job and rate tables stay server-only.
do $$ declare t text; begin
  foreach t in array array['contacts','contact_notes','videos','video_production','resources','deals','income','costs','campaigns'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "staff manage" on public.%I to authenticated using ((select public.is_staff())) with check ((select public.is_staff()))', t);
  end loop;
  foreach t in array array['profiles','contact_events','campaign_recipients','site_events','youtube_channel_daily','youtube_video_stats','youtube_channel_totals','youtube_public_subscribers'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "staff read" on public.%I for select to authenticated using ((select public.is_staff()))', t);
  end loop;
end $$;
grant update on public.site_settings to authenticated;
create policy "admins change settings" on public.site_settings for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- Functions are callable by everyone unless taken away.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_staff(), public.is_admin(), public.my_contact_id(), public.can_open(public.access_level), public.video_is_live(public.videos) to anon, authenticated;
grant execute on function public.my_details(), public.update_my_details(text, text, text, text, boolean, text), public.record_my_event(text, jsonb),
  public.start_campaign(uuid), public.funnel(timestamptz, timestamptz) to authenticated;
grant execute on all functions in schema public to service_role;

-- ---------------------------------------------------------------- files
insert into storage.buckets (id, name, public, file_size_limit) values ('resources', 'resources', false, 26214400);
create policy "open files you may open" on storage.objects for select to anon, authenticated
  using (bucket_id = 'resources' and exists (select 1 from public.resources r where r.storage_path = name));
create policy "staff manage files" on storage.objects to authenticated
  using (bucket_id = 'resources' and (select public.is_staff())) with check (bucket_id = 'resources' and (select public.is_staff()));
