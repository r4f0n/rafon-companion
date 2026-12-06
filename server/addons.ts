// Gerenciador de addons (aba Addons).
// Só mexe dentro de <WoW>\Interface\AddOns, e só quando o Rafa clica.
// Nunca apaga nada: substituir ou remover sempre move a pasta antiga para AddOns\_backup.
// Não toca no Wow.exe, não lê memória, não injeta nada. Ver se o jogo está aberto = só a lista de programas do Windows.
import { execFile, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { unzipSync } from 'fflate';
import type { AcaoAddon, AddonNaPasta, ClienteWow, ResultadoInstalacaoAddon, StatusAddons } from '../shared/types';

export const ADDON_PROTEGIDO = 'RafonCompanion';
export const PASTA_BACKUP = '_backup';
export const PASTA_DESATIVADOS = '_desativados';
export const LIMITE_ZIP = 50 * 1024 * 1024;
const LIMITE_EXTRAIDO = 300 * 1024 * 1024;

/** Sufixos de .toc por versão do jogo (ex.: Auctionator_Vanilla.toc, Questie_Forever.toc, Details_Camelot.toc) */
const SUFIXO_SABOR = /[-_](Mainline|Classic|Vanilla|TBC|BCC|Wrath|WOTLKC|Cata|Mists|Standard|Forever|Camelot)$/i;

const erro = (mensagem: string, statusCode = 400) => Object.assign(new Error(mensagem), { statusCode });

/** Mensagem clara para os erros do Windows ao mexer em pastas */
export function mensagemDeErro(e: unknown): string {
  const codigo = (e as NodeJS.ErrnoException)?.code;
  if (codigo === 'EPERM' || codigo === 'EACCES')
    return 'O Windows não deixou mexer na pasta (permissão). Feche o WoW e tente de novo. Se continuar, abra o Rafon Companion como administrador.';
  if (codigo === 'EBUSY') return 'Algum arquivo está em uso. Feche o WoW e tente de novo.';
  if (codigo === 'ENOSPC') return 'O disco está cheio.';
  if (codigo === 'ENOENT') return 'A pasta não existe mais. Atualize a lista.';
  return (e as Error)?.message || 'Algo deu errado.';
}

export const pastaAddOns = (wow: string) => path.join(wow, 'Interface', 'AddOns');

/** Garante que Interface\AddOns existe (cria se faltar) */
export function garantirAddOns(wow: string): string {
  const p = pastaAddOns(wow);
  fs.mkdirSync(p, { recursive: true });
  return p;
}

// ---------- Leitura de .toc ----------
const limparTexto = (s: string) =>
  s
    .replace(/\|c[0-9a-fA-F]{8}/g, '')
    .replace(/\|r/g, '')
    .replace(/\|T[^|]*\|t/g, '')
    .trim();

export function lerToc(texto: string): Record<string, string> {
  const campos: Record<string, string> = {};
  for (const linha of texto.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const m = /^##\s*([^:]+?)\s*:\s*(.*)$/.exec(linha);
    if (m && !(m[1] in campos)) campos[m[1]] = m[2].trim();
  }
  return campos;
}

export const nomeBaseDoToc = (arquivo: string) => path.basename(arquivo, path.extname(arquivo)).replace(SUFIXO_SABOR, '');
const nomeDoToc = (arquivo: string) => path.basename(arquivo, path.extname(arquivo));
/** O jogo carrega o .toc com o nome exato da pasta (QuestieDB_Forever/QuestieDB_Forever.toc) ou nome + sufixo de versão */
const tocDaPasta = (arquivo: string, pasta: string) =>
  [nomeDoToc(arquivo), nomeBaseDoToc(arquivo)].some((n) => n.toLowerCase() === pasta.toLowerCase());

const numerosInterface = (v: string | undefined) =>
  (v ?? '')
    .split(',')
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);

