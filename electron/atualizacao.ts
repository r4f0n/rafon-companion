// Atualização do app pelo GitHub (Releases de r4f0n/rafon-companion).
// - Ao abrir, a tela pergunta se há versão nova (1 consulta à API pública do GitHub; sem internet, só ignora).
// - "Atualizar" baixa o instalador, confere o SHA-256 que o próprio GitHub informa e abre o instalador.
// Endereços fixos: nada vem da tela, para ninguém conseguir mandar o app baixar outra coisa.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

const REPO = 'r4f0n/rafon-companion';
const API_ULTIMA = `https://api.github.com/repos/${REPO}/releases/latest`;
const PREFIXO_DOWNLOAD = `https://github.com/${REPO}/releases/download/`;
const NOME_INSTALADOR = /^Rafon-Companion-Instalador-(\d+\.\d+\.\d+)\.exe$/;

export interface InfoAtualizacao {
  atual: string;
  /** Versão nova no GitHub (ausente = já está na mais nova ou não deu para consultar) */
  nova?: string;
  notas?: string;
  erro?: string;
}

interface Lancamento {
  versao: string;
  notas: string;
  url: string;
  sha256: string;
  tamanho: number;
}

/** "0.8.12" > "0.8.9" (compara número a número) */
export function versaoMaior(a: string, b: string): boolean {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}

/** Lê a resposta da API do GitHub e acha o instalador (com o SHA-256) */
export function lerLancamento(json: unknown): Lancamento | null {
  const r = json as { tag_name?: unknown; body?: unknown; draft?: unknown; prerelease?: unknown; assets?: unknown };
  if (!r || r.draft === true || r.prerelease === true || !Array.isArray(r.assets)) return null;
  for (const a of r.assets as { name?: unknown; browser_download_url?: unknown; digest?: unknown; size?: unknown }[]) {
    const nome = typeof a.name === 'string' ? a.name : '';
    const m = NOME_INSTALADOR.exec(nome);
    const url = typeof a.browser_download_url === 'string' ? a.browser_download_url : '';
    const digest = typeof a.digest === 'string' ? a.digest : '';
    if (!m || !url.startsWith(PREFIXO_DOWNLOAD) || !/^sha256:[0-9a-f]{64}$/.test(digest)) continue;
    return {
      versao: m[1]!,
      notas: typeof r.body === 'string' ? r.body.slice(0, 500) : '',
      url,
      sha256: digest.slice(7),
      tamanho: typeof a.size === 'number' ? a.size : 0,
    };
  }
  return null;
}

async function buscarLancamento(): Promise<Lancamento | null> {
  const resp = await fetch(API_ULTIMA, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'RafonCompanion' },
    signal: AbortSignal.timeout(15000),
  });
  if (!resp.ok) throw new Error(`GitHub respondeu ${resp.status}`);
  return lerLancamento(await resp.json());
}

export async function verificarAtualizacao(atual: string): Promise<InfoAtualizacao> {
  try {
    const l = await buscarLancamento();
    if (l && versaoMaior(l.versao, atual)) return { atual, nova: l.versao, notas: l.notas };
    return { atual };
  } catch (erro) {
    return { atual, erro: (erro as Error).message };
  }
}

/** Baixa o instalador da versão mais nova, confere o SHA-256 e abre. Devolve uma mensagem de erro ou null. */
export async function baixarEInstalar(atual: string): Promise<string | null> {
  let l: Lancamento | null;
  try {
    l = await buscarLancamento();
  } catch (erro) {
    return `Não consegui falar com o GitHub: ${(erro as Error).message}`;
  }
  if (!l) return 'Não achei o instalador na última versão do GitHub.';
  if (!versaoMaior(l.versao, atual)) return 'Você já está na versão mais nova.';

  const destino = path.join(os.tmpdir(), `Rafon-Companion-Instalador-${l.versao}.exe`);
  try {
    const resp = await fetch(l.url, { headers: { 'User-Agent': 'RafonCompanion' }, signal: AbortSignal.timeout(15 * 60 * 1000) });
    if (!resp.ok) return `O download falhou (${resp.status}).`;
    const bytes = Buffer.from(await resp.arrayBuffer());
    const hash = crypto.createHash('sha256').update(bytes).digest('hex');
    if (hash !== l.sha256) return 'O arquivo baixado não bate com o do GitHub (SHA-256 diferente). Nada foi instalado.';
    fs.writeFileSync(destino, bytes);
  } catch (erro) {
    return `O download falhou: ${(erro as Error).message}`;
  }

  // O instalador fecha o app aberto, instala por cima (o progresso fica em %APPDATA%) e abre a versão nova
  const filho = spawn(destino, [], { detached: true, stdio: 'ignore' });
  filho.unref();
  return null;
}
