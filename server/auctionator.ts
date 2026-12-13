// Preços do leilão: lê o arquivo que o addon Auctionator grava em WTF\Account\<conta>\SavedVariables\Auctionator.lua.
// SÓ LEITURA. Não mexe no arquivo nem no jogo.
//
// Formato (conferido no código do Auctionator 358, Source/Variables/Main.lua e Source/Database/Mixin.lua):
//   AUCTIONATOR_PRICE_DATABASE = { __dbversion = 8, ["<Reino> Alliance"] = <dados> }
//   <dados> = { [chave] = { m = menor preço visto, h = { [dia] = preço }, l = {...}, a = {...} } }
//     ou, depois do /reload, compactado: { "<CBOR>", "<CBOR>", serialized = true } (cada parte é um mapa CBOR)
//   chave = id do item ("2589"); equipamento com sufixo pode ter também "gr:<id>:<n>"
//   dia = dias desde 01/01/2020 (hora local)
//   AUCTIONATOR_SAVEDVARS.TimeOfLastReplicateScan / TimeOfLastGetAllScan / TimeOfLastBrowseScan = hora (segundos)
import fs from 'node:fs';
import path from 'node:path';
import type { AnaliseLeilao, ItemMochila, PrecosCompras, StatusLeilao } from '../shared/types';
import { analisarItem, varreduraVelha } from '../shared/leilao';
import { lerSavedVariables } from './luaSavedVariables';

export interface PrecoLeilao {
  /** Menor preço visto (1 unidade, cobre) */
  m: number;
  /** Último dia com preço (ISO) */
  vistoEm: string | null;
}

export interface PrecosAuctionator {
  arquivo: string;
  reino: string;
  varreduraEm: string | null;
  precos: Map<number, PrecoLeilao>;
}

// ---------- CBOR (RFC 8949), só o que é preciso para ler ----------
export function lerCbor(dados: Uint8Array): unknown {
  let i = 0;
  const dv = new DataView(dados.buffer, dados.byteOffset, dados.byteLength);
  const utf8 = new TextDecoder('utf-8');

  const tamanho = (info: number): number => {
    if (info < 24) return info;
    if (info === 24) return dados[i++];
    if (info === 25) return (i += 2), dv.getUint16(i - 2);
    if (info === 26) return (i += 4), dv.getUint32(i - 4);
    if (info === 27) return (i += 8), Number(dv.getBigUint64(i - 8));
    if (info === 31) return -1; // tamanho indefinido
    throw new Error('CBOR inválido');
  };
  const fim = () => {
    if (dados[i] === 0xff) {
      i++;
      return true;
    }
    return false;
  };
  const bytes = (info: number): Uint8Array => {
    const n = tamanho(info);
    if (n >= 0) {
      if (i + n > dados.length) throw new Error('CBOR cortado');
      return dados.subarray(i, (i += n));
    }
    const pedacos: Uint8Array[] = [];
    while (!fim()) {
      i++;
      pedacos.push(bytes(dados[i - 1] & 31));
    }
    return Buffer.concat(pedacos);
  };

  const item = (): unknown => {
    if (i >= dados.length) throw new Error('CBOR cortado');
    const b = dados[i++];
    const tipo = b >> 5;
    const info = b & 31;
    switch (tipo) {
      case 0:
        return tamanho(info);
      case 1:
        return -1 - tamanho(info);
      case 2:
      case 3:
        return utf8.decode(bytes(info));
      case 4: {
        const n = tamanho(info);
        const lista: unknown[] = [];
        if (n < 0) while (!fim()) lista.push(item());
        else for (let k = 0; k < n; k++) lista.push(item());
        return lista;
      }
      case 5: {
        const n = tamanho(info);
        const obj: Record<string, unknown> = {};
        const par = () => {
          const chave = item();
          obj[String(chave)] = item();
        };
        if (n < 0) while (!fim()) par();
        else for (let k = 0; k < n; k++) par();
        return obj;
      }
      case 6:
        tamanho(info); // etiqueta: ignora e lê o valor
        return item();
      default: {
        if (info === 20) return false;
        if (info === 21) return true;
        if (info === 22 || info === 23) return null;
        if (info === 25) {
          const h = dv.getUint16(i);
          i += 2;
          const exp = (h >> 10) & 0x1f;
          const frac = h & 0x3ff;
          const v = exp === 0 ? frac * 2 ** -24 : exp === 31 ? (frac ? NaN : Infinity) : (1 + frac / 1024) * 2 ** (exp - 15);
          return h & 0x8000 ? -v : v;
        }
        if (info === 26) return (i += 4), dv.getFloat32(i - 4);
        if (info === 27) return (i += 8), dv.getFloat64(i - 8);
        if (info < 24) return null;
        throw new Error('CBOR inválido');
      }
    }
  };
  return item();
}

// ---------- Dias do Auctionator ----------
/** time({year=2020, month=1, day=1, hour=0}) no fuso do PC */
const DIA_ZERO = () => new Date(2020, 0, 1, 0, 0, 0).getTime();
export const diaParaIso = (dia: number) => new Date(DIA_ZERO() + dia * 86400000).toISOString();

