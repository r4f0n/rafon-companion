// Nuvem (Supabase): envia uma CÓPIA do progresso para jogar em dupla e lê o progresso do amigo.
// O arquivo local (progresso.json) continua sendo o principal: a nuvem nunca sobrescreve nada aqui.
// Guarda o endereço do projeto em nuvem.json e o login em nuvem-sessao.json (fora do progresso e dos backups).
// Nada disso toca no jogo.
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { EstadoSalvo, GrupoNuvem, Personagem, PersonagemNuvem, StatusNuvem } from '../shared/types';
import { pastaDoUsuario } from './armazenamento';

interface ConfigNuvem {
  url: string;
  chave: string;
}

const arqConfig = () => path.join(pastaDoUsuario(), 'nuvem.json');
const arqSessao = () => path.join(pastaDoUsuario(), 'nuvem-sessao.json');

// Guarda a sessão do Supabase num arquivo (o app desktop não tem localStorage no servidor)
const armazenamentoArquivo = {
  getItem(chave: string): string | null {
    try {
      const tudo = JSON.parse(fs.readFileSync(arqSessao(), 'utf8')) as Record<string, string>;
      return tudo[chave] ?? null;
    } catch {
      return null;
    }
  },
  setItem(chave: string, valor: string) {
    let tudo: Record<string, string> = {};
    try {
      tudo = JSON.parse(fs.readFileSync(arqSessao(), 'utf8')) as Record<string, string>;
    } catch {
      /* primeiro login */
    }
    tudo[chave] = valor;
    fs.mkdirSync(pastaDoUsuario(), { recursive: true });
    fs.writeFileSync(arqSessao(), JSON.stringify(tudo), 'utf8');
  },
  removeItem(chave: string) {
    try {
      const tudo = JSON.parse(fs.readFileSync(arqSessao(), 'utf8')) as Record<string, string>;
      delete tudo[chave];
      fs.writeFileSync(arqSessao(), JSON.stringify(tudo), 'utf8');
    } catch {
      /* nada para remover */
    }
  },
};

let cliente: SupabaseClient | null = null;
let ultimoEnvio: string | null = null;
let ultimoErro: string | null = null;

function lerConfig(): ConfigNuvem | null {
  try {
    const c = JSON.parse(fs.readFileSync(arqConfig(), 'utf8')) as ConfigNuvem;
    return c.url && c.chave ? c : null;
  } catch {
    return null;
  }
}

