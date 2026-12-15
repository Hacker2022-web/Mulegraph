create table public.mulegraph_active_batch (
    singleton boolean primary key default true check (singleton),
    batch_key text not null check (batch_key ~ '^[0-9a-f]{64}$'),
    ledger_csv text not null check (octet_length(ledger_csv) between 1 and 20000000),
    uploaded_at timestamptz not null default now()
);

alter table public.mulegraph_active_batch enable row level security;
revoke all on public.mulegraph_active_batch from public, anon, authenticated, service_role;
grant select, insert, update on public.mulegraph_active_batch to service_role;