type Tabela = Record<string, unknown>;
const ehTabela = (v: unknown): v is Tabela => !!v && typeof v === 'object' && !Array.isArray(v);

/** Texto lido como latin1 (1 letra = 1 byte) de volta para bytes */
const comoBytes = (s: string) => Buffer.from(s, 'latin1');
const comoTexto = (s: string) => comoBytes(s).toString('utf8');

/** Junta as partes compactadas (ou não) de um reino num mapa chave → dados do item */
export function abrirReino(bruto: unknown): Tabela {
  if (typeof bruto === 'string') {
    const v = lerCbor(comoBytes(bruto));
    return ehTabela(v) && (v.serialized || typeof v['1'] === 'string') ? abrirReino(v) : ehTabela(v) ? v : {};
  }
  const lista = Array.isArray(bruto) ? bruto : null;
  if (!lista && !ehTabela(bruto)) return {};
  const t = (lista ? Object.fromEntries(lista.map((v, k) => [String(k + 1), v])) : bruto) as Tabela;
  if (!(t.serialized || typeof t['1'] === 'string')) return t; // já está aberto
  const r: Tabela = {};
  for (let k = 1; t[String(k)] !== undefined; k++) {
    const parte = t[String(k)];
    const aberta = typeof parte === 'string' ? lerCbor(comoBytes(parte)) : parte;
    const dados = ehTabela(aberta) && (aberta.serialized || typeof aberta['1'] === 'string') ? abrirReino(aberta) : aberta;
    if (ehTabela(dados)) Object.assign(r, dados);
    else if (Array.isArray(dados)) Object.assign(r, abrirReino(dados));
  }
  return r;
}

function ultimoDia(h: unknown): number | null {
  if (!ehTabela(h) && !Array.isArray(h)) return null;
  const dias = Object.keys(h)
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 1000);
  return dias.length ? Math.max(...dias) : null;
}

const normalizar = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');

/** Lê o conteúdo do Auctionator.lua (texto lido como latin1) */
export function lerConteudoAuctionator(texto: string, reinoDoPersonagem?: string | null): Omit<PrecosAuctionator, 'arquivo'> | null {
  const sv = lerSavedVariables(texto);
  const db = sv.AUCTIONATOR_PRICE_DATABASE;
  if (!ehTabela(db)) return null;

  // Reinos: "<Reino> Alliance" / "<Reino> Horde". Prefere Aliança e o reino do personagem.
  const reinos = Object.keys(db).filter((k) => k !== '__dbversion' && db[k] && typeof db[k] === 'object');
  if (!reinos.length) return null;
  const alvo = reinoDoPersonagem ? normalizar(reinoDoPersonagem) : '';
  const pontos = (k: string) => {
    const nome = normalizar(comoTexto(k));
    return (/alliance$/.test(nome) ? 2 : 0) + (alvo && nome.startsWith(alvo) ? 4 : 0);
  };
  let melhor: { reino: string; dados: Tabela; dia: number } | null = null;
  for (const k of reinos) {
    const dados = abrirReino(db[k]);
    let dia = 0;
    for (const v of Object.values(dados)) if (ehTabela(v)) dia = Math.max(dia, ultimoDia(v.h) ?? 0);
    const candidato = { reino: k, dados, dia };
    if (!melhor || pontos(k) > pontos(melhor.reino) || (pontos(k) === pontos(melhor.reino) && dia > melhor.dia)) melhor = candidato;
  }
  if (!melhor) return null;

  const precos = new Map<number, PrecoLeilao>();
  for (const [chave, bruto] of Object.entries(melhor.dados)) {
    if (!/^\d+$/.test(chave)) continue; // só a chave simples (id do item)
    const v = typeof bruto === 'string' ? lerCbor(comoBytes(bruto)) : bruto; // formato antigo: item compactado
    if (!ehTabela(v)) continue;
    const m = Number(v.m);
    if (!Number.isFinite(m) || m <= 0) continue;
    const dia = ultimoDia(v.h);
    precos.set(Number(chave), { m, vistoEm: dia !== null ? diaParaIso(dia) : null });
  }

  // Hora da última varredura: o que o Auctionator anotou; senão, o último dia com preço
  const sv2 = ehTabela(sv.AUCTIONATOR_SAVEDVARS) ? sv.AUCTIONATOR_SAVEDVARS : {};
  const horas = ['TimeOfLastReplicateScan', 'TimeOfLastGetAllScan', 'TimeOfLastBrowseScan']
    .map((k) => Number(sv2[k]))
    .filter((n) => Number.isFinite(n) && n > 1_500_000_000);
  const varreduraEm = horas.length ? new Date(Math.max(...horas) * 1000).toISOString() : melhor.dia ? diaParaIso(melhor.dia) : null;

  return { reino: comoTexto(melhor.reino).replace(/ (Alliance|Horde)$/, ''), varreduraEm, precos };
}

