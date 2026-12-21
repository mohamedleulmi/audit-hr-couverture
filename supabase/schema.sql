create extension if not exists "uuid-ossp";

-- 1. Table Clients
create table if not exists public.clients (
                                              id uuid primary key default uuid_generate_v4(),
    user_id uuid references auth.users(id) on delete cascade not null,
    full_name text not null,
    email text,
    phone text,
    address text not null,
    postal_code text,
    city text,
    created_at timestamptz default now()
    );

-- 2. Table Audits
create table if not exists public.audits (
                                             id uuid primary key default uuid_generate_v4(),
    user_id uuid references auth.users(id) on delete cascade not null,
    client_id uuid references public.clients(id) on delete cascade not null,
    title text not null,
    status text default 'completed' check (status in ('draft', 'completed', 'sent')),
    roof_type text,
    global_summary text,
    pdf_path text,
    created_at timestamptz default now()
    );

-- 3. Table Constats & Photos
create table if not exists public.audit_items (
                                                  id uuid primary key default uuid_generate_v4(),
    audit_id uuid references public.audits(id) on delete cascade not null,
    user_id uuid references auth.users(id) on delete cascade not null,
    category text not null,
    severity text default 'info' check (severity in ('ok', 'info', 'warning', 'critical')),
    caption text not null,
    storage_path text,
    sort_order int default 0,
    created_at timestamptz default now()
    );

-- Activation RLS sur les tables
alter table public.clients enable row level security;
alter table public.audits enable row level security;
alter table public.audit_items enable row level security;

create policy "Artisan manages own clients" on public.clients
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Artisan manages own audits" on public.audits
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Artisan manages own audit_items" on public.audit_items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 4. Bucket privé pour photos et PDF
insert into storage.buckets (id, name, public)
values ('audit-photos', 'audit-photos', false)
    on conflict (id) do nothing;

-- Politiques RLS sur storage.objects (dossier racine = auth.uid())
create policy "Artisan uploads own files" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'audit-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Artisan reads own files" on storage.objects
  for select to authenticated
                        using (
                        bucket_id = 'audit-photos'
                        and (storage.foldername(name))[1] = auth.uid()::text
                        );

create policy "Artisan deletes own files" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'audit-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
