// Servidor local da Bússola de Azeroth. Só escuta em 127.0.0.1 (nunca exposto na rede).
// Não lê nem mexe no jogo: só guarda o que o usuário marca.
// Este módulo monta o servidor; quem liga é server/cli.ts (navegador) ou electron/main.ts (desktop).
import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import type { Config, DadosJogo, Personagem, StatusQuest } from '../shared/types';
import { aplicarXp, NIVEL_MAXIMO, xpParaProximo } from '../shared/xp';
import {
  CONFIG_PADRAO,
  VERSAO_ESTADO,
  carregarEstado,
  definirQuestAtualInicial,
  pastaDoUsuario,
  quandoSalvar,
  salvarEstado,
} from './armazenamento';
import * as nuvem from './nuvem';
import { carregarDadosJogo, pastaRaiz } from './dados';
import { iniciarObservador, instalarAddon, pastaWow, sincronizarComJogo, statusJogo } from './jogo';
import { precosDeCompras, statusLeilao } from './auctionator';
import { abrirPasta, acaoNoAddon, garantirAddOns, instalarZip, LIMITE_ZIP, mensagemDeErro, statusAddons } from './addons';
import { buscarNomes, listarForaDoMapa, pedidoProximoTrecho } from './foraDoMapa';
import { iconeDoItem } from './icones';
import { desligarTradutor, ligarTradutor, statusTradutor } from './tradutor';

const HOST = '127.0.0.1';
// Porta: --porta=NNNN (testes) > RAFON_PORTA > padrão 4747
const argPorta = process.argv.find((a) => a.startsWith('--porta='))?.slice('--porta='.length);
const PORTA = Number(argPorta ?? process.env.RAFON_PORTA ?? CONFIG_PADRAO.porta);
const URL_APP = `http://${HOST}:${PORTA}`;

let dados: DadosJogo = carregarDadosJogo();
// Quest que estava no diário quando o projeto começou: Cerveja Tremeluz (Shimmer Stout).
definirQuestAtualInicial(dados.quests.find((q) => q.id === 'q413' || q.nomeEn === 'Shimmer Stout')?.id ?? null);
const estado = carregarEstado();

const app = Fastify({ logger: false });

// Cada vez que o progresso é gravado, manda uma cópia para a nuvem (se você estiver logado)
quandoSalvar(() => nuvem.agendarEnvio(() => estado));

// Proteção: só aceita pedidos endereçados ao próprio PC.
const HOSTS_OK = new Set([`127.0.0.1:${PORTA}`, `localhost:${PORTA}`, '127.0.0.1:4748', 'localhost:4748']);
app.addHook('onRequest', async (req, reply) => {
  if (!HOSTS_OK.has(req.headers.host ?? '')) {
    return reply.code(403).send({ erro: 'Acesso permitido só deste computador.' });
  }
});

function buscarPersonagem(id: string): Personagem {
  const p = estado.personagens[id];
  if (!p) throw Object.assign(new Error('Personagem não encontrado.'), { statusCode: 404 });
  return p;
}

const STATUS_VALIDOS: StatusQuest[] = ['nao_iniciada', 'andamento', 'concluida', 'pulada'];

// versaoEstado deixa o app desktop perceber se um servidor ANTIGO está ocupando a porta
app.get('/api/saude', async () => ({ ok: true, pasta: pastaDoUsuario(), versaoEstado: VERSAO_ESTADO }));

app.get('/api/dados', async () => dados);

app.post('/api/dados/recarregar', async () => {
  dados = carregarDadosJogo();
  return { ok: true, quests: dados.quests.length };
});

app.get('/api/estado', async () => estado);