export function lerAddon(pai: string, pasta: string, clienteInterface: number | null): AddonNaPasta {
  const dir = path.join(pai, pasta);
  let arquivos: string[] = [];
  try {
    arquivos = fs.readdirSync(dir);
  } catch {
    /* pasta sumiu ou sem permissão: mostra sem .toc */
  }
  // Só valem os .toc com o mesmo nome da pasta (o jogo ignora os outros)
  const tocs = arquivos.filter((a) => a.toLowerCase().endsWith('.toc') && tocDaPasta(a, pasta));
  const lidos = new Map<string, Record<string, string>>();
  const interfaces = new Set<number>();
  for (const t of tocs) {
    try {
      const c = lerToc(fs.readFileSync(path.join(dir, t), 'utf8'));
      lidos.set(t, c);
      numerosInterface(c.Interface).forEach((n) => interfaces.add(n));
    } catch {
      /* .toc ilegível: segue com os outros */
    }
  }
  // Principal = o .toc que o jogo carrega: o que serve para a versão do cliente (ex.: Questie_Forever.toc);
  // senão o sem sufixo; senão o primeiro
  const doCliente = clienteInterface !== null ? tocs.find((t) => numerosInterface(lidos.get(t)?.Interface).includes(clienteInterface)) : undefined;
  const principal = doCliente ?? tocs.find((t) => t.toLowerCase() === `${pasta.toLowerCase()}.toc`) ?? tocs[0];
  const campos: Record<string, string> = (principal && lidos.get(principal)) || {};
  const versao = campos.Version && !campos.Version.includes('@') ? limparTexto(campos.Version) : null;
  const lista = [...interfaces].sort((a, b) => a - b);
  return {
    pasta,
    titulo: limparTexto(campos['Title-ptBR'] ?? campos.Title ?? '') || pasta,
    versao,
    interfaces: lista,
    tocs,
    diferente: tocs.length > 0 && clienteInterface !== null && !lista.includes(clienteInterface),
    semToc: tocs.length === 0,
    protegido: pasta.toLowerCase() === ADDON_PROTEGIDO.toLowerCase(),
  };
}

function listarPastas(pai: string, clienteInterface: number | null): AddonNaPasta[] {
  if (!fs.existsSync(pai)) return [];
  return fs
    .readdirSync(pai, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('_'))
    .map((d) => lerAddon(pai, d.name, clienteInterface))
    .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
}

// ---------- Versão do cliente ----------
export function familiaDaInterface(n: number | null): string | null {
  if (!n) return null;
  if (n >= 100000) return 'Retail (atual)';
  const grande = Math.floor(n / 10000);
  const nomes: Record<number, string> = { 1: 'Classic', 2: 'Burning Crusade', 3: 'Wrath of the Lich King', 4: 'Cataclysm', 5: 'Mists of Pandaria' };
  return nomes[grande] ? `${nomes[grande]} (família ${grande}.x)` : `família ${grande}.x`;
}

const versaoDaInterface = (n: number) => `${Math.floor(n / 10000)}.${Math.floor(n / 100) % 100}.${n % 100}`;

let cacheExe: { caminho: string; versao: string | null } | null = null;
function versaoDoExe(exe: string): string | null {
  if (cacheExe?.caminho === exe) return cacheExe.versao;
  let versao: string | null;
  try {
    // Lê só a "versão do arquivo" que o Windows mostra em Propriedades (não abre o jogo)
    const r = spawnSyncSeguro('powershell.exe', ['-NoProfile', '-Command', `(Get-Item -LiteralPath '${exe.replace(/'/g, "''")}').VersionInfo.FileVersion`]);
    versao = r?.trim() || null;
  } catch {
    versao = null;
  }
  cacheExe = { caminho: exe, versao };
  return versao;
}

function spawnSyncSeguro(cmd: string, args: string[]): string | null {
  if (process.platform !== 'win32') return null;
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 5000, windowsHide: true });
  return r.status === 0 ? r.stdout : null;
}

/**
 * Versão do cliente. Ordem: o que o nosso addon anotou dentro do jogo (exato),
 * depois a Interface do .toc do RafonCompanion instalado, depois a versão do Wow.exe.
 */
