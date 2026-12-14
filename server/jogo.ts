// Ligação com o jogo: lê o arquivo que o addon RafonCompanion deixa na pasta WTF.
// SÓ LEITURA de arquivos. Nunca lê memória do jogo, nunca mexe no cliente.
// A única escrita na pasta do WoW é instalar/atualizar o addon, quando o usuário pede.
import fs from 'node:fs';
import path from 'node:path';
import type { ContadorJogo, DadosJogo, EstadoSalvo, InfoJogo, Personagem, ResultadoSincronia, StatusJogo } from '../shared/types';
import { comoLista, lerSavedVariables } from './luaSavedVariables';
import { pastaRaiz } from './dados';
import { gerarLuaDadosAddon } from './dadosAddon';
import { fotoDoPersonagem, guardarFoto, juntarEventos, juntarSessoes, lerFicha, linhaVazia } from './linhaDoTempo';
import { coachInicial } from './armazenamento';

const NOME_ADDON = 'RafonCompanion';

/** Número finito ou undefined (campos novos do addon que podem não vir) */
const numeroOuNada = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** Só as chaves com valor numérico (atributos do item) */
function soNumeros(v: object): Record<string, number> {
  const r: Record<string, number> = {};
  for (const [k, x] of Object.entries(v)) if (typeof x === 'number' && Number.isFinite(x)) r[k] = x;
  return r;
}

/** Lugares comuns da instalação do WoW Forever (e variações) */
const CANDIDATAS = [
  'C:\\Program Files (x86)\\World of Warcraft\\_forever_',
  'C:\\Program Files\\World of Warcraft\\_forever_',
  'D:\\World of Warcraft\\_forever_',
  'D:\\Games\\World of Warcraft\\_forever_',
  'D:\\Jogos\\World of Warcraft\\_forever_',
];

export function pastaWow(estado: EstadoSalvo): string | null {
  const escolhida = estado.config.pastaWow;
  if (escolhida && fs.existsSync(path.join(escolhida, 'Wow.exe'))) return escolhida;
  return CANDIDATAS.find((c) => fs.existsSync(path.join(c, 'Wow.exe'))) ?? null;
}

const pastaAddonNoJogo = (wow: string) => path.join(wow, 'Interface', 'AddOns', NOME_ADDON);
const pastaAddonNoApp = () => path.join(pastaRaiz(), 'addon', NOME_ADDON);

function versaoDoToc(pasta: string): string | null {
  try {
    const toc = fs.readFileSync(path.join(pasta, `${NOME_ADDON}.toc`), 'utf8');
    return /^## Version:\s*(.+)$/m.exec(toc)?.[1].trim() ?? null;
  } catch {
    return null;
  }
}

/** Arquivo SavedVariables mais recente do addon (pode haver mais de uma conta) */
export function arquivoDoAddon(wow: string): { caminho: string; em: Date } | null {
  const contas = path.join(wow, 'WTF', 'Account');
  if (!fs.existsSync(contas)) return null;
  let melhor: { caminho: string; em: Date } | null = null;
  for (const conta of fs.readdirSync(contas)) {
    const caminho = path.join(contas, conta, 'SavedVariables', `${NOME_ADDON}.lua`);
    if (!fs.existsSync(caminho)) continue;
    const em = fs.statSync(caminho).mtime;
    if (!melhor || em > melhor.em) melhor = { caminho, em };
  }
  return melhor;
}

