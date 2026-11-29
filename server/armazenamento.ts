// Salva e carrega o progresso do usuário em %APPDATA%\RafonCompanion\progresso.json.
// Regras: escrita atômica (arquivo temporário + renomear), backup diário automático
// e migrações por versão para nunca perder progresso em atualizações.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Config, EstadoSalvo, Personagem } from '../shared/types';

export const VERSAO_ESTADO = 1;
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
    historico: [{ quando: agora, tipo: 'nota', texto: 'Rafon Companion começou a acompanhar o Rafon Bruxo no nível 10.' }],
    criadoEm: agora,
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

/** Migrações: chave = versão de origem. Cada função leva o estado para a versão seguinte. */
const MIGRACOES: Record<number, (e: Record<string, unknown>) => Record<string, unknown>> = {
  // Exemplo futuro: 1: (e) => ({ ...e, versao: 2, novoCampo: ... }),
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
      const bruto = JSON.parse(fs.readFileSync(caminho, 'utf8')) as Record<string, unknown>;
      estadoEmMemoria = migrar(bruto);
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
    })
    .catch((erro) => console.error('[armazenamento] falha ao salvar', erro));
  return filaDeEscrita;
}