app.patch<{ Body: Partial<Config> }>('/api/config', async (req, reply) => {
  const b = req.body ?? {};
  const c = estado.config;
  if (b.tamanhoFonte !== undefined) {
    if (!['normal', 'grande', 'enorme'].includes(b.tamanhoFonte)) return reply.code(400).send({ erro: 'Tamanho de texto inválido.' });
    c.tamanhoFonte = b.tamanhoFonte;
  }
  if (typeof b.sons === 'boolean') c.sons = b.sons;
  if (typeof b.iniciarComWindows === 'boolean') c.iniciarComWindows = b.iniciarComWindows;
  if (typeof b.sincronizarAuto === 'boolean') c.sincronizarAuto = b.sincronizarAuto;
  if (b.pastaWow !== undefined) {
    if (b.pastaWow === null || b.pastaWow === '') c.pastaWow = null;
    else if (typeof b.pastaWow === 'string') {
      // Escolheu a pasta "World of Warcraft"? Usa a _forever_ de dentro dela.
      const escolhida = b.pastaWow.trim().replace(/[\\/]+$/, '');
      const pasta = [escolhida, path.join(escolhida, '_forever_')].find((p) => fs.existsSync(path.join(p, 'Wow.exe')));
      if (!pasta) return reply.code(400).send({ erro: 'Nessa pasta não tem o Wow.exe. Use a pasta _forever_ dentro de World of Warcraft.' });
      try {
        garantirAddOns(pasta); // cria Interface\AddOns se faltar
      } catch (e) {
        return reply.code(400).send({ erro: `Achei o jogo, mas não consegui criar a pasta Interface\\AddOns: ${mensagemDeErro(e)}` });
      }
      c.pastaWow = pasta;
    } else return reply.code(400).send({ erro: 'Pasta inválida.' });
  }
  await salvarEstado();
  return c;
});

// ---------- Nuvem e dupla (Supabase) ----------
// Erros da nuvem viram 400 com mensagem em PT-BR para a tela mostrar.
const naNuvem =
  <T>(fn: (corpo: Record<string, unknown>) => Promise<T>) =>
  async (req: { body?: unknown }, reply: { code: (n: number) => { send: (x: unknown) => unknown } }) => {
    try {
      return await fn((req.body ?? {}) as Record<string, unknown>);
    } catch (e) {
      return reply.code(400).send({ erro: (e as Error).message });
    }
  };
const texto = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');

app.get('/api/nuvem', naNuvem(() => nuvem.statusNuvem()));
app.post(
  '/api/nuvem/config',
  naNuvem(async (b) => {
    nuvem.configurarNuvem(texto(b.url), texto(b.chave, 400));
    return nuvem.statusNuvem();
  }),
);
app.post(
  '/api/nuvem/entrar',
  naNuvem(async (b) => {
    const r = await nuvem.entrar(texto(b.email), texto(b.senha), b.criarConta === true);
    if (!r.precisaConfirmar) await nuvem.enviarAgora(estado);
    return { ...r, status: await nuvem.statusNuvem() };
  }),
);
app.post(
  '/api/nuvem/sair',
  naNuvem(async () => {
    await nuvem.sair();
    return nuvem.statusNuvem();
  }),
);
app.post(
  '/api/nuvem/enviar',
  naNuvem(async () => {
    await nuvem.enviarAgora(estado);
    return nuvem.statusNuvem();
  }),
);
app.get('/api/nuvem/dupla', naNuvem(() => nuvem.lerDupla()));
app.post('/api/nuvem/dupla/criar', naNuvem(async (b) => ({ codigo: await nuvem.criarDupla(texto(b.nome, 40)) })));
app.post('/api/nuvem/dupla/entrar', naNuvem(async (b) => ({ nome: await nuvem.entrarNaDupla(texto(b.codigo, 12)) })));
app.post(
  '/api/nuvem/dupla/sair',
  naNuvem(async (b) => {
    await nuvem.sairDaDupla(texto(b.grupoId, 60));
    return { ok: true };
  }),
);

// ---------- Ligação com o jogo (addon RafonCompanion) ----------
app.get('/api/jogo/status', async () => statusJogo(estado));

app.post('/api/jogo/sincronizar', async () => {
  const r = sincronizarComJogo(estado, dados);
  if (r.ok) await salvarEstado();
  return { ...r, personagem: estado.personagens[estado.personagemAtivo] };
});

// Fase G: quests que o jogo conhece e o mapa ainda não tem
const idsNoMapa = () => new Set(dados.quests.map((q) => q.wowheadId ?? Number(q.id.slice(1))));

