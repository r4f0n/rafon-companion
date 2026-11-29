-- Rafon Companion · Parte 2 de 3: quem pode LER o quê (rode depois da Parte 1)
-- Você vê seus personagens e os de quem está numa dupla com você. Mais ninguém.

create or replace function public.meus_grupos()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select grupo_id from grupo_membros where user_id = auth.uid();
$$;

create or replace function public.colegas()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select distinct m2.user_id
  from grupo_membros m1
  join grupo_membros m2 on m2.grupo_id = m1.grupo_id
  where m1.user_id = auth.uid();
$$;

revoke execute on function public.meus_grupos(), public.colegas() from public, anon;
grant execute on function public.meus_grupos(), public.colegas() to authenticated;

drop policy if exists grupos_ler on public.grupos;
create policy grupos_ler on public.grupos
  for select to authenticated
  using (id in (select public.meus_grupos()));

drop policy if exists membros_ler on public.grupo_membros;
create policy membros_ler on public.grupo_membros
  for select to authenticated
  using (grupo_id in (select public.meus_grupos()));

drop policy if exists personagens_ler on public.personagens;
create policy personagens_ler on public.personagens
  for select to authenticated
  using (user_id = auth.uid() or user_id in (select public.colegas()));

-- Conferência: 3 linhas (grupo_membros/membros_ler, grupos/grupos_ler, personagens/personagens_ler)
select tablename, policyname from pg_policies where schemaname = 'public' order by 1;