export function detectarCliente(wow: string, doAddon: { tocJogo: number | null; versaoJogo: string } | null): ClienteWow {
  if (doAddon?.tocJogo) {
    return { interface: doAddon.tocJogo, versao: doAddon.versaoJogo || versaoDaInterface(doAddon.tocJogo), fonte: 'addon', familia: familiaDaInterface(doAddon.tocJogo) };
  }
  const nosso = lerAddon(pastaAddOns(wow), ADDON_PROTEGIDO, null);
  if (nosso.interfaces.length) {
    const n = nosso.interfaces[nosso.interfaces.length - 1];
    return { interface: n, versao: versaoDaInterface(n), fonte: 'toc', familia: familiaDaInterface(n) };
  }
  const exe = versaoDoExe(path.join(wow, 'Wow.exe'));
  if (exe) {
    const [a, b, c] = exe.split('.').map(Number);
    const n = Number.isFinite(a) && Number.isFinite(b) ? a * 10000 + b * 100 + (Number.isFinite(c) ? c : 0) : null;
    return { interface: n, versao: exe, fonte: 'exe', familia: familiaDaInterface(n) };
  }
  return { interface: null, versao: null, fonte: null, familia: null };
}

// ---------- Jogo aberto? ----------
/** Só olha a lista de programas abertos do Windows (tasklist). Não toca no jogo. */
export function jogoAberto(): Promise<boolean> {
  if (process.platform !== 'win32') return Promise.resolve(false);
  return new Promise((ok) => {
    execFile('tasklist', ['/FI', 'IMAGENAME eq Wow.exe', '/NH', '/FO', 'CSV'], { timeout: 4000, windowsHide: true }, (e, saida) => {
      ok(!e && /"wow\.exe"/i.test(String(saida)));
    });
  });
}

export async function statusAddons(wow: string | null, doAddon: { tocJogo: number | null; versaoJogo: string } | null): Promise<StatusAddons> {
  const aberto = await jogoAberto();
  if (!wow) return { pastaWow: null, pastaAddons: null, cliente: { interface: null, versao: null, fonte: null, familia: null }, jogoAberto: aberto, ativos: [], desativados: [] };
  const cliente = detectarCliente(wow, doAddon);
  const addons = pastaAddOns(wow);
  return {
    pastaWow: wow,
    pastaAddons: fs.existsSync(addons) ? addons : null,
    cliente,
    jogoAberto: aberto,
    ativos: listarPastas(addons, cliente.interface),
    desativados: listarPastas(path.join(addons, PASTA_DESATIVADOS), cliente.interface),
  };
}