app.get('/api/jogo/fora-do-mapa', async () => {
  const lista = listarForaDoMapa(estado, idsNoMapa());
  const p = estado.personagens[estado.personagemAtivo];
  return { lista, pedido: pedidoProximoTrecho(lista, p?.nivel ?? 1) };
});

app.post('/api/jogo/fora-do-mapa/nomes', async () => {
  const lista = listarForaDoMapa(estado, idsNoMapa());
  const buscados = await buscarNomes(lista.filter((q) => !q.nome).map((q) => q.id));
  const nova = listarForaDoMapa(estado, idsNoMapa());
  const p = estado.personagens[estado.personagemAtivo];
  return { buscados, lista: nova, pedido: pedidoProximoTrecho(nova, p?.nivel ?? 1) };
});

// Tela Equipamento: ícone do item (baixado uma vez do Wowhead e guardado no PC)
app.get<{ Params: { id: string } }>('/api/icone-item/:id', async (req, reply) => {
  const arquivo = await iconeDoItem(Number(req.params.id));
  if (!arquivo) return reply.code(404).send({ erro: 'Ícone indisponível.' });
  return reply.type('image/jpeg').header('Cache-Control', 'max-age=604800').send(fs.readFileSync(arquivo));
});

app.post('/api/jogo/instalar-addon', async () => {
  const destino = instalarAddon(estado, dados);
  return { ok: true, destino, status: statusJogo(estado) };
});

// ---------- Gerenciador de addons (aba Addons) ----------
// Só mexe em <WoW>\Interface\AddOns quando o Rafa clica. Nunca apaga: tudo vai para AddOns\_backup.
const precisaWow = () => {
  const wow = pastaWow(estado);
  if (!wow) throw Object.assign(new Error('Não achei a pasta do WoW. Escolha a pasta em Config > Ligação com o jogo.'), { statusCode: 400 });
  return wow;
};
const statusDosAddons = () => statusAddons(pastaWow(estado), statusJogo(estado).diagnostico);

app.addContentTypeParser(['application/zip', 'application/octet-stream'], { parseAs: 'buffer', bodyLimit: LIMITE_ZIP }, (_req, corpo, pronto) =>
  pronto(null, corpo),
);

app.get('/api/addons', async () => statusDosAddons());

app.post<{ Body: Buffer }>('/api/addons/instalar', { bodyLimit: LIMITE_ZIP }, async (req) => {
  const resultados = instalarZip(precisaWow(), req.body);
  return { resultados, status: await statusDosAddons() };
});

app.post<{ Body: { nome?: unknown; acao?: unknown } }>('/api/addons/acao', async (req, reply) => {
  const { nome, acao } = req.body ?? {};
  if (acao !== 'desativar' && acao !== 'reativar' && acao !== 'remover') return reply.code(400).send({ erro: 'Ação desconhecida.' });
  const mensagem = acaoNoAddon(precisaWow(), nome, acao);
  return { mensagem, status: await statusDosAddons() };
});

// Fase 2: preços do Auctionator x mochila (só leitura do Auctionator.lua)
app.get('/api/leilao', async () => statusLeilao(pastaWow(estado), estado.personagens[estado.personagemAtivo]?.jogo?.bolsas?.itens));

// Aba Compras: menor preço do Auctionator de cada consumível da lista (data/meta/consumiveis.json)
app.get('/api/compras/precos', async () =>
  precosDeCompras(pastaWow(estado), dados.consumiveis?.abas.flatMap((a) => a.linhas.flatMap((l) => l.itens.map((i) => i.id))) ?? []),
);

app.post<{ Body: { nome?: unknown; onde?: unknown } }>('/api/addons/abrir-pasta', async (req) => {
  const { nome, onde } = req.body ?? {};
  return { ok: true, pasta: abrirPasta(precisaWow(), nome, onde) };
});

// Tradutor de Call (programa separado em C:\dev\tradutor-call): só liga e desliga, não mexe no jogo
app.get('/api/tradutor', async () => statusTradutor());
app.post('/api/tradutor/ligar', async () => ligarTradutor());
app.post('/api/tradutor/desligar', async () => desligarTradutor());

