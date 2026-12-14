// Salva e carrega o progresso do usuário em %APPDATA%\RafonCompanion\progresso.json.
// Regras: escrita atômica (arquivo temporário + renomear), backup diário automático
// e migrações por versão para nunca perder progresso em atualizações.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Config, EstadoCoach, EstadoSalvo, Personagem } from '../shared/types';
import { fotoDoPersonagem, guardarFoto, importarCopiasAntigas, juntarSessoes, linhaVazia } from './linhaDoTempo';

export const VERSAO_ESTADO = 4;
const MAX_BACKUPS = 14;

export function pastaDoUsuario(): string {
  // Para testes: --pasta-dados=<pasta> ou RAFON_DADOS_DIR, sem tocar no progresso real.
  const arg = process.argv.find((a) => a.startsWith('--pasta-dados='));
  if (arg) return arg.slice('--pasta-dados='.length);
  if (process.env.RAFON_DADOS_DIR) return process.env.RAFON_DADOS_DIR;
  const base = process.env.APPDATA ?? path.join(os.homedir(), '.config');
  return path.join(base, 'RafonCompanion');
}

const arquivo = () => path.join(pastaDoUsuario(), 'progresso.json');
const pastaBackups = () => path.join(pastaDoUsuario(), 'backups');

export const CONFIG_PADRAO: Config = {
  versaoJogo: 'classic-forever',
  porta: 4747,
  iniciarComWindows: false,
  tamanhoFonte: 'normal',
  sons: true,
  pastaWow: null,
  sincronizarAuto: true,
};

/** id da quest que estava no diário quando o projeto começou (Cerveja Tremeluz). Definido pelo servidor ao carregar os dados. */
let questAtualInicial: string | null = null;
export function definirQuestAtualInicial(id: string | null) {
  questAtualInicial = id;
}

function personagemInicial(): Personagem {
  const agora = new Date().toISOString();
  const quests: Personagem['quests'] = {};
  if (questAtualInicial) quests[questAtualInicial] = { status: 'andamento', atualizadoEm: agora };
  return {
    id: 'rafon-bruxo',
    nome: 'Rafon Bruxo',
    raca: 'Gnomo',
    classe: 'Sacerdote',
    faccao: 'Aliança',
    base: 'Altaforja',
    nivel: 10,
    xpAtual: 0,
    quests,
    historico: [{ quando: agora, tipo: 'nota', texto: 'Bússola de Azeroth começou a acompanhar o Rafon Bruxo no nível 10.' }],
    criadoEm: agora,
    coach: coachInicial(),
    diario: [],
    tempoJogadoMin: 0,
    linhaDoTempo: linhaVazia(),
  };
}

export function estadoInicial(): EstadoSalvo {
  const p = personagemInicial();
  return {
    versao: VERSAO_ESTADO,
    config: { ...CONFIG_PADRAO },
    personagemAtivo: p.id,
    personagens: { [p.id]: p },
  };
}

export function coachInicial(): EstadoCoach {
  return { nivelTreinado: 0, talentosGastos: 0, pedraRegresso: null, pontosDeVoo: [], feitos: {}, pausadoAte: null };
}

/** Migrações: chave = versão de origem. Cada função leva o estado para a versão seguinte. */
const MIGRACOES: Record<number, (e: Record<string, unknown>) => Record<string, unknown>> = {
  // v1 → v2: Coach, Diário e tempo jogado em cada personagem (nada é apagado).
  1: (e) => {
    const personagens = { ...((e.personagens as Record<string, Record<string, unknown>>) ?? {}) };
    for (const [id, p] of Object.entries(personagens)) {
      personagens[id] = { coach: coachInicial(), diario: [], tempoJogadoMin: 0, ...p };
    }
    return { ...e, versao: 2, personagens };
  },
  // v2 → v3: Linha do Tempo. Começa com a foto de agora e as sessões que o addon já mandou
  // (as cópias de segurança antigas entram depois, em importarCopiasAntigas). Nada é apagado.
  2: (e) => {
    const personagens = { ...((e.personagens as Record<string, Personagem>) ?? {}) };
    for (const [id, p] of Object.entries(personagens)) {
      if (p.linhaDoTempo) continue;
      const linha = linhaVazia();
      guardarFoto(linha, fotoDoPersonagem(p, 'app'));
      juntarSessoes(linha, p.jogo?.sessoes);
      personagens[id] = { ...p, linhaDoTempo: linha };
    }
    return { ...e, versao: 3, personagens };
  },
  // v3 → v4: vários personagens do jogo. Campo novo opcional "idJogo" (GUID do addon 1.48+),
  // preenchido na próxima sincronização. Nada muda nos dados que já existem.
  3: (e) => ({ ...e, versao: 4 }),
};