/** Diagnóstico e erros que o addon anotou (sem depender de ter personagem no arquivo) */
function lerDiagnostico(arquivo: string | null): Pick<StatusJogo, 'diagnostico' | 'erros'> {
  if (!arquivo) return { diagnostico: null, erros: [] };
  try {
    const db = (lerSavedVariables(fs.readFileSync(arquivo, 'utf8')).RafonCompanionDB ?? {}) as Record<string, unknown>;
    const d = (db.diagnostico ?? null) as Record<string, unknown> | null;
    return {
      diagnostico: d
        ? {
            versaoAddon: String(d.versaoAddon ?? ''),
            versaoJogo: String(d.versaoJogo ?? ''),
            tocJogo: Number(d.tocJogo ?? 0) || null,
            eventosIgnorados: comoLista<string>(d.eventosIgnorados).map(String),
            temDados: d.temDados === true,
          }
        : null,
      erros: comoLista<Record<string, unknown>>(db.erros).map((e) => ({
        onde: String(e.onde ?? ''),
        msg: String(e.msg ?? ''),
        quando: Number(e.quando ?? 0) ? new Date(Number(e.quando) * 1000).toISOString() : '',
      })),
    };
  } catch {
    return { diagnostico: null, erros: [] };
  }
}

export function statusJogo(estado: EstadoSalvo): StatusJogo {
  const wow = pastaWow(estado);
  const arq = wow ? arquivoDoAddon(wow) : null;
  const versaoInstalada = wow ? versaoDoToc(pastaAddonNoJogo(wow)) : null;
  return {
    pastaWow: wow,
    addonInstalado: !!versaoInstalada,
    versaoAddonInstalada: versaoInstalada,
    versaoAddonApp: versaoDoToc(pastaAddonNoApp()) ?? '?',
    arquivo: arq?.caminho ?? null,
    arquivoEm: arq?.em.toISOString() ?? null,
    sincronizarAuto: estado.config.sincronizarAuto,
    ...lerDiagnostico(arq?.caminho ?? null),
  };
}

/**
 * Instala ou atualiza o addon em Interface\AddOns do WoW:
 * gera RafonCompanion_Dados.lua com os dados atuais do app e copia o resto.
 */