// Vários personagens: escolher qual a tela mostra (o jogo também troca sozinho ao logar com outro)
app.post<{ Body: { id?: unknown } }>('/api/personagem-ativo', async (req) => {
  const p = buscarPersonagem(typeof req.body?.id === 'string' ? req.body.id : '');
  estado.personagemAtivo = p.id;
  await salvarEstado();
  return { personagemAtivo: p.id };
});

app.patch<{ Params: { id: string }; Body: { nivel?: number; xpAtual?: number; tempoJogadoMin?: number; nome?: unknown } }>(
  '/api/personagens/:id',
  async (req, reply) => {
    const p = buscarPersonagem(req.params.id);
    const { nivel, xpAtual, tempoJogadoMin, nome } = req.body ?? {};
    if (nome !== undefined) {
      const limpo = typeof nome === 'string' ? nome.trim().replace(/\s+/g, ' ') : '';
      if (limpo.length < 2 || limpo.length > 40) return reply.code(400).send({ erro: 'O nome precisa ter de 2 a 40 letras.' });
      if (limpo !== p.nome) p.historico.push({ quando: new Date().toISOString(), tipo: 'nota', texto: `Nome no app trocado de "${p.nome}" para "${limpo}".` });
      p.nome = limpo;
    }
    if (tempoJogadoMin !== undefined) {
      if (!Number.isInteger(tempoJogadoMin) || tempoJogadoMin < 0 || tempoJogadoMin > 1_000_000) {
        return reply.code(400).send({ erro: 'Tempo jogado inválido.' });
      }
      p.tempoJogadoMin = tempoJogadoMin;
    }
    if (nivel !== undefined) {
      if (!Number.isInteger(nivel) || nivel < 1 || nivel > NIVEL_MAXIMO) {
        return reply.code(400).send({ erro: `Nível precisa ser de 1 a ${NIVEL_MAXIMO}.` });
      }
      if (nivel !== p.nivel) {
        p.historico.push({ quando: new Date().toISOString(), tipo: 'nivel', texto: `Nível ajustado de ${p.nivel} para ${nivel}.` });
      }
      p.nivel = nivel;
    }
    if (xpAtual !== undefined) {
      const limite = xpParaProximo(dados.xp, p.nivel);
      if (!Number.isInteger(xpAtual) || xpAtual < 0 || (limite > 0 && xpAtual >= limite)) {
        return reply.code(400).send({ erro: `XP precisa ser de 0 a ${Math.max(0, limite - 1)} no nível ${p.nivel}.` });
      }
      p.xpAtual = xpAtual;
    }
    await salvarEstado();
    return p;
  },
);

app.put<{ Params: { id: string; questId: string }; Body: { status: StatusQuest; motivo?: string } }>(
  '/api/personagens/:id/quests/:questId',
  async (req, reply) => {
    const p = buscarPersonagem(req.params.id);
    const quest = dados.quests.find((q) => q.id === req.params.questId);
    if (!quest) return reply.code(404).send({ erro: 'Quest não encontrada.' });
    const { status, motivo } = req.body ?? ({} as { status: StatusQuest; motivo?: string });
    if (!STATUS_VALIDOS.includes(status)) return reply.code(400).send({ erro: 'Status inválido.' });
    if (status === 'pulada' && !motivo?.trim()) {
      return reply.code(400).send({ erro: 'Diga o motivo de pular esta quest.' });
    }

    const antes = p.quests[quest.id]?.status ?? 'nao_iniciada';
    const agora = new Date().toISOString();
    let niveis = 0;

    if (antes !== 'concluida' && status === 'concluida' && quest.xp) niveis = aplicarXp(p, dados.xp, quest.xp);
    if (antes === 'concluida' && status !== 'concluida' && quest.xp) niveis = aplicarXp(p, dados.xp, -quest.xp);

    if (status === 'nao_iniciada') delete p.quests[quest.id];
    else p.quests[quest.id] = { status, motivo: status === 'pulada' ? motivo!.trim() : undefined, atualizadoEm: agora };

    if (status === 'concluida' && antes !== 'concluida') {
      p.historico.push({ quando: agora, tipo: 'quest', texto: `Concluiu "${quest.nomePt}".` });
    }
    if (niveis > 0) p.historico.push({ quando: agora, tipo: 'nivel', texto: `Subiu para o nível ${p.nivel}!` });
    if (niveis < 0) p.historico.push({ quando: agora, tipo: 'nivel', texto: `Voltou para o nível ${p.nivel} (quest desmarcada).` });

    await salvarEstado();
    return { personagem: p, niveisGanhos: niveis };
  },
);

