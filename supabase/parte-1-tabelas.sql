-- Rafon Companion · Parte 1 de 3: tabelas (projeto Supabase SÓ do jogo, nunca o da loja)
-- Pode rodar de novo sem problema (idempotente).

create table if not exists public.grupos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 1 and 40),
  codigo text not null unique,
  criado_por uuid not null references auth.users(id) on delete cascade,
  criado_em timestamptz not null default now()
);

create table if not exists public.grupo_membros (
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  entrou_em timestamptz not null default now(),
  primary key (grupo_id, user_id)
);

-- Cópia do progresso que o app desktop envia (o arquivo local continua sendo o principal)
create table if not exists public.personagens (
  user_id uuid not null references auth.users(id) on delete cascade,
  id_local text not null check (char_length(id_local) between 1 and 60),
  nome text not null,
  classe text,
  raca text,
  nivel int not null default 1 check (nivel between 1 and 60),
  xp_atual int not null default 0 check (xp_atual >= 0),
  zona text,
  dados jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now(),
  primary key (user_id, id_local)
);

alter table public.grupos enable row level security;
alter table public.grupo_membros enable row level security;
alter table public.personagens enable row level security;

-- Ninguém escreve direto nas tabelas: só pelas funções da Parte 3
revoke all on public.grupos, public.grupo_membros, public.personagens from public, anon;
revoke insert, update, delete, truncate on public.grupos, public.grupo_membros, public.personagens from authenticated;
grant select on public.grupos, public.grupo_membros, public.personagens to authenticated;

-- Conferência: 3 linhas, todas com rls = true
select c.relname as tabela, c.relrowsecurity as rls
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('grupos', 'grupo_membros', 'personagens')
order by 1;
