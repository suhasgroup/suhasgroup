create table if not exists public.o5_master_template (
 id integer primary key default 1 check (id=1),
 object_path text not null,
 original_name text not null default 'O5_Master_Template.xlsx',
 updated_by uuid references auth.users(id) on delete set null,
 updated_at timestamptz not null default now()
);
alter table public.o5_master_template enable row level security;
create table if not exists public.o5_bill_jobs (
 id uuid primary key default gen_random_uuid(),
 channel text not null default 'whatsapp' check(channel='whatsapp'),
 sender text not null,
 sender_name text,
 inbound_message_id text not null unique,
 source_file_path text not null,
 source_file_name text not null,
 mime text not null default 'application/pdf',
 status text not null default 'queued' check(status in ('queued','processing','awaiting_identity','waiting_template','completed','failed')),
 employee_name text,
 employee_id text,
 missing_fields text[] not null default '{}',
 clarification_text text,
 ai_result jsonb,
 result_file_path text,
 result_file_name text,
 error text,
 attempts integer not null default 0,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 completed_at timestamptz
);
create index if not exists o5_bill_jobs_sender_status_created_idx on public.o5_bill_jobs(sender,status,created_at);
create index if not exists o5_bill_jobs_status_created_idx on public.o5_bill_jobs(status,created_at);
alter table public.o5_bill_jobs enable row level security;
