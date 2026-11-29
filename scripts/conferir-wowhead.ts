// Confere cada quest no Wowhead Classic em português (API pública de tooltip)
// e corrige o nome PT-BR oficial. Uso: npm run conferir:wowhead
// - Confirma que a quest existe no Classic e pega o nome oficial em PT-BR.
// - Guarda o objetivo oficial em "objetivoOficial" para conferência.
// - Remove "nomePt" de naoVerificado quando confirmado; se não sobrar nada
//   pendente, marca verificado: true.
import fs from 'node:fs';
import path from 'node:path';
import type { Quest } from '../shared/types';

const PASTA = path.join(process.cwd(), 'data', 'quests');
const API = (id: number) => `https://nether.wowhead.com/classic/pt/tooltip/quest/${id}`;
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

function textoDoTooltip(html: string): string {
  return html
    .replace(/<br\s*\/?>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

async function buscar(id: number): Promise<{ name: string; tooltip: string } | null> {
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try {
      const r = await fetch(API(id));
      if (r.status === 404) return null;
      if (r.ok) return (await r.json()) as { name: string; tooltip: string };
    } catch {
      // tenta de novo
    }
    await espera(800);
  }
  throw new Error(`Falha ao consultar quest ${id}`);
}

/**
 * "verificado" = o núcleo foi confirmado: a quest existe no Classic, o nome PT-BR é oficial
 * e os NPCs (quem dá / quem recebe) estão certos. Detalhes pendentes (coordenadas, XP,
 * itens) continuam listados em naoVerificado e aparecem com ⚠️ dentro do cartão.
 */
const PENDENCIA_NUCLEO = /npc|nomept|existe no classic|^id\b|^id\/|quem d[aá]/i;
const ehNucleo = (c: string) => PENDENCIA_NUCLEO.test(c) && !/^coord/i.test(c);
function nucleoConfirmado(q: Quest): boolean {
  return !(q.naoVerificado ?? []).some(ehNucleo);
}

// ---------- NPCs: nome EN → id do Wowhead → nome PT-BR oficial ----------
// Cache em data/meta/npcs-pt.json (serve também de registro da fonte).
interface NpcPt {
  id: number;
  tipo: 'npc' | 'object';
  nomePt: string;
}
const CACHE_NPCS = path.join(process.cwd(), 'data', 'meta', 'npcs-pt.json');
const npcs: Record<string, NpcPt | null> = fs.existsSync(CACHE_NPCS) ? JSON.parse(fs.readFileSync(CACHE_NPCS, 'utf8')) : {};

async function nomePtDoNpc(nomeEn: string): Promise<NpcPt | null> {
  if (nomeEn in npcs) return npcs[nomeEn];
  let achado: NpcPt | null = null;
  try {
    const busca = await fetch(`https://www.wowhead.com/classic/search/suggestions-template?q=${encodeURIComponent(nomeEn)}`);
    const json = (await busca.json()) as { results?: { type: number; id: number; name: string }[] };
    const r = json.results?.find((x) => (x.type === 1 || x.type === 2) && x.name.toLowerCase() === nomeEn.toLowerCase());
    if (r) {
      const tipo = r.type === 1 ? 'npc' : 'object';
      const tt = await fetch(`https://nether.wowhead.com/classic/pt/tooltip/${tipo}/${r.id}`);
      const dados = (await tt.json()) as { name?: string };
      if (dados.name) achado = { id: r.id, tipo, nomePt: dados.name };
    }
  } catch {
    return null; // falha de rede: não grava no cache, tenta na próxima
  }
  npcs[nomeEn] = achado;
  await espera(200);
  return achado;
}

const relatorio: string[] = [];

// Opcional: conferir só algumas zonas. Ex.: npm run conferir:wowhead -- dun-morogh altaforja
const soZonas = process.argv.slice(2);
const arquivos = fs
  .readdirSync(PASTA)
  .filter((n) => n.endsWith('.json'))
  .filter((n) => soZonas.length === 0 || soZonas.includes(n.replace(/\.json$/, '')));

for (const arquivo of arquivos) {
  const caminho = path.join(PASTA, arquivo);
  const quests = JSON.parse(fs.readFileSync(caminho, 'utf8')) as (Quest & { objetivoOficial?: string })[];
  let mudou = false;

  for (const q of quests) {
    const id = q.wowheadId ?? Number(q.id.slice(1));
    const r = await buscar(id);
    await espera(150);
    if (!r || !r.name) {
      relatorio.push(`❌ ${q.id} ${q.nomePt}: não existe no Wowhead Classic`);
      q.verificado = false;
      q.naoVerificado = [...new Set([...(q.naoVerificado ?? []), 'existe no Classic?'])];
      mudou = true;
      continue;
    }
    const url = API(id);
    if (!q.fonte.includes(url)) q.fonte = [...q.fonte, url];
    if (q.nomePt !== r.name) {
      relatorio.push(`✏️  ${q.id}: "${q.nomePt}" → "${r.name}"`);
      q.nomePt = r.name;
    }
    const texto = textoDoTooltip(r.tooltip);
    const objetivoOficial = texto.startsWith(r.name) ? texto.slice(r.name.length).trim() : texto;
    q.objetivoOficial = objetivoOficial;
    q.naoVerificado = (q.naoVerificado ?? []).filter(
      (c) => c !== 'nomePt' && c !== 'existe no Classic?' && !/^nome PT( da quest)?$/i.test(c) && !/^id\b|^id\//i.test(c),
    );

    // Confirma os NPCs (quem dá / quem recebe) pelo nome em inglês
    let npcsOk = true;
    for (const local of [q.quemDa, q.quemRecebe]) {
      const achado = local.nomeEn ? await nomePtDoNpc(local.nomeEn) : null;
      if (!achado) {
        npcsOk = false;
        continue;
      }
      if (local.nome !== achado.nomePt) {
        relatorio.push(`👤 ${q.id}: "${local.nome}" → "${achado.nomePt}"`);
        local.nome = achado.nomePt;
      }
      const urlNpc = `https://www.wowhead.com/classic/pt/${achado.tipo}=${achado.id}`;
      if (!q.fonte.includes(urlNpc)) q.fonte.push(urlNpc);
    }
    if (npcsOk) {
      q.naoVerificado = q.naoVerificado.filter((c) => !(/npc|quem d[aá]/i.test(c) && !/^coord/i.test(c)));
    }
    if (q.naoVerificado.length === 0) delete q.naoVerificado;
    q.verificado = nucleoConfirmado(q);
    mudou = true;
  }

  if (mudou) fs.writeFileSync(caminho, JSON.stringify(quests, null, 2) + '\n', 'utf8');
  console.log(`${arquivo}: ${quests.length} quests conferidas`);
}

fs.writeFileSync(CACHE_NPCS, JSON.stringify(npcs, null, 2) + '\n', 'utf8');
const semNpc = Object.entries(npcs).filter(([, v]) => !v).map(([k]) => k);
if (semNpc.length) relatorio.push(`\n⚠️ NPCs não encontrados no Wowhead Classic: ${semNpc.join(', ')}`);
console.log('\n' + (relatorio.length ? relatorio.join('\n') : 'Nenhuma correção necessária.'));