export function migrar(bruto: Record<string, unknown>): EstadoSalvo {
  let e = { ...bruto };
  let versao = typeof e.versao === 'number' ? e.versao : 1;
  while (versao < VERSAO_ESTADO) {
    const m = MIGRACOES[versao];
    if (!m) throw new Error(`Sem migração da versão ${versao}`);
    e = m(e);
    versao = e.versao as number;
  }
  const estado = e as unknown as EstadoSalvo;
  estado.config = { ...CONFIG_PADRAO, ...(estado.config ?? {}) };
  estado.personagens ??= {};
  if (Object.keys(estado.personagens).length === 0) {
    const p = personagemInicial();
    estado.personagens[p.id] = p;
    estado.personagemAtivo = p.id;
  }
  if (!estado.personagens[estado.personagemAtivo]) {
    estado.personagemAtivo = Object.keys(estado.personagens)[0];
  }
  // Garante campos novos sem sobrescrever o que já existe
  for (const p of Object.values(estado.personagens)) {
    p.coach = { ...coachInicial(), ...(p.coach ?? {}) };
    p.diario ??= [];
    p.tempoJogadoMin ??= 0;
    p.linhaDoTempo ??= linhaVazia();
  }
  return estado;
}

let estadoEmMemoria: EstadoSalvo | null = null;
let filaDeEscrita: Promise<void> = Promise.resolve();
let backupFeitoHoje = '';

export function carregarEstado(): EstadoSalvo {
  if (estadoEmMemoria) return estadoEmMemoria;
  fs.mkdirSync(pastaDoUsuario(), { recursive: true });
  const caminho = arquivo();
  if (fs.existsSync(caminho)) {
    try {
      // Remove o BOM caso o arquivo tenha sido salvo por outro programa (ex.: Bloco de Notas)
      const texto = fs.readFileSync(caminho, 'utf8').replace(/^\uFEFF/, '');
      const bruto = JSON.parse(texto) as Record<string, unknown>;
      estadoEmMemoria = migrar(bruto);
      // Dias antigos para a Linha do Tempo (uma vez só; as cópias continuam intactas)
      importarCopiasAntigas(estadoEmMemoria.personagens, pastaBackups());
    } catch (erro) {
      // Arquivo corrompido: guarda uma cópia e começa do zero sem apagar o original.
      const copia = caminho.replace(/\.json$/, `.corrompido-${Date.now()}.json`);
      fs.copyFileSync(caminho, copia);
      console.error(`[armazenamento] progresso.json ilegível, cópia salva em ${copia}`, erro);
      estadoEmMemoria = estadoInicial();
    }
  } else {
    estadoEmMemoria = estadoInicial();
    fs.writeFileSync(caminho, JSON.stringify(estadoEmMemoria, null, 2), 'utf8');
  }
  return estadoEmMemoria;
}

async function fazerBackupDiario(): Promise<void> {
  const hoje = new Date().toISOString().slice(0, 10);
  if (backupFeitoHoje === hoje || !fs.existsSync(arquivo())) return;
  await fsp.mkdir(pastaBackups(), { recursive: true });
  await fsp.copyFile(arquivo(), path.join(pastaBackups(), `progresso-${hoje}.json`));
  backupFeitoHoje = hoje;
  const lista = (await fsp.readdir(pastaBackups())).filter((n) => n.startsWith('progresso-')).sort();
  for (const antigo of lista.slice(0, Math.max(0, lista.length - MAX_BACKUPS))) {
    await fsp.rm(path.join(pastaBackups(), antigo), { force: true });
  }
}

/** Avisado depois de cada gravação (usado para mandar a cópia para a nuvem). */
let aoSalvar: (() => void) | null = null;
export function quandoSalvar(fn: () => void) {
  aoSalvar = fn;
}

/** Grava o estado atual no disco, em fila, de forma atômica. */
export function salvarEstado(): Promise<void> {
  const estado = carregarEstado();
  const conteudo = JSON.stringify(estado, null, 2);
  filaDeEscrita = filaDeEscrita
    .then(async () => {
      await fazerBackupDiario();
      const tmp = `${arquivo()}.tmp`;
      await fsp.writeFile(tmp, conteudo, 'utf8');
      await fsp.rename(tmp, arquivo());
      aoSalvar?.();
    })
    .catch((erro) => console.error('[armazenamento] falha ao salvar', erro));
  return filaDeEscrita;
}