export function instalarAddon(estado: EstadoSalvo, dados: DadosJogo): string {
  const wow = pastaWow(estado);
  if (!wow) throw Object.assign(new Error('Não achei a pasta do WoW. Informe o caminho nas Configurações.'), { statusCode: 400 });
  const origem = pastaAddonNoApp();
  if (!fs.existsSync(origem)) throw new Error('Os arquivos do addon não estão no app.');
  const luaDados = gerarLuaDadosAddon(dados); // gera e confere ANTES de mexer na pasta do jogo
  const destino = pastaAddonNoJogo(wow);
  fs.mkdirSync(destino, { recursive: true });
  for (const nome of fs.readdirSync(origem)) {
    if (nome === ARQUIVO_DADOS) continue;
    const de = path.join(origem, nome);
    if (fs.statSync(de).isFile()) fs.copyFileSync(de, path.join(destino, nome));
  }
  fs.writeFileSync(path.join(destino, ARQUIVO_DADOS), luaDados, 'utf8');
  // Se o addon já anotou a versão do jogo, o .toc passa a declarar exatamente ela
  const arq = arquivoDoAddon(wow);
  const toc = lerDiagnostico(arq?.caminho ?? null).diagnostico?.tocJogo;
  if (toc) {
    const caminhoToc = path.join(destino, `${NOME_ADDON}.toc`);
    const texto = fs.readFileSync(caminhoToc, 'utf8').replace(/^## Interface:.*$/m, `## Interface: ${toc}`);
    fs.writeFileSync(caminhoToc, texto, 'utf8');
  }
  return destino;
}

const ARQUIVO_DADOS = 'RafonCompanion_Dados.lua';

// ---------- Leitura e aplicação ----------
export interface FotoAddon {
  nome?: string;
  /** Código único do personagem (addon 1.48+) */
  guid?: string;
  reino?: string;
  /** Tokens do jogo em inglês: "PRIEST", "Gnome", "Alliance" */
  classe?: string;
  raca?: string;
  faccao?: string;
  nivel?: number;
  xp?: number;
  /** 0 = anotação vazia (jogo saindo); é ignorada */
  xpMax?: number;
  descansado?: number;
  dinheiro?: number;
  zona?: string;
  subzona?: string;
  pedra?: string;
  concluidas?: unknown;
  diario?: unknown;
  talentos?: { livres?: number; arvores?: unknown };
  magias?: unknown;
  profissoes?: unknown;
  tempoJogado?: number;
  voos?: unknown;
  equipamento?: unknown;
  bolsas?: { livres?: number; total?: number; missao?: unknown; itens?: unknown };
  reputacoes?: unknown;
  sessoes?: unknown;
  mortesTotal?: number;
  ficha?: unknown;
  eventos?: unknown;
  contador?: unknown;
  atualizado?: number;
}

const normalizar = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');

const CLASSES: Record<string, string> = {
  WARRIOR: 'Guerreiro',
  PALADIN: 'Paladino',
  HUNTER: 'Caçador',
  ROGUE: 'Ladino',
  PRIEST: 'Sacerdote',
  SHAMAN: 'Xamã',
  MAGE: 'Mago',
  WARLOCK: 'Bruxo',
  DRUID: 'Druida',
};
const RACAS: Record<string, { nome: string; base: string }> = {
  Human: { nome: 'Humano', base: 'Ventobravo' },
  Dwarf: { nome: 'Anão', base: 'Altaforja' },
  Gnome: { nome: 'Gnomo', base: 'Altaforja' },
  NightElf: { nome: 'Elfo Noturno', base: 'Darnassus' },
  Orc: { nome: 'Orc', base: 'Orgrimmar' },
  Troll: { nome: 'Troll', base: 'Orgrimmar' },
  Tauren: { nome: 'Tauren', base: 'Penhasco do Trovão' },
  Scourge: { nome: 'Morto-vivo', base: 'Cidade Baixa' },
  // Raça nova do WoW Forever (Aliança e Horda). A cidade inicial ainda não foi confirmada.
  Skyborne: { nome: 'Celonato Moldavento', base: '' },
};

/**
 * App que nunca foi ligado ao jogo (ex.: recém-instalado no PC do amigo) começa com o "Rafon Bruxo" padrão.
 * Na 1ª sincronização com outro personagem, o app passa a ser dele: nome, raça, classe, facção e cidade.
 * Quem já sincronizou com o próprio personagem (o Rafa) nunca é trocado.
 */
export function adotarPersonagemDoJogo(p: Personagem, foto: FotoAddon, agora: string): boolean {
  if (!foto.nome) return false;
  // Mesmo personagem (o jogo diz "Rafon" e o app "Rafon Bruxo"): não troca, igual ao escolherFoto
  const mesmo = (nomeJogo: string) => {
    const n = normalizar(nomeJogo);
    return !!n && (normalizar(p.nome) === n || normalizar(p.nome).startsWith(n));
  };
  // Já sincronizou com o personagem dele (o app do Rafa): nunca troca.
  // Já sincronizou com outro personagem sem trocar o nome (app 0.8.12 do amigo): troca agora.
  if (p.jogo && (!p.jogo.nomeNoJogo || mesmo(p.jogo.nomeNoJogo))) return false;
  if (mesmo(foto.nome)) return false;
  const antes = p.nome;
  p.nome = foto.nome;
  const classe = CLASSES[String(foto.classe ?? '').toUpperCase()];
  if (classe) p.classe = classe;
  const raca = RACAS[String(foto.raca ?? '')];
  if (raca) {
    p.raca = raca.nome;
    p.base = raca.base;
  }
  if (foto.faccao === 'Alliance') p.faccao = 'Aliança';
  else if (foto.faccao === 'Horde') p.faccao = 'Horda';
  // Tira a quest que o perfil padrão marca como "em andamento" ao nascer (a sincronização refaz o resto)
  for (const [id, q] of Object.entries(p.quests)) {
    if (q.status === 'andamento' && q.atualizadoEm === p.criadoEm) delete p.quests[id];
  }
  p.historico.push({ quando: agora, tipo: 'nota', texto: `O app passou a acompanhar ${p.nome} (${p.raca} ${p.classe}), lido do jogo. Antes estava com o perfil padrão "${antes}".` });
  return true;
}

const classeDaFoto = (f: FotoAddon) => CLASSES[String(f.classe ?? '').toUpperCase()];
const racaDaFoto = (f: FotoAddon) => RACAS[String(f.raca ?? '')]?.nome ?? (f.raca ? String(f.raca) : undefined);

/**
 * Este perfil do app é deste personagem do jogo?
 * Com o código único (addon 1.48+) a resposta é exata. Sem ele (addon antigo), precisa bater
 * nome, classe e raça: dois "Rafon" de classes diferentes nunca se misturam.
 */
function perfilCombina(p: Personagem, foto: FotoAddon): boolean {
  if (p.idJogo && foto.guid) return p.idJogo === foto.guid;
  if (!p.jogo) return false; // perfil que nunca leu o jogo: tratado à parte (adoção)
  const classe = classeDaFoto(foto);
  const raca = racaDaFoto(foto);
  if (classe && p.classe !== classe) return false;
  if (raca && p.raca !== raca) return false;
  const n = normalizar(String(foto.nome ?? ''));
  if (!n) return false;
  return normalizar(p.jogo.nomeNoJogo || p.nome) === n || normalizar(p.nome).startsWith(n);
}

function idLivre(estado: EstadoSalvo, base: string): string {
  const raiz = normalizar(base) ? base.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : 'personagem';
  let id = raiz;
  for (let i = 2; estado.personagens[id]; i++) id = `${raiz}-${i}`;
  return id;
}

/** Perfil novo para um personagem do jogo que o app ainda não conhecia */
function novoPerfilDoJogo(estado: EstadoSalvo, foto: FotoAddon, agora: string): Personagem {
  const classe = classeDaFoto(foto) ?? 'Classe ?';
  const raca = RACAS[String(foto.raca ?? '')];
  const nomeJogo = String(foto.nome ?? 'Personagem');
  const nome = `${nomeJogo} (${classe})`;
  const p: Personagem = {
    id: idLivre(estado, `${nomeJogo}-${classe}`),
    nome,
    raca: raca?.nome ?? String(foto.raca ?? '?'),
    classe,
    faccao: foto.faccao === 'Horde' ? 'Horda' : 'Aliança',
    base: raca?.base ?? '',
    nivel: Number.isInteger(foto.nivel) && foto.nivel! >= 1 ? foto.nivel! : 1,
    xpAtual: 0,
    quests: {},
    historico: [{ quando: agora, tipo: 'nota', texto: `A Bússola de Azeroth começou a acompanhar ${nome}, lido do jogo.` }],
    criadoEm: agora,
    coach: coachInicial(),
    diario: [],
    tempoJogadoMin: 0,
    linhaDoTempo: linhaVazia(),
    ...(foto.guid ? { idJogo: foto.guid } : {}),
  };
  estado.personagens[p.id] = p;
  return p;
}

/** Acha (ou cria) o perfil do personagem que está no jogo */
export function perfilDoJogo(estado: EstadoSalvo, foto: FotoAddon, agora: string): { p: Personagem; adotou: boolean; novo: boolean } {
  const perfis = Object.values(estado.personagens);
  const achado = perfis.find((x) => perfilCombina(x, foto));
  if (achado) return { p: achado, adotou: false, novo: false };
  // App que nunca leu o jogo (ex.: recém-instalado no PC do amigo): o perfil padrão vira o personagem dele.
  // Perfil que já leu o jogo nunca é "adotado" por outro personagem: o outro ganha perfil próprio.
  if (perfis.length === 1 && !perfis[0].jogo) {
    const unico = perfis[0];
    return { p: unico, adotou: adotarPersonagemDoJogo(unico, foto, agora), novo: false };
  }
  // App 0.8.12 do amigo: leu o personagem dele, mas o perfil ficou com o nome padrão "Rafon Bruxo"
  const n = normalizar(String(foto.nome ?? ''));
  const travado = perfis.find((x) => x.jogo && n && normalizar(x.jogo.nomeNoJogo) === n && !normalizar(x.nome).startsWith(n));
  if (perfis.length === 1 && travado && adotarPersonagemDoJogo(travado, foto, agora)) return { p: travado, adotou: true, novo: false };
  return { p: novoPerfilDoJogo(estado, foto, agora), adotou: false, novo: true };
}

/** Personagem que estava no jogo na última leitura (para trocar o ativo só quando ele muda) */
let ultimoNoJogo: string | null = null;

export function sincronizarComJogo(estado: EstadoSalvo, dados: DadosJogo): ResultadoSincronia {
  const vazio = (mensagem: string): ResultadoSincronia => ({ ok: false, mensagem, questsNovas: 0, emAndamento: 0, mudouNivel: false });
  const wow = pastaWow(estado);
  if (!wow) return vazio('Não achei a pasta do WoW.');
  const arq = arquivoDoAddon(wow);
  if (!arq) return vazio('Ainda não há dados do addon. Entre no jogo com o addon ligado e digite /reload.');

  let bruto: Record<string, unknown>;
  try {
    bruto = lerSavedVariables(fs.readFileSync(arq.caminho, 'utf8'));
  } catch (erro) {
    return vazio(`Não consegui ler o arquivo do addon: ${(erro as Error).message}`);
  }
  const db = (bruto.RafonCompanionDB ?? {}) as { personagens?: Record<string, FotoAddon> };
  // Ignora anotações vazias (feitas quando o jogo já tinha "esvaziado" os dados ao sair).
  // A foto mais nova é a do personagem que você está jogando agora.
  const fotosBoas = Object.values(db.personagens ?? {}).filter((f) => Number(f.xpMax ?? 0) > 0);
  const foto = [...fotosBoas].sort((a, b) => (b.atualizado ?? 0) - (a.atualizado ?? 0))[0];
  if (!foto) return vazio('O arquivo do addon ainda não tem dados bons do personagem. Entre no jogo, espere uns segundos e digite /reload.');

  const agora = new Date().toISOString();
  const { p, adotou, novo } = perfilDoJogo(estado, foto, agora);
  if (foto.guid && !p.idJogo) p.idJogo = foto.guid;
  // Trocou de personagem no jogo (ou o app acabou de abrir): a tela passa a mostrar quem está jogando
  const quemJoga = foto.guid || `${foto.nome}|${foto.classe}|${foto.raca}`;
  let trocouPara: string | undefined;
  if (quemJoga !== ultimoNoJogo || novo) {
    ultimoNoJogo = quemJoga;
    if (estado.personagemAtivo !== p.id) {
      estado.personagemAtivo = p.id;
      trocouPara = p.nome;
    }
  }
  const concluidas = new Set(comoLista<number>(foto.concluidas).map(Number));
  const diario = comoLista<Record<string, unknown>>(foto.diario).map((q) => ({
    id: Number(q.id ?? 0),
    titulo: String(q.titulo ?? ''),
    nivel: Number(q.nivel ?? 0),
    completa: q.completa === true,
    objetivos: comoLista<Record<string, unknown>>(q.objetivos).map((o) => ({ texto: String(o.texto ?? ''), feito: o.feito === true })),
  }));
  const noDiario = new Set(diario.map((q) => q.id));

  // Quests do mapa
  let questsNovas = 0;
  let emAndamento = 0;
  const idsNoMapa = new Set<number>();
  for (const q of dados.quests) {
    const wid = q.wowheadId ?? Number(q.id.slice(1));
    idsNoMapa.add(wid);
    const atual = p.quests[q.id]?.status ?? 'nao_iniciada';
    if (concluidas.has(wid)) {
      if (atual !== 'concluida') {
        p.quests[q.id] = { status: 'concluida', atualizadoEm: agora };
        questsNovas++;
      }
    } else if (noDiario.has(wid) && atual !== 'andamento' && atual !== 'concluida') {
      p.quests[q.id] = { status: 'andamento', atualizadoEm: agora };
      emAndamento++;
    }
  }

  // Nível e XP exatos do jogo
  const nivelAntes = p.nivel;
  if (Number.isInteger(foto.nivel) && foto.nivel! >= 1) p.nivel = foto.nivel!;
  if (Number.isInteger(foto.xp) && foto.xp! >= 0) p.xpAtual = foto.xp!;
  const mudouNivel = p.nivel !== nivelAntes;

  // Coach: talentos, magias e Pedra de Regresso
  const arvores = comoLista<Record<string, unknown>>(foto.talentos?.arvores).map((a) => ({
    nome: String(a.nome ?? ''),
    pontos: Number(a.pontos ?? 0),
    talentos: comoLista<Record<string, unknown>>(a.talentos).map((t) => ({
      nome: String(t.nome ?? ''),
      pontos: Number(t.pontos ?? 0),
      maximo: Number(t.maximo ?? 0),
    })),
  }));
  p.coach.talentosGastos = arvores.reduce((s, a) => s + a.pontos, 0);
  const magias = comoLista<Record<string, unknown>>(foto.magias)
    .map((m) => Number(m.id ?? 0))
    .filter((id) => id > 0);
  if (magias.length) {
    p.coach.magiasConhecidas = magias;
    p.coach.nivelTreinado = p.nivel; // o alerta passa a usar a lista exata de magias
  }
  const pedra = String(foto.pedra ?? '');
  if (pedra && dados.coach) {
    const alvo = normalizar(pedra);
    const estalagem = dados.coach.guia.estalagens.find(
      (e) => normalizar(e.nome).includes(alvo) || normalizar(e.npc.local ?? '') === alvo || normalizar(e.zona) === alvo,
    );
    if (estalagem) p.coach.pedraRegresso = estalagem.id;
  }
  if (foto.tempoJogado && foto.tempoJogado > 0) p.tempoJogadoMin = Math.round(foto.tempoJogado / 60);

  // Pontos de voo descobertos (o addon anota quando você abre o mapa do grifo)
  const voos = comoLista<string>(foto.voos).map((v) => normalizar(String(v)));
  if (voos.length && dados.coach) {
    for (const v of dados.coach.guia.pontosDeVoo) {
      const chave = normalizar(v.nome.replace(/^ponto de voo (de|do|da)\s+/i, ''));
      if (chave && voos.some((n) => n.startsWith(chave)) && !p.coach.pontosDeVoo.includes(v.id)) {
        p.coach.pontosDeVoo = [...p.coach.pontosDeVoo, v.id];
      }
    }
  }

  const info: InfoJogo = {
    sincronizadoEm: agora,
    arquivoEm: arq.em.toISOString(),
    fotoEm: foto.atualizado ? new Date(foto.atualizado * 1000).toISOString() : arq.em.toISOString(),
    nomeNoJogo: String(foto.nome ?? ''),
    dinheiroCobre: Number(foto.dinheiro ?? 0),
    xpDescansado: Number(foto.descansado ?? 0),
    zona: String(foto.zona ?? ''),
    subzona: String(foto.subzona ?? ''),
    pedra,
    profissoes: comoLista<Record<string, unknown>>(foto.profissoes).map((x) => ({
      nome: String(x.nome ?? ''),
      nivel: Number(x.nivel ?? 0),
      maximo: Number(x.maximo ?? 0),
    })),
    diario,
    concluidasForaDoMapa: [...concluidas].filter((id) => !idsNoMapa.has(id)).sort((a, b) => a - b),
    totalConcluidas: concluidas.size,
    talentos: { livres: Number(foto.talentos?.livres ?? 0), arvores },
    magias,
    equipamento: comoLista<Record<string, unknown>>(foto.equipamento).map((e) => ({
      slot: Number(e.slot ?? 0),
      local: String(e.local_ ?? ''),
      nome: String(e.nome ?? ''),
      qualidade: Number(e.qualidade ?? 0),
      nivelItem: Number(e.nivelItem ?? 0),
      int: Number(e.int ?? 0),
      esp: Number(e.esp ?? 0),
      vig: Number(e.vig ?? 0),
      armadura: Number(e.armadura ?? 0),
      // Addon 1.44+: só entra quando veio
      ...(numeroOuNada(e.id) !== undefined ? { id: numeroOuNada(e.id) } : {}),
      ...(numeroOuNada(e.nivelReq) !== undefined ? { nivelReq: numeroOuNada(e.nivelReq) } : {}),
      ...(typeof e.equip === 'string' ? { equip: e.equip } : {}),
      ...(numeroOuNada(e.classe) !== undefined ? { classe: numeroOuNada(e.classe) } : {}),
      ...(numeroOuNada(e.subclasse) !== undefined ? { subclasse: numeroOuNada(e.subclasse) } : {}),
      ...(e.atributos && typeof e.atributos === 'object' ? { atributos: soNumeros(e.atributos) } : {}),
      ...(numeroOuNada(e.durAtual) !== undefined ? { durAtual: numeroOuNada(e.durAtual) } : {}),
      ...(numeroOuNada(e.durMax) !== undefined ? { durMax: numeroOuNada(e.durMax) } : {}),
      ...(numeroOuNada(e.nota) !== undefined ? { nota: numeroOuNada(e.nota) } : {}),
    })),
    bolsas: foto.bolsas
      ? {
          livres: Number(foto.bolsas.livres ?? 0),
          total: Number(foto.bolsas.total ?? 0),
          missao: comoLista<Record<string, unknown>>(foto.bolsas.missao).map((m) => ({ id: Number(m.id ?? 0), nome: String(m.nome ?? ''), qtd: Number(m.qtd ?? 0) })),
          // Addon 1.34+: todos os itens (para comparar com o leilão)
          ...(foto.bolsas.itens !== undefined
            ? {
                itens: comoLista<Record<string, unknown>>(foto.bolsas.itens)
                  .map((m) => ({
                    id: Number(m.id ?? 0),
                    nome: String(m.nome ?? ''),
                    qtd: Number(m.qtd ?? 0),
                    venda: Number(m.venda ?? 0),
                    qualidade: Number(m.qualidade ?? 0),
                    ...(m.preso === true ? { preso: true } : {}),
                  }))
                  .filter((m) => m.id > 0 && m.qtd > 0),
              }
            : {}),
        }
      : undefined,
    reputacoes: comoLista<Record<string, unknown>>(foto.reputacoes).map((r) => ({
      nome: String(r.nome ?? ''),
      nivel: Number(r.nivel ?? 0),
      valor: Number(r.valor ?? 0),
      max: Number(r.max ?? 0),
    })),
    sessoes: comoLista<Record<string, unknown>>(foto.sessoes).map((s) => ({
      inicio: new Date(Number(s.inicio ?? 0) * 1000).toISOString(),
      fim: new Date(Number(s.fim ?? s.inicio ?? 0) * 1000).toISOString(),
      xp: Number(s.xp ?? 0),
      quests: Number(s.quests ?? 0),
      mortes: Number(s.mortes ?? 0),
      nivelIni: Number(s.nivelIni ?? 0),
      nivelFim: Number(s.nivelFim ?? 0),
      zona: String(s.zona ?? ''),
      ...(typeof s.ouro === 'number' ? { ouro: s.ouro } : {}),
      ...(typeof s.xpHoraCaca === 'number' ? { xpHoraCaca: s.xpHoraCaca } : {}),
    })),
    mortesTotal: Number(foto.mortesTotal ?? 0),
    xpMax: Number(foto.xpMax ?? 0) || undefined,
    ficha: lerFicha(foto.ficha),
    contador: lerContador(foto.contador),
  };
  p.jogo = info;

  // Linha do Tempo: foto do dia (a mais nova vence), sessões acumuladas e acontecimentos sem duplicar
  guardarFoto(p.linhaDoTempo, fotoDoPersonagem(p, 'jogo'));
  juntarSessoes(p.linhaDoTempo, info.sessoes);
  juntarEventos(p.linhaDoTempo, comoLista<Record<string, unknown>>(foto.eventos));

  const partes = [];
  if (questsNovas) partes.push(`${questsNovas} quests concluídas`);
  if (emAndamento) partes.push(`${emAndamento} em andamento`);
  if (mudouNivel) partes.push(`nível ${p.nivel}`);
  if (adotou) partes.unshift(`agora acompanhando ${p.nome} (${p.classe})`);
  else if (novo) partes.unshift(`perfil novo para ${p.nome}`);
  else if (trocouPara) partes.unshift(`mostrando ${p.nome}`);
  const mensagem = partes.length ? `Sincronizado com o jogo: ${partes.join(', ')}.` : 'Sincronizado com o jogo. Tudo já estava em dia.';
  if (questsNovas || emAndamento || mudouNivel) p.historico.push({ quando: agora, tipo: 'quest', texto: mensagem });
  return { ok: true, mensagem, questsNovas, emAndamento, mudouNivel, ...(trocouPara ? { trocouPara } : {}), ...(novo ? { perfilNovo: true } : {}) };
}

/** Contador de XP do addon 1.42+ (números opcionais ficam de fora quando o jogo ainda não tinha) */
function lerContador(v: unknown): ContadorJogo | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const c = v as Record<string, unknown>;
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);
  if (!n(c.bichos)) return undefined;
  const opcionais = { intervalo: n(c.intervalo), xpHora: n(c.xpHora), faltamBichos: n(c.faltamBichos), tempo: n(c.tempo), bichosDescanso: n(c.bichosDescanso), saqueBicho: n(c.saqueBicho), lixoItens: n(c.lixoItens), lixoValor: n(c.lixoValor) };
  return {
    quando: new Date((n(c.quando) ?? 0) * 1000).toISOString(),
    bichos: n(c.bichos) ?? 0,
    xpBicho: n(c.xpBicho) ?? 0,
    falta: n(c.falta) ?? 0,
    ...Object.fromEntries(Object.entries(opcionais).filter(([, x]) => x !== undefined)),
  };
}