function obterCliente(): SupabaseClient | null {
  if (cliente) return cliente;
  const c = lerConfig();
  if (!c) return null;
  cliente = createClient(c.url, c.chave, {
    auth: { storage: armazenamentoArquivo, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  return cliente;
}

function erroAmigavel(e: unknown): Error {
  const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
  if (/Invalid login credentials/i.test(msg)) return new Error('Email ou senha errados.');
  if (/Email not confirmed/i.test(msg)) return new Error('Confirme o cadastro pelo link que chegou no seu email.');
  if (/already registered/i.test(msg)) return new Error('Esse email já tem conta. Use "Entrar".');
  if (/Password should be/i.test(msg)) return new Error('A senha precisa ter pelo menos 6 caracteres.');
  if (/fetch failed|ENOTFOUND|network/i.test(msg)) return new Error('Sem conexão com a nuvem. Confira a internet e o endereço do projeto.');
  return new Error(msg);
}

export function configurarNuvem(url: string, chave: string) {
  const u = url.trim().replace(/\/+$/, '');
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(u)) {
    throw new Error('Endereço inválido. Use o "Project URL", no formato https://xxxx.supabase.co');
  }
  if (chave.trim().length < 20) throw new Error('Chave inválida. Use a chave "publishable" (ou "anon public").');
  fs.mkdirSync(pastaDoUsuario(), { recursive: true });
  fs.writeFileSync(arqConfig(), JSON.stringify({ url: u, chave: chave.trim() }, null, 2), 'utf8');
  cliente = null;
  try {
    fs.rmSync(arqSessao(), { force: true }); // projeto novo = login novo
  } catch {
    /* sem sessão antiga */
  }
}

export async function statusNuvem(): Promise<StatusNuvem> {
  const c = lerConfig();
  const sb = obterCliente();
  const { data } = sb ? await sb.auth.getSession() : { data: { session: null } };
  return {
    configurada: !!c,
    url: c?.url ?? null,
    logado: !!data.session,
    email: data.session?.user.email ?? null,
    ultimoEnvio,
    erro: ultimoErro,
  };
}

function exigirCliente(): SupabaseClient {
  const sb = obterCliente();
  if (!sb) throw new Error('Configure o projeto da nuvem primeiro.');
  return sb;
}

export async function entrar(email: string, senha: string, criarConta: boolean): Promise<{ precisaConfirmar: boolean }> {
  const sb = exigirCliente();
  if (criarConta) {
    const { data, error } = await sb.auth.signUp({ email, password: senha });
    if (error) throw erroAmigavel(error);
    return { precisaConfirmar: !data.session };
  }
  const { error } = await sb.auth.signInWithPassword({ email, password: senha });
  if (error) throw erroAmigavel(error);
  return { precisaConfirmar: false };
}

export async function sair() {
  const sb = obterCliente();
  if (sb) await sb.auth.signOut();
}

/** Cópia enxuta da Linha do Tempo: um resumo por dia (sem a lista de peças, quests e magias), para caber no limite da nuvem */
function linhaResumida(p: Personagem) {
  return Object.values(p.linhaDoTempo?.fotos ?? {})
    .sort((a, b) => a.dia.localeCompare(b.dia))
    .map((f) => ({ dia: f.dia, nivel: f.nivel, xp: f.xp, xpMax: f.xpMax, quests: f.quests.length, dinheiroCobre: f.dinheiroCobre, tempoJogadoMin: f.tempoJogadoMin, ficha: f.ficha }));
}

/** O que vai para a nuvem: nível, XP, quests, o resumo do jogo e o resumo diário da Linha do Tempo. Diário e histórico ficam só no PC. */
function resumo(p: Personagem) {
  return {
    p_id_local: p.id,
    p_nome: p.nome,
    p_classe: p.classe,
    p_raca: p.raca,
    p_nivel: p.nivel,
    p_xp_atual: Math.max(0, Math.round(p.xpAtual)),
    p_zona: p.jogo?.zona ?? null,
    p_dados: { quests: p.quests, jogo: p.jogo ?? null, linhaDoTempo: linhaResumida(p) },
  };
}

export async function enviarAgora(estado: EstadoSalvo): Promise<string | null> {
  const sb = obterCliente();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  if (!data.session) return null;
  for (const p of Object.values(estado.personagens)) {
    const { error } = await sb.rpc('enviar_personagem', resumo(p));
    if (error) {
      ultimoErro = erroAmigavel(error).message;
      throw new Error(ultimoErro);
    }
  }
  ultimoErro = null;
  ultimoEnvio = new Date().toISOString();
  return ultimoEnvio;
}

// Envia sozinho uns segundos depois de cada mudança (junta várias mudanças num envio só)
let timer: NodeJS.Timeout | null = null;
export function agendarEnvio(obterEstado: () => EstadoSalvo, esperaMs = 8000) {
  if (!lerConfig()) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    enviarAgora(obterEstado()).catch((e) => console.error('[nuvem] falha ao enviar:', (e as Error).message));
  }, esperaMs);
  timer.unref?.();
}

export async function criarDupla(nome: string): Promise<string> {
  const { data, error } = await exigirCliente().rpc('criar_grupo', { p_nome: nome });
  if (error) throw erroAmigavel(error);
  return data as string;
}

export async function entrarNaDupla(codigo: string): Promise<string> {
  const { data, error } = await exigirCliente().rpc('entrar_no_grupo', { p_codigo: codigo });
  if (error) throw erroAmigavel(error);
  return data as string;
}

export async function sairDaDupla(grupoId: string) {
  const { error } = await exigirCliente().rpc('sair_do_grupo', { p_grupo: grupoId });
  if (error) throw erroAmigavel(error);
}

/** Suas duplas e os personagens de todo mundo nelas (o RLS do Supabase só devolve o que você pode ver). */
export async function lerDupla(): Promise<{ grupos: GrupoNuvem[]; personagens: PersonagemNuvem[] }> {
  const sb = exigirCliente();
  const { data: sessao } = await sb.auth.getSession();
  const eu = sessao.session?.user.id;
  if (!eu) throw new Error('Faça login primeiro.');
  const [g, p] = await Promise.all([
    sb.from('grupos').select('id, nome, codigo').order('criado_em'),
    sb.from('personagens').select('user_id, id_local, nome, classe, raca, nivel, xp_atual, zona, atualizado_em, dados').order('nivel', { ascending: false }),
  ]);
  if (g.error) throw erroAmigavel(g.error);
  if (p.error) throw erroAmigavel(p.error);
  return {
    grupos: (g.data ?? []) as GrupoNuvem[],
    personagens: ((p.data ?? []) as Omit<PersonagemNuvem, 'meu'>[]).map((x) => ({ ...x, meu: x.user_id === eu })),
  };
}