// ---------- Coach ----------
interface CorpoCoach {
  nivelTreinado?: number;
  talentosGastos?: number;
  pedraRegresso?: string | null;
  pontoDeVoo?: { id: string; tem: boolean };
  marcarFeito?: string;
  desmarcarFeito?: string;
  pausarHoras?: number | null;
}

app.patch<{ Params: { id: string }; Body: CorpoCoach }>('/api/personagens/:id/coach', async (req, reply) => {
  const p = buscarPersonagem(req.params.id);
  const c = p.coach;
  const b = req.body ?? {};
  const inteiroOk = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= NIVEL_MAXIMO;
  if (b.nivelTreinado !== undefined) {
    if (!inteiroOk(b.nivelTreinado)) return reply.code(400).send({ erro: 'Nível treinado inválido.' });
    c.nivelTreinado = b.nivelTreinado;
  }
  if (b.talentosGastos !== undefined) {
    if (!inteiroOk(b.talentosGastos)) return reply.code(400).send({ erro: 'Pontos de talento inválidos.' });
    c.talentosGastos = b.talentosGastos;
  }
  if (b.pedraRegresso !== undefined) {
    const valida = b.pedraRegresso === null || dados.coach?.guia.estalagens.some((e) => e.id === b.pedraRegresso);
    if (!valida) return reply.code(400).send({ erro: 'Estalagem desconhecida.' });
    c.pedraRegresso = b.pedraRegresso;
  }
  if (b.pontoDeVoo) {
    const { id, tem } = b.pontoDeVoo;
    if (!dados.coach?.guia.pontosDeVoo.some((v) => v.id === id)) return reply.code(400).send({ erro: 'Ponto de voo desconhecido.' });
    c.pontosDeVoo = tem ? [...new Set([...c.pontosDeVoo, id])] : c.pontosDeVoo.filter((x) => x !== id);
  }
  const chaveOk = (k: unknown) => typeof k === 'string' && k.length > 0 && k.length <= 120;
  if (b.marcarFeito !== undefined) {
    if (!chaveOk(b.marcarFeito)) return reply.code(400).send({ erro: 'Item inválido.' });
    c.feitos[b.marcarFeito] = new Date().toISOString();
  }
  if (b.desmarcarFeito !== undefined) {
    if (!chaveOk(b.desmarcarFeito)) return reply.code(400).send({ erro: 'Item inválido.' });
    delete c.feitos[b.desmarcarFeito];
  }
  if (b.pausarHoras !== undefined) {
    c.pausadoAte = b.pausarHoras ? new Date(Date.now() + Math.min(b.pausarHoras, 72) * 3_600_000).toISOString() : null;
  }
  await salvarEstado();
  return p;
});

// ---------- Diário ----------
const TIPOS_NOTA = ['aprendi', 'errei', 'nota'] as const;

app.post<{ Params: { id: string }; Body: { texto: string; tipo?: (typeof TIPOS_NOTA)[number] } }>(
  '/api/personagens/:id/diario',
  async (req, reply) => {
    const p = buscarPersonagem(req.params.id);
    const texto = req.body?.texto?.trim();
    const tipo = req.body?.tipo ?? 'nota';
    if (!texto) return reply.code(400).send({ erro: 'Escreva alguma coisa no diário.' });
    if (texto.length > 2000) return reply.code(400).send({ erro: 'Texto muito longo (máximo 2000 letras).' });
    if (!TIPOS_NOTA.includes(tipo)) return reply.code(400).send({ erro: 'Tipo de anotação inválido.' });
    p.diario.unshift({ id: `n${Date.now().toString(36)}`, quando: new Date().toISOString(), texto, tipo });
    await salvarEstado();
    return p;
  },
);

