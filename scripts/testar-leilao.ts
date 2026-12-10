// Testes dos preços do leilão (Fase 2 da aba Addons), sem jogo:
// leitor de CBOR, arquivo Auctionator.lua de mentira (compactado e aberto), regra "Vale leiloar?".
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ItemMochila } from '../shared/types';
import { analisarItem, depositoEstimado, varreduraVelha } from '../shared/leilao';
import { diaParaIso, lerConteudoAuctionator, lerCbor, precosDeCompras, statusLeilao } from '../server/auctionator';

const falhas: string[] = [];
const ok = (cond: unknown, msg: string) => {
  console.log(`  ${cond ? '✅' : '❌'} ${msg}`);
  if (!cond) falhas.push(msg);
};

// ---------- CBOR de mentira (o jogo usa C_EncodingUtil.SerializeCBOR) ----------
function cabeca(tipo: number, n: number): number[] {
  if (n < 24) return [(tipo << 5) | n];
  if (n < 256) return [(tipo << 5) | 24, n];
  if (n < 65536) return [(tipo << 5) | 25, n >> 8, n & 255];
  return [(tipo << 5) | 26, (n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
}
function cbor(v: unknown): number[] {
  if (typeof v === 'number' && Number.isInteger(v)) return v >= 0 ? cabeca(0, v) : cabeca(1, -1 - v);
  if (typeof v === 'number') {
    const b = Buffer.alloc(8);
    b.writeDoubleBE(v);
    return [0xfb, ...b];
  }
  if (typeof v === 'string') {
    const b = Buffer.from(v, 'utf8');
    return [...cabeca(3, b.length), ...b];
  }
  if (Array.isArray(v)) return [...cabeca(4, v.length), ...v.flatMap(cbor)];
  const e = Object.entries(v as Record<string, unknown>);
  return [...cabeca(5, e.length), ...e.flatMap(([k, x]) => [...cbor(k), ...cbor(x)])];
}
/** Texto Lua como o WoW grava: aspas e barra escapadas, controles como \ddd, bytes altos crus */
function textoLua(bytes: number[]): string {
  let s = '"';
  for (const b of bytes) {
    if (b === 0x22) s += '\\"';
    else if (b === 0x5c) s += '\\\\';
    else if (b === 10) s += '\\n';
    else if (b < 32 || b === 127) s += `\\${String(b).padStart(3, '0')}`;
    else s += String.fromCharCode(b);
  }
  return s + '"';
}

console.log('\nLeitor de CBOR:');
ok(JSON.stringify(lerCbor(new Uint8Array([0x83, 1, 2, 3]))) === '[1,2,3]', 'lista [1,2,3]');
ok(lerCbor(new Uint8Array([0x39, 0x01, 0x00])) === -257, 'número negativo');
ok(lerCbor(new Uint8Array([0xf9, 0x3c, 0x00])) === 1, 'número "meia precisão"');
ok(lerCbor(new Uint8Array(cbor(1.5))) === 1.5, 'número com vírgula');
ok((lerCbor(new Uint8Array(cbor({ ação: 'Linho' }))) as Record<string, string>).ação === 'Linho', 'mapa com texto acentuado');
ok(lerCbor(new Uint8Array([0x9f, 1, 2, 0xff])) instanceof Array, 'lista de tamanho indefinido');

// ---------- Auctionator.lua de mentira ----------
const hoje = Math.floor((Date.now() - new Date(2020, 0, 1).getTime()) / 86400000);
const itensDb = {
  '2589': { m: 120, h: { [String(hoje - 1)]: 130, [String(hoje)]: 120 }, l: {}, a: { [String(hoje)]: 40 } }, // Linho
  '2592': { m: 2500, h: { [String(hoje)]: 2500 }, l: {}, a: {} }, // Lã
  '111': { m: 10, h: { [String(hoje)]: 10 }, l: {}, a: {} }, // Osso velho (barato)
  'gr:5000:3': { m: 99999, h: { [String(hoje)]: 99999 }, l: {}, a: {} }, // equipamento com sufixo: ignora
  '9999': { m: 777, h: { [String(hoje)]: 777 }, l: {}, a: {} }, // item de missão (preso)
};
const [p1, p2] = [Object.fromEntries(Object.entries(itensDb).slice(0, 2)), Object.fromEntries(Object.entries(itensDb).slice(2))];
// Bytes de controle e aspas no meio do CBOR: preço 34 (0x22 = aspas) e 92 (0x5c = barra)
const partes = [textoLua(cbor({ ...p1, '6000': { m: 34, h: { [String(hoje)]: 92 } } })), textoLua(cbor(p2))];
const scan = Math.floor(Date.now() / 1000) - 3600;
const arquivoLua = `
AUCTIONATOR_CONFIG = {
["selling_auction_duration"] = 12,
}
AUCTIONATOR_SAVEDVARS = {
["TimeOfLastReplicateScan"] = ${scan},
}
AUCTIONATOR_PRICE_DATABASE = {
["__dbversion"] = 8,
["Forever Alliance"] = {
${partes[0]}, -- [1]
${partes[1]}, -- [2]
["serialized"] = true,
},
["Forever Horde"] = {
["2589"] = { ["m"] = 1, ["h"] = { ["${hoje + 5}"] = 1 } },
},
}
`;

console.log('\nArquivo do Auctionator:');
const r = lerConteudoAuctionator(arquivoLua);
ok(r?.reino === 'Forever', `escolhe o leilão da Aliança (achou "${r?.reino}")`);
ok(r?.precos.get(2589)?.m === 120 && r?.precos.get(2592)?.m === 2500, 'abre as 2 partes compactadas (Linho 120c, Lã 2500c)');
ok(r?.precos.get(6000)?.m === 34, 'aguenta aspas e barra dentro do texto compactado');
ok(r?.precos.get(2589)?.vistoEm === diaParaIso(hoje), 'dia do último preço visto');
ok(![...(r?.precos.keys() ?? [])].includes(5000), 'chave de equipamento com sufixo (gr:) não confunde');
ok(r?.varreduraEm === new Date(scan * 1000).toISOString(), 'hora da varredura vem do TimeOfLastReplicateScan');

const aberto = lerConteudoAuctionator(`AUCTIONATOR_PRICE_DATABASE = { ["__dbversion"] = 8, ["Forever Alliance"] = { ["2589"] = { ["m"] = 150, ["h"] = { ["${hoje}"] = 150 } } } }`);
ok(aberto?.precos.get(2589)?.m === 150 && aberto.varreduraEm === diaParaIso(hoje), 'lê também o formato aberto (sem compactar) e usa o último dia como varredura');
ok(lerConteudoAuctionator('AUCTIONATOR_CONFIG = {}') === null, 'arquivo sem preços = nada');

console.log('\nRegra "Vale leiloar?":');
const item = (id: number, nome: string, qtd: number, venda: number, preso?: boolean): ItemMochila => ({ id, nome, qtd, venda, qualidade: 1, ...(preso ? { preso } : {}) });
const linho = analisarItem(item(2589, 'Tecido de Linho', 20, 13), 120, null);
ok(linho.totalLeilao === 2400 && linho.taxa === 120 && linho.deposito === 100 && linho.liquido === 2180 && linho.dica === 'leiloar', 'Linho x20: leilão 24p - 5% - depósito > 2p60c no vendedor = Vale leiloar');
const osso = analisarItem(item(111, 'Osso velho', 1, 25), 10, null);
ok(osso.dica === 'vendedor' && osso.diferenca === 25 - osso.liquido, 'Osso: leilão 10c não paga o depósito = Vende no vendedor');
ok(depositoEstimado({ venda: 10000, qtd: 2 }) === 3000 && depositoEstimado({ venda: 1, qtd: 1 }) === 100, 'depósito estimado: 15% do vendedor, mínimo 1 prata');
const empate = analisarItem(item(1, 'X', 1, 0), 105, null);
ok(empate.liquido === 0 && empate.dica === 'vendedor', 'empate (líquido = vendedor) não manda leiloar');
ok(varreduraVelha(new Date(Date.now() - 4 * 86400000).toISOString()) && !varreduraVelha(new Date(Date.now() - 86400000).toISOString()), 'varredura de mais de 3 dias fica velha');

console.log('\nMochila x leilão (pasta de mentira):');
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'rafon-teste-leilao-'));
try {
  const wow = path.join(raiz, '_forever_');
  const sv = path.join(wow, 'WTF', 'Account', '123#1', 'SavedVariables');
  fs.mkdirSync(sv, { recursive: true });
  const mochila = [item(2589, 'Tecido de Linho', 20, 13), item(111, 'Osso velho', 1, 25), item(9999, 'Orelha', 7, 0, true), item(4242, 'Sem preço', 3, 5)];
  ok(statusLeilao(wow, mochila).situacao === 'sem-arquivo', 'sem o arquivo: pede varredura e /reload');
  fs.writeFileSync(path.join(sv, 'Auctionator.lua'), Buffer.from(arquivoLua, 'latin1'));
  const st = statusLeilao(wow, mochila);
  ok(st.situacao === 'ok' && st.analises.length === 2, `analisa os itens com preço (${st.analises.length})`);
  ok(st.analises[0].item.id === 2589 && st.analises[0].dica === 'leiloar', 'o que vale leiloar vem primeiro');
  ok(!st.analises.some((a) => a.item.id === 9999), 'item preso/de missão fica de fora');
  ok(st.semPreco === 1 && !st.velha && st.depositoEstimado, 'conta os itens sem preço; varredura recente; depósito marcado como estimado');
  fs.writeFileSync(path.join(sv, 'Auctionator.lua'), Buffer.from('AUCTIONATOR_PRICE_DATABASE = { ["__dbversion"] = 8, ["PvP Alliance"] = { "¢HsuffixesõGversion", ["serialized"] = true } }', 'latin1'));
  const vazioReal = statusLeilao(wow, mochila);
  ok(vazioReal.situacao === 'sem-arquivo' && vazioReal.reino === 'PvP' && vazioReal.mensagem?.includes('Full Scan'), 'arquivo real sem preços (só "suffixes/version"): pede a varredura completa');
  fs.writeFileSync(path.join(sv, 'Auctionator.lua'), Buffer.from(arquivoLua, 'latin1'));
  ok(statusLeilao(wow, undefined).situacao === 'sem-mochila', 'addon antigo (sem a mochila inteira): pede para atualizar');
  ok(statusLeilao(null, mochila).situacao === 'sem-wow', 'sem pasta do WoW: mensagem clara');
  const compras = precosDeCompras(wow, [2589, 4242]);
  ok(compras.situacao === 'ok' && compras.precos[2589] > 0 && compras.precos[4242] === undefined, 'aba Compras: preço só dos itens que o Auctionator viu');
  ok(precosDeCompras(null, [2589]).situacao === 'sem-wow', 'aba Compras sem pasta do WoW: mensagem clara');
} finally {
  fs.rmSync(raiz, { recursive: true, force: true });
}

console.log(falhas.length ? `\n❌ ${falhas.length} falha(s)` : '\n✅ Preços do leilão: tudo certo');
process.exit(falhas.length ? 1 : 0);