// ---------- Mover pastas (nunca apagar) ----------
export function carimbo(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

/** Move uma pasta para AddOns\_backup\<nome>_<data> e devolve o caminho do backup */
function guardarNoBackup(addons: string, origem: string, nome: string): string {
  const pastaBackup = path.join(addons, PASTA_BACKUP);
  fs.mkdirSync(pastaBackup, { recursive: true });
  let destino = path.join(pastaBackup, `${nome}_${carimbo()}`);
  for (let i = 2; fs.existsSync(destino); i++) destino = path.join(pastaBackup, `${nome}_${carimbo()}_${i}`);
  moverPasta(origem, destino);
  return destino;
}

/** rename; se for outro disco, copia e só então tira a original */
function moverPasta(de: string, para: string) {
  try {
    fs.renameSync(de, para);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EXDEV') throw e;
    fs.cpSync(de, para, { recursive: true, errorOnExist: true, force: false });
    fs.rmSync(de, { recursive: true, force: true });
  }
}

/** Nome de pasta de addon que pode ser usado com segurança */
export function nomeSeguro(nome: unknown): string {
  if (typeof nome !== 'string' || !nome.trim()) throw erro('Nome do addon vazio.');
  const n = nome.trim();
  if (n.length > 100 || n.startsWith('_') || n.startsWith('.') || /[\\/:*?"<>|]/.test(n) || n.includes('..'))
    throw erro(`Nome de pasta inválido: "${n}".`);
  return n;
}

export function acaoNoAddon(wow: string, nomeBruto: unknown, acao: AcaoAddon): string {
  const nome = nomeSeguro(nomeBruto);
  if (nome.toLowerCase() === ADDON_PROTEGIDO.toLowerCase())
    throw erro('O RafonCompanion é cuidado pela seção "Ligação com o jogo" em Config.');
  const addons = garantirAddOns(wow);
  const ativo = path.join(addons, nome);
  const desativado = path.join(addons, PASTA_DESATIVADOS, nome);
  try {
    if (acao === 'desativar') {
      if (!fs.existsSync(ativo)) throw erro(`Não achei "${nome}" entre os addons ativos.`, 404);
      fs.mkdirSync(path.join(addons, PASTA_DESATIVADOS), { recursive: true });
      // Já tinha uma cópia desativada com o mesmo nome? Ela vai para o backup antes.
      if (fs.existsSync(desativado)) guardarNoBackup(addons, desativado, nome);
      moverPasta(ativo, desativado);
      return `"${nome}" desativado. Fica guardado em AddOns\\${PASTA_DESATIVADOS}.`;
    }
    if (acao === 'reativar') {
      if (!fs.existsSync(desativado)) throw erro(`Não achei "${nome}" entre os desativados.`, 404);
      if (fs.existsSync(ativo)) throw erro(`Já existe um "${nome}" ativo. Remova ou desative o ativo antes.`);
      moverPasta(desativado, ativo);
      return `"${nome}" reativado.`;
    }
    if (acao === 'remover') {
      const origem = fs.existsSync(ativo) ? ativo : fs.existsSync(desativado) ? desativado : null;
      if (!origem) throw erro(`Não achei a pasta "${nome}".`, 404);
      const backup = guardarNoBackup(addons, origem, nome);
      return `"${nome}" removido. A pasta foi guardada em AddOns\\${PASTA_BACKUP}\\${path.basename(backup)} (dá para voltar se quiser).`;
    }
  } catch (e) {
    if ((e as { statusCode?: number }).statusCode) throw e;
    throw erro(mensagemDeErro(e));
  }
  throw erro('Ação desconhecida.');
}

/** Abre uma pasta de addon no Explorer (só pastas dentro de AddOns) */
export function abrirPasta(wow: string, nomeBruto: unknown, onde: unknown): string {
  const addons = garantirAddOns(wow);
  let alvo = addons;
  if (onde === 'backup') alvo = path.join(addons, PASTA_BACKUP);
  else if (onde === 'desativados') alvo = path.join(addons, PASTA_DESATIVADOS);
  if (nomeBruto) alvo = path.join(alvo, nomeSeguro(nomeBruto));
  if (!fs.existsSync(alvo)) throw erro('Essa pasta não existe (ainda).', 404);
  if (process.platform === 'win32') spawn('explorer.exe', [alvo], { detached: true, stdio: 'ignore', windowsHide: false }).unref();
  return alvo;
}

// ---------- Instalar por .zip ----------
/** Caminho dentro do zip que não pode escapar da pasta (zip slip) */
function caminhoSeguroDoZip(nome: string): string | null {
  const n = nome.replace(/\\/g, '/');
  if (n.endsWith('/')) return null; // pasta
  if (n.startsWith('/') || /^[a-zA-Z]:/.test(n) || n.split('/').some((p) => p === '..'))
    throw erro('Este zip tem um caminho perigoso (tenta sair da pasta). Não instalei nada.');
  if (n.startsWith('__MACOSX/') || n.split('/').some((p) => p === '.DS_Store')) return null;
  return n;
}

export interface AddonNoZip {
  /** Nome final da pasta (bate com o .toc) */
  nome: string;
  /** Pasta dentro do zip ('' = raiz) */
  origem: string;
}

/** Acha as pastas de addon dentro do zip: as que têm .toc (e não estão dentro de outra que já tem) */
export function acharAddonsNoZip(caminhos: string[]): AddonNoZip[] {
  const tocsPorPasta = new Map<string, string[]>();
  for (const c of caminhos) {
    if (!c.toLowerCase().endsWith('.toc')) continue;
    const dir = path.posix.dirname(c) === '.' ? '' : path.posix.dirname(c);
    tocsPorPasta.set(dir, [...(tocsPorPasta.get(dir) ?? []), path.posix.basename(c)]);
  }
  const pastas = [...tocsPorPasta.keys()].sort((a, b) => a.length - b.length);
  const escolhidas: string[] = [];
  for (const p of pastas) {
    if (escolhidas.some((e) => e === '' || p.startsWith(`${e}/`))) continue; // dentro de outro addon
    escolhidas.push(p);
  }
  return escolhidas.map((origem) => {
    const tocs = tocsPorPasta.get(origem)!;
    const bases = [...new Set(tocs.map(nomeBaseDoToc))];
    const pastaZip = origem ? path.posix.basename(origem) : '';
    // O nome da pasta tem que bater com o .toc (ex.: "Auctionator-main" vira "Auctionator").
    // Pasta que já serve (QuestieDB_Forever com QuestieDB_Forever.toc) fica com o nome que tem.
    if (pastaZip && tocs.some((t) => tocDaPasta(t, pastaZip))) return { nome: pastaZip, origem };
    // Um .toc só: a pasta leva o nome exato dele (outros addons podem depender desse nome)
    if (tocs.length === 1) return { nome: nomeDoToc(tocs[0]), origem };
    return { nome: bases.sort((a, b) => a.length - b.length)[0], origem };
  });
}

export function instalarZip(wow: string, zip: Buffer): ResultadoInstalacaoAddon[] {
  if (!zip?.length) throw erro('O arquivo veio vazio.');
  if (zip.length > LIMITE_ZIP) throw erro('O zip passa de 50 MB. Isso não parece um addon.');
  if (zip[0] !== 0x50 || zip[1] !== 0x4b) throw erro('Esse arquivo não é um .zip.');

  let arquivos: Record<string, Uint8Array>;
  let total = 0;
  try {
    arquivos = unzipSync(new Uint8Array(zip), {
      filter: (f) => {
        total += f.originalSize;
        if (total > LIMITE_EXTRAIDO) throw erro('O zip descompactado fica grande demais (mais de 300 MB).');
        return true;
      },
    });
  } catch (e) {
    if ((e as { statusCode?: number }).statusCode) throw e;
    throw erro('Não consegui abrir o zip. Ele pode estar corrompido: baixe de novo.');
  }

  const seguros = new Map<string, Uint8Array>();
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const c = caminhoSeguroDoZip(nome);
    if (c) seguros.set(c, conteudo);
  }
  const caminhos = [...seguros.keys()];
  const achados = acharAddonsNoZip(caminhos);
  if (!achados.length) throw erro('Não achei nenhum addon nesse zip (nenhum arquivo .toc).');

  // 1. Extrai tudo numa pasta temporária
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rafon-addon-'));
  try {
    for (const c of caminhos) {
      const destino = path.join(temp, ...c.split('/'));
      if (!destino.startsWith(temp + path.sep)) throw erro('Este zip tem um caminho perigoso. Não instalei nada.');
      fs.mkdirSync(path.dirname(destino), { recursive: true });
      fs.writeFileSync(destino, seguros.get(c)!);
    }

    // 2. Copia cada addon para AddOns (com backup se já existir)
    const addons = garantirAddOns(wow);
    const resultados: ResultadoInstalacaoAddon[] = [];
    for (const a of achados) {
      let nome: string;
      try {
        nome = nomeSeguro(a.nome);
      } catch (e) {
        resultados.push({ pasta: a.nome, acao: 'erro', mensagem: (e as Error).message });
        continue;
      }
      if (nome.toLowerCase() === ADDON_PROTEGIDO.toLowerCase()) {
        resultados.push({ pasta: nome, acao: 'erro', mensagem: 'O RafonCompanion se instala pela seção "Ligação com o jogo" em Config.' });
        continue;
      }
      const de = a.origem ? path.join(temp, ...a.origem.split('/')) : temp;
      const para = path.join(addons, nome);
      let backup: string | undefined;
      try {
        const existia = fs.existsSync(para);
        if (existia) backup = guardarNoBackup(addons, para, nome);
        try {
          fs.cpSync(de, para, { recursive: true });
        } catch (e) {
          // Deu errado no meio: tira a cópia pela metade e devolve a antiga
          if (backup) {
            if (fs.existsSync(para)) fs.renameSync(para, `${backup}_falhou`);
            moverPasta(backup, para);
            backup = undefined;
          }
          throw e;
        }
        resultados.push({
          pasta: nome,
          acao: existia ? 'atualizado' : 'instalado',
          mensagem: existia ? `Atualizado. A versão antiga ficou em AddOns\\${PASTA_BACKUP}\\${path.basename(backup!)}.` : 'Instalado.',
          backup,
        });
      } catch (e) {
        resultados.push({ pasta: nome, acao: 'erro', mensagem: mensagemDeErro(e) });
      }
    }
    return resultados;
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
