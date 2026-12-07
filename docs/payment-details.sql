-- Datos de pago de los vendedores (Task 8). Ejecutar en el editor SQL de Supabase.
create table if not exists public.payment_details (
  address    text primary key check (address ~ '^0x[0-9a-f]{40}$'),  -- minúsculas
  metodo     text not null,                                          -- id (keccak256) de PAYMENT_METHODS
  titular    text not null,
  numero     text not null,
  updated_at timestamptz not null default now()
);

-- RLS activo y SIN políticas públicas: anon/authenticated no pueden leer ni escribir.
-- Solo la service-role key (que se salta RLS) accede, y únicamente desde las rutas del servidor
-- (SUPABASE_SERVICE_ROLE_KEY nunca se expone al cliente).
alter table public.payment_details enable row level security;
revoke all on public.payment_details from anon, authenticated;