app.delete<{ Params: { id: string; notaId: string } }>('/api/personagens/:id/diario/:notaId', async (req) => {
  const p = buscarPersonagem(req.params.id);
  p.diario = p.diario.filter((n) => n.id !== req.params.notaId);
  await salvarEstado();
  return p;
});

/** Marca como concluídas todas as quests que vêm antes desta na cadeia (sem somar XP). */
app.post<{ Params: { id: string; questId: string } }>(
  '/api/personagens/:id/quests/:questId/concluir-anteriores',
  async (req, reply) => {
    const p = buscarPersonagem(req.params.id);
    const porId = new Map(dados.quests.map((q) => [q.id, q]));
    const inicio = porId.get(req.params.questId);
    if (!inicio) return reply.code(404).send({ erro: 'Quest não encontrada.' });

    const visitadas = new Set<string>();
    const pilha = [...inicio.preRequisitos];
    while (pilha.length) {
      const id = pilha.pop()!;
      if (visitadas.has(id)) continue;
      visitadas.add(id);
      const q = porId.get(id);
      if (q) pilha.push(...q.preRequisitos);
    }
    const agora = new Date().toISOString();
    let marcadas = 0;
    for (const id of visitadas) {
      if (!porId.has(id)) continue;
      const atual = p.quests[id]?.status;
      if (atual === 'concluida' || atual === 'pulada') continue;
      p.quests[id] = { status: 'concluida', atualizadoEm: agora };
      marcadas += 1;
    }
    if (marcadas > 0) {
      p.historico.push({ quando: agora, tipo: 'quest', texto: `Marcou ${marcadas} quests anteriores a "${inicio.nomePt}" como concluídas.` });
    }
    await salvarEstado();
    return { personagem: p, marcadas };
  },
);

app.setErrorHandler((erro: Error & { statusCode?: number }, _req, reply) => {
  const codigo = erro.statusCode ?? 500;
  if (codigo >= 500) console.error(erro);
  reply.code(codigo).send({ erro: codigo >= 500 ? 'Algo deu errado no servidor local.' : erro.message });
});

// Telas já construídas (npm run build)
const pastaTelas = path.join(pastaRaiz(), 'dist');
if (fs.existsSync(pastaTelas)) {
  app.register(fastifyStatic, { root: pastaTelas });
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/')) return reply.code(404).send({ erro: 'Rota não encontrada.' });
    return reply.sendFile('index.html');
  });
}

export { URL_APP, PORTA };
export const temTelas = () => fs.existsSync(pastaTelas);
export const resumoDados = () => ({ quests: dados.quests.length, pasta: pastaDoUsuario() });

/**
 * Liga o servidor. Se a porta já estiver em uso por outra Bússola de Azeroth
 * (ex.: aberto pelo navegador), devolve jaAberto: true e o endereço dele.
 */
export async function iniciarServidor(): Promise<{ url: string; jaAberto: boolean }> {
  try {
    await app.listen({ host: HOST, port: PORTA });
    // Sincroniza sozinho quando o WoW grava o arquivo do addon (/reload, sair do jogo)
    iniciarObservador(
      () => estado,
      () => {
        const r = sincronizarComJogo(estado, dados);
        if (r.ok) {
          void salvarEstado();
          console.log(`[jogo] ${r.mensagem}`);
        }
        return r.ok;
      },
    );
    return { url: URL_APP, jaAberto: false };
  } catch (erro) {
    if ((erro as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw erro;
    const saude = await fetch(`${URL_APP}/api/saude`)
      .then((r) => r.json() as Promise<{ ok?: boolean; versaoEstado?: number }>)
      .catch(() => null);
    if (saude?.ok && saude.versaoEstado === VERSAO_ESTADO) return { url: URL_APP, jaAberto: true };
    if (saude?.ok) {
      throw new Error(
        'Uma versão ANTIGA da Bússola de Azeroth está aberta (pelo navegador/PowerShell). Feche aquela janela do PowerShell (Ctrl+C) e abra o app de novo.',
        { cause: erro },
      );
    }
    throw new Error(`A porta ${PORTA} está sendo usada por outro programa.`, { cause: erro });
  }
}

export async function pararServidor(): Promise<void> {
  await salvarEstado();
  await app.close();
}
