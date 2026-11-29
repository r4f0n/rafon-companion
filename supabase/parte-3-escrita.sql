-- Rafon Companion · Parte 3 de 3: funções que ESCREVEM (rode depois da Parte 2)
-- Cada uma confere o login (auth.uid) e limita os valores.

create or replace function public.enviar_personagem(
  p_id_local text, p_nome text, p_classe text, p_raca text,
  p_nivel int, p_xp_atual int, p_zona text, p_dados jsonb
) returns timestamptz
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_agora timestamptz := now();
begin
  if v_uid is null then raise exception 'Faça login primeiro.'; end if;
  if p_id_local is null or char_length(p_id_local) < 1 or char_length(p_id_local) > 60 then
    raise exception 'Personagem inválido.';
  end if;
  if p_nivel is null or p_nivel < 1 or p_nivel > 60 then raise exception 'Nível inválido.'; end if;
  if p_dados is not null and pg_column_size(p_dados) > 512000 then raise exception 'Dados grandes demais.'; end if;
  insert into personagens (user_id, id_local, nome, classe, raca, nivel, xp_atual, zona, dados, atualizado_em)
  values (v_uid, p_id_local, left(coalesce(p_nome, '?'), 40), left(p_classe, 30), left(p_raca, 30),
          p_nivel, greatest(coalesce(p_xp_atual, 0), 0), left(p_zona, 60), coalesce(p_dados, '{}'::jsonb), v_agora)
  on conflict (user_id, id_local) do update set
    nome = excluded.nome, classe = excluded.classe, raca = excluded.raca, nivel = excluded.nivel,
    xp_atual = excluded.xp_atual, zona = excluded.zona, dados = excluded.dados, atualizado_em = v_agora;
  return v_agora;
end $$;

create or replace function public.criar_grupo(p_nome text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_codigo text;
  v_id uuid;
begin
  if v_uid is null then raise exception 'Faça login primeiro.'; end if;
  if (select count(*) from grupos where criado_por = v_uid) >= 5 then
    raise exception 'Você já criou 5 duplas.';
  end if;
  loop
    v_codigo := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from grupos where codigo = v_codigo);
  end loop;
  insert into grupos (nome, codigo, criado_por)
  values (left(coalesce(nullif(trim(p_nome), ''), 'Dupla'), 40), v_codigo, v_uid)
  returning id into v_id;
  insert into grupo_membros (grupo_id, user_id) values (v_id, v_uid);
  return v_codigo;
end $$;

create or replace function public.entrar_no_grupo(p_codigo text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_nome text;
begin
  if v_uid is null then raise exception 'Faça login primeiro.'; end if;
  select id, nome into v_id, v_nome from grupos where codigo = upper(trim(coalesce(p_codigo, '')));
  if v_id is null then raise exception 'Código não encontrado.'; end if;
  if (select count(*) from grupo_membros where grupo_id = v_id) >= 5 then
    raise exception 'Esse grupo já tem 5 pessoas.';
  end if;
  insert into grupo_membros (grupo_id, user_id) values (v_id, v_uid) on conflict do nothing;
  return v_nome;
end $$;

create or replace function public.sair_do_grupo(p_grupo uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Faça login primeiro.'; end if;
  delete from grupo_membros where grupo_id = p_grupo and user_id = auth.uid();
end $$;

revoke execute on function public.enviar_personagem(text, text, text, text, int, int, text, jsonb),
  public.criar_grupo(text), public.entrar_no_grupo(text), public.sair_do_grupo(uuid) from public, anon;
grant execute on function public.enviar_personagem(text, text, text, text, int, int, text, jsonb),
  public.criar_grupo(text), public.entrar_no_grupo(text), public.sair_do_grupo(uuid) to authenticated;

-- Conferência: 6 linhas: colegas, criar_grupo, entrar_no_grupo, enviar_personagem, meus_grupos, sair_do_grupo
select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' order by 1;