// ---------- Observador: sincroniza sozinho quando o jogo grava o arquivo ----------
let ultimoProcessado = 0;

/** aoMudar devolve false se a leitura falhou (ex.: o jogo ainda estava gravando) para tentar de novo */
export function iniciarObservador(obterEstado: () => EstadoSalvo, aoMudar: () => boolean) {
  const verificar = () => {
    try {
      const estado = obterEstado();
      if (!estado.config.sincronizarAuto) return;
      const wow = pastaWow(estado);
      const arq = wow ? arquivoDoAddon(wow) : null;
      if (!arq) return;
      const em = arq.em.getTime();
      // O arquivo é um só para todos os personagens: vale a leitura mais nova de qualquer perfil
      const jaVisto = Math.max(0, ...Object.values(estado.personagens).map((x) => (x.jogo?.arquivoEm ? new Date(x.jogo.arquivoEm).getTime() : 0)));
      if (em <= ultimoProcessado || jaVisto >= em) {
        ultimoProcessado = Math.max(ultimoProcessado, em);
        return;
      }
      ultimoProcessado = em;
      if (!aoMudar()) ultimoProcessado = 0;
    } catch (erro) {
      console.error('[jogo] falha ao verificar o arquivo do addon', erro);
    }
  };
  verificar();
  return setInterval(verificar, 5000);
}