/** Arquivo Auctionator.lua mais recente entre as contas */
export function arquivoAuctionator(wow: string): string | null {
  const contas = path.join(wow, 'WTF', 'Account');
  if (!fs.existsSync(contas)) return null;
  let melhor: { caminho: string; em: number } | null = null;
  for (const conta of fs.readdirSync(contas)) {
    const caminho = path.join(contas, conta, 'SavedVariables', 'Auctionator.lua');
    if (!fs.existsSync(caminho)) continue;
    const em = fs.statSync(caminho).mtimeMs;
    if (!melhor || em > melhor.em) melhor = { caminho, em };
  }
  return melhor?.caminho ?? null;
}

// O arquivo pode ser grande: só lê de novo quando o jogo grava
let cache: { caminho: string; em: number; reino: string; resultado: PrecosAuctionator | null } | null = null;

export function lerPrecosAuctionator(wow: string, reinoDoPersonagem?: string | null): PrecosAuctionator | null {
  const caminho = arquivoAuctionator(wow);
  if (!caminho) return null;
  const em = fs.statSync(caminho).mtimeMs;
  const reino = reinoDoPersonagem ?? '';
  if (cache && cache.caminho === caminho && cache.em === em && cache.reino === reino) return cache.resultado;
  const conteudo = lerConteudoAuctionator(fs.readFileSync(caminho, 'latin1'), reinoDoPersonagem);
  const resultado = conteudo ? { arquivo: caminho, ...conteudo } : null;
  cache = { caminho, em, reino, resultado };
  return resultado;
}

// ---------- Mochila x leilão ----------
const vazio = (situacao: StatusLeilao['situacao'], mensagem: string | null, extra: Partial<StatusLeilao> = {}): StatusLeilao => ({
  situacao,
  mensagem,
  arquivo: null,
  reino: null,
  varreduraEm: null,
  velha: false,
  itensConhecidos: 0,
  depositoEstimado: true,
  analises: [],
  semPreco: 0,
  ...extra,
});

export function statusLeilao(wow: string | null, itens: ItemMochila[] | undefined, agora = Date.now()): StatusLeilao {
  if (!wow) return vazio('sem-wow', 'Não achei a pasta do WoW. Escolha a pasta em Config.');
  let precos: PrecosAuctionator | null;
  try {
    precos = lerPrecosAuctionator(wow);
  } catch (e) {
    return vazio('erro', `Não consegui ler o arquivo do Auctionator: ${(e as Error).message}`);
  }
  if (!precos)
    return vazio('sem-arquivo', 'Ainda não tem preços do Auctionator. Abra o leilão no jogo, faça uma varredura e digite /reload (o jogo só grava o arquivo no /reload ou ao sair).');
  const base = {
    arquivo: precos.arquivo,
    reino: precos.reino,
    varreduraEm: precos.varreduraEm,
    velha: varreduraVelha(precos.varreduraEm, agora),
    itensConhecidos: precos.precos.size,
  };
  if (precos.precos.size === 0)
    return vazio(
      'sem-arquivo',
      'O Auctionator ainda não guardou nenhum preço. No leilão, abra a aba do Auctionator e faça a varredura completa (Full Scan). Espere terminar e digite /reload.',
      base,
    );
  if (!itens)
    return vazio('sem-mochila', 'O addon Bússola de Azeroth ainda não anotou a mochila inteira. Atualize o addon (Config) e digite /reload no jogo.', base);
  const analises: AnaliseLeilao[] = [];
  let semPreco = 0;
  for (const item of itens) {
    if (item.preso) continue; // preso ao personagem ou de missão: não vai para o leilão
    const p = precos.precos.get(item.id);
    if (!p) {
      semPreco++;
      continue;
    }
    analises.push(analisarItem(item, p.m, p.vistoEm));
  }
  analises.sort((a, b) => (a.dica === b.dica ? b.diferenca - a.diferenca : a.dica === 'leiloar' ? -1 : 1));
  return { ...vazio('ok', null, base), analises, semPreco };
}

// ---------- Lista de compras (aba Compras) ----------
/** Menor preço visto no leilão de cada item da lista de compras */
export function precosDeCompras(wow: string | null, ids: number[], agora = Date.now()): PrecosCompras {
  const vazio = (situacao: PrecosCompras['situacao'], mensagem: string): PrecosCompras => ({ situacao, mensagem, varreduraEm: null, velha: false, precos: {} });
  if (!wow) return vazio('sem-wow', 'Não achei a pasta do WoW. Escolha a pasta em Config.');
  let lidos: PrecosAuctionator | null;
  try {
    lidos = lerPrecosAuctionator(wow);
  } catch (e) {
    return vazio('erro', `Não consegui ler o arquivo do Auctionator: ${(e as Error).message}`);
  }
  if (!lidos || lidos.precos.size === 0)
    return vazio('sem-arquivo', 'Sem preços do Auctionator ainda. No leilão, faça a varredura do Auctionator e digite /reload.');
  const precos: Record<number, number> = {};
  for (const id of ids) {
    const p = lidos.precos.get(id);
    if (p && p.m > 0) precos[id] = p.m;
  }
  return { situacao: 'ok', mensagem: null, varreduraEm: lidos.varreduraEm, velha: varreduraVelha(lidos.varreduraEm, agora), precos };
}
