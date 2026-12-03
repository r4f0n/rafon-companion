// Busca no Wowhead Classic (Ventobravo: seção WoW Forever) os NPCs de serviço das cidades (leilão, banco, correio, treinadores...)
// e grava data/meta/servicos-cidades.json com nome PT-BR, função e coordenadas de cada um.
// Uso: npm run servicos:buscar
// Nada é inventado: a função vem da "etiqueta" do NPC no Wowhead, as coordenadas vêm do mapa
// da página do NPC e o "Pode consertar" vem dos dados rápidos da página.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { CategoriaServico, GrupoServico, ServicoCidade, ServicosCidades } from '../shared/types';

const SAIDA = path.join(process.cwd(), 'data', 'meta', 'servicos-cidades.json');

/**
 * Seção do Wowhead de onde vêm as coordenadas. Quase tudo usa a Classic. Ventobravo usa a do
 * WoW Forever: o servidor tem um mapa de Ventobravo de outro tamanho, então as coordenadas do
 * Classic ficam deslocadas no mapa do jogo (banco 57,72 no Classic = 64,80 no Forever).
 * As outras zonas foram conferidas e são iguais nas duas seções.
 */
type Secao = 'classic' | 'forever';

/** Zonas (id de zona do Wowhead Classic). As vilas entram pela zona onde ficam. */
const ZONAS: { id: string; nome: string; zona: number; onde: string; secao?: Secao }[] = [
  { id: 'altaforja', nome: 'Altaforja', zona: 1537, onde: 'cidade' },
  { id: 'ventobravo', nome: 'Ventobravo', zona: 1519, onde: 'cidade', secao: 'forever' },
  { id: 'darnassus', nome: 'Darnassus', zona: 1657, onde: 'cidade' },
  { id: 'dun-morogh', nome: 'Dun Morogh', zona: 1, onde: 'Kharanos e vilas' },
  { id: 'loch-modan', nome: 'Loch Modan', zona: 38, onde: 'Thelsamar e vilas' },
  { id: 'pantanal', nome: 'Pantanal', zona: 11, onde: 'Porto de Menethil' },
  { id: 'floresta-de-elwynn', nome: 'Floresta de Elwynn', zona: 12, onde: 'Vila de Goldshire e vilas' },
  { id: 'teldrassil', nome: 'Teldrassil', zona: 141, onde: "Dolanaar e Rut'theran" },
];

const CAIXA_DE_CORREIO = 32349; // objeto "Caixa de Correio" do Wowhead Classic
const JUNTAR = 3; // % do mapa: NPCs do mesmo serviço a essa distância viram um pino só

const GRUPO: Record<CategoriaServico, GrupoServico> = {
  leilao: 'comercio', banco: 'comercio', correio: 'comercio', conserto: 'comercio', reagentes: 'comercio',
  varinhas: 'comercio', tecido: 'comercio', comida: 'comercio', vendedor: 'comercio', transmog: 'comercio',
  classe: 'treino', profissao: 'treino', armas: 'treino', montaria: 'treino',
  voo: 'viagem', estalagem: 'viagem', estabulo: 'outros', guilda: 'outros', batalha: 'outros',
};

const CLASSES: Record<string, string> = {
  Bruxos: 'Bruxo', Caçadores: 'Caçador', Druidas: 'Druida', Guerreiros: 'Guerreiro',
  Ladinos: 'Ladino', Magos: 'Mago', Paladinos: 'Paladino', Sacerdotes: 'Sacerdote',
};
const PROF_TREINO = ['Culinária', 'Esfolamento', 'Herborismo', 'Mineração', 'Pesca', 'Primeiros Socorros'];
const PROF_ARTESAO: [RegExp, string][] = [
  [/^Alquimista /, 'Alquimia'], [/^Alfaiate /, 'Alfaiataria'], [/^Coureir[oa] /, 'Couraria'],
  [/^Encantador(a)? /, 'Encantamento'], [/^Engenheir[oa] /, 'Engenharia'], [/^Ferreir[oa] /, 'Ferraria'],
];
const COMIDA = ['Comes & Bebes', 'Comes e Bebes', 'Padeiro', 'Padeira', 'Comerciante de Frutas', 'Açougueiro', 'Açougueira', 'Comerciante de Peixe', 'Cerveja e Vinho'];
const VENDEDOR = ['Mercadorias Diversas', 'Comerciante', 'Suprimentos Sortidos', 'Bolsas'];
const MONTARIA_VENDA = ['Criador de Carneiros', 'Concessionária de Mecanostruzes', 'Tratadora de Tigres-de-sabre', 'Criador de Cavalos'];
// Etiquetas de vendedor que podem consertar (a página do NPC confirma)
const TALVEZ_CONSERTA = /Arm|Lâmina|Machado|Maça|Arco|Escudo|Ferreir|Fabricante|Couro|Malha|Tecido|Veste|Cajado|Comerciante|Mercadoria|Suprimentos Sortidos|Flecheira|Caixeiro/;

interface Classificado { categoria: CategoriaServico; titulo: string; descricao: string }

function classificar(nome: string, tag: string | undefined): Classificado | null {
  const t = tag ?? '';
  if (/^Leiloeir[oa] /.test(nome)) return { categoria: 'leilao', titulo: 'Leilão', descricao: 'Compre e venda itens com outros jogadores.' };
  if (t === 'Caixa do Banco') return { categoria: 'banco', titulo: 'Banco', descricao: 'Guarde itens fora das bolsas.' };
  if (t === 'Hospedagem') return { categoria: 'estalagem', titulo: 'Estalagem', descricao: 'Marque a Pedra de Regresso aqui. Ficar na estalagem deixa você "descansado" (XP extra).' };
  if (/^Mestre de (Grifos|Hipogrifos)$/.test(t)) return { categoria: 'voo', titulo: 'Ponto de voo', descricao: 'Viaje voando para os pontos que você já descobriu.' };
  const classe = /^Treinamento de (\S+)$/.exec(t)?.[1];
  if (classe && CLASSES[classe]) {
    const c = CLASSES[classe];
    return { categoria: 'classe', titulo: `Treinador de ${c}`, descricao: c === 'Sacerdote' ? 'Aprenda as magias novas aqui (sai magia nova a cada 2 níveis).' : 'Treinador de outra classe.' };
  }
  if (t === 'Adestramento') return { categoria: 'classe', titulo: 'Treinador de mascotes', descricao: 'Ensina habilidades aos mascotes de Caçador.' };
  if (t === 'Treinamento de Demônios') return { categoria: 'classe', titulo: 'Treinador de demônios', descricao: 'Ensina habilidades aos demônios de Bruxo.' };
  if (t === 'Treinamento de Portais') return { categoria: 'classe', titulo: 'Treinador de portais', descricao: 'Ensina portais aos Magos.' };
  const prof = /^Treinamento de (.+)$/.exec(t)?.[1];
  if (prof && PROF_TREINO.includes(prof)) return { categoria: 'profissao', titulo: `Treinador de ${prof}`, descricao: 'Aprenda e suba esta profissão.' };
  if (/ (Profissional|Perit[oa]|Artífice)$/.test(t)) {
    const achou = PROF_ARTESAO.find(([re]) => re.test(t));
    if (achou) return { categoria: 'profissao', titulo: `Treinador de ${achou[1]}`, descricao: `${t}: aprenda e suba esta profissão.` };
  }
  if (t === 'Mestre Engenheiro Gnomo') return { categoria: 'profissao', titulo: 'Treinador de Engenharia', descricao: 'Engenharia Gnômica (especialização).' };
  if (/^Treinamento de Montaria/.test(t)) return { categoria: 'montaria', titulo: 'Montaria', descricao: `${t.trim()}: montaria a partir do nível 40.` };
  if (MONTARIA_VENDA.includes(t)) return { categoria: 'montaria', titulo: 'Montaria', descricao: `${t}: vende montarias (nível 40).` };
  if (t === 'Mestre de Armas') return { categoria: 'armas', titulo: 'Mestre de Armas', descricao: 'Ensina a usar tipos novos de arma.' };
  if (t === 'Mestre de Estábulo') return { categoria: 'estabulo', titulo: 'Estábulo', descricao: 'Guarda mascotes de Caçador.' };
  if (t === 'Mestre de Guilda') return { categoria: 'guilda', titulo: 'Mestre de Guilda', descricao: 'Vende a carta para criar uma guilda.' };
  if (['Tabardos de Guilda', 'Comerciante de Tabardos', 'Designer de Tabardo'].includes(t)) return { categoria: 'guilda', titulo: 'Tabardo de guilda', descricao: 'Cria o tabardo da guilda.' };
  if (/^Mestre de Batalha/.test(t)) return { categoria: 'batalha', titulo: 'Mestre de Batalha', descricao: `${t}: entra na fila do campo de batalha (PvP).` };
  if (t === 'Reagentes') return { categoria: 'reagentes', titulo: 'Reagentes', descricao: 'Vende componentes de magias.' };
  if (t === 'Varinhas') return { categoria: 'varinhas', titulo: 'Varinhas', descricao: 'Vende varinhas (arma que Sacerdote usa).' };
  if (t === 'Vestes' || t === 'Armaduras de Tecido') return { categoria: 'tecido', titulo: 'Roupas de tecido', descricao: 'Vende armadura de tecido (a que Sacerdote veste).' };
  if (COMIDA.includes(t)) return { categoria: 'comida', titulo: 'Comida e bebida', descricao: `${t}: comida e bebida para recuperar vida e mana.` };
  if (/^Transmogrificador(a)?$/.test(t)) return { categoria: 'transmog', titulo: 'Transmogrificador', descricao: 'Muda a aparência dos seus itens (use as aparências da sua coleção).' };
  if (VENDEDOR.includes(t)) return { categoria: 'vendedor', titulo: 'Vendedor', descricao: `Vende: ${t}.` };
  return null;
}

// ---------- Wowhead ----------
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Cache em disco (pasta temporária do Windows): se o Wowhead bloquear no meio, rodar de novo retoma de onde parou
const CACHE = path.join(os.tmpdir(), 'rafon-wowhead-cache');
fs.mkdirSync(CACHE, { recursive: true });
/** `seNaoExistir`: o que devolver quando o Wowhead diz 404 (ex.: NPC que não está na seção Forever) */
async function pagina(url: string, pausa = 2500, seNaoExistir?: string): Promise<string> {
  const arquivo = path.join(CACHE, url.replace(/[^a-z0-9]+/gi, '_') + '.html');
  if (fs.existsSync(arquivo)) return fs.readFileSync(arquivo, 'utf8');
  for (let tentativa = 1; tentativa <= 5; tentativa++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (RafonCompanion)' } });
      if (r.ok) {
        const html = await r.text();
        fs.writeFileSync(arquivo, html, 'utf8');
        await espera(pausa); // devagar para o Wowhead não bloquear
        return html;
      }
      if (r.status === 404 && seNaoExistir !== undefined) {
        fs.writeFileSync(arquivo, seNaoExistir, 'utf8');
        return seNaoExistir;
      }
      console.log(`  Wowhead respondeu ${r.status}; esperando ${tentativa} min...`);
    } catch {
      // tenta de novo
    }
    await espera(60000 * tentativa);
  }
  throw new Error(`Não consegui abrir ${url} (o Wowhead bloqueou; rode de novo mais tarde: o que já veio fica guardado)`);
}

/** Tooltip do Wowhead (nome, etiqueta e coordenadas). Servidor separado, bem mais leve que a página. */
interface Tooltip { name?: string; map?: { zone: number; coords: Record<string, [number, number][]> } }
async function tooltip(tipo: 'npc' | 'object', id: number, secao: Secao = 'classic'): Promise<Tooltip> {
  return JSON.parse(await pagina(`https://nether.wowhead.com/${secao}/pt/tooltip/${tipo}/${id}`, 300, '{}')) as Tooltip;
}

/**
 * O Wowhead Forever ainda guarda alguns pontos antigos do Classic junto com os novos.
 * Tira da lista os pontos que são iguais aos do Classic: sobra só o que foi visto no Forever.
 */
const MESMO_PONTO = 0.5; // % do mapa
function semPontosDoClassic(pontos: [number, number][], classic: [number, number][]): [number, number][] {
  return pontos.filter((p) => !classic.some((c) => dist(p, c) < MESMO_PONTO));
}
function tooltipSoForever(forever: Tooltip, classic: Tooltip): Tooltip {
  if (!forever.map) return forever;
  const velhos = Object.values(classic.map?.coords ?? {}).flat();
  const coords: Record<string, [number, number][]> = {};
  for (const [k, v] of Object.entries(forever.map.coords ?? {})) coords[k] = semPontosDoClassic(v ?? [], velhos);
  return { ...forever, map: { ...forever.map, coords } };
}

interface NpcLista { id: number; name: string; tag?: string; react?: (number | null)[] }
function listaDaZona(html: string, idLista: 'npcs' | 'objects'): NpcLista[] {
  const m = new RegExp(`id: '${idLista}'.*?data: (\\[.*?\\])\\}\\);`, 's').exec(html);
  return m ? (JSON.parse(m[1]) as NpcLista[]) : [];
}

interface Mapa { coords: [number, number][]; uiMapId: number; uiMapName: string }
function mapaDaPagina(html: string): Record<string, Mapa[]> {
  const m = /g_mapperData = (\{.*?\});/.exec(html);
  return m ? (JSON.parse(m[1]) as Record<string, Mapa[]>) : {};
}

const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const arred = (n: number) => Math.round(n * 10) / 10;

/** Coordenada do NPC na zona (do tooltip): média dos pontos se ele anda pouco, senão o primeiro ponto */
function pontoNaZona(t: Tooltip, zona: number, uiMapId: number | undefined): { xy: [number, number]; uiMapId: number } | null {
  if (!t.map || t.map.zone !== zona || !uiMapId) return null;
  const c = Object.values(t.map.coords ?? {}).find((x) => x?.length);
  if (!c) return null;
  const perto = c.every((p) => dist(p, c[0]) < 3);
  const xy: [number, number] = perto ? [arred(c.reduce((s, p) => s + p[0], 0) / c.length), arred(c.reduce((s, p) => s + p[1], 0) / c.length)] : c[0];
  return { xy, uiMapId };
}

// ---------- Montagem ----------
interface Ponto extends Classificado { nome: string; tag: string | null; xy: [number, number]; uiMapId: number; fonte: string }

function juntar(pontos: Ponto[], zona: (typeof ZONAS)[number]): ServicoCidade[] {
  const grupos: { base: Ponto; todos: Ponto[] }[] = [];
  for (const p of pontos) {
    const g = grupos.find((x) => x.base.categoria === p.categoria && x.base.titulo === p.titulo && x.base.uiMapId === p.uiMapId && dist(x.base.xy, p.xy) < JUNTAR);
    if (g) g.todos.push(p);
    else grupos.push({ base: p, todos: [p] });
  }
  return grupos.map(({ base, todos }, i) => {
    const descricoes = [...new Set(todos.map((p) => p.descricao))];
    return {
      id: `${zona.id}-${base.categoria}-${i + 1}`,
      categoria: base.categoria,
      grupo: GRUPO[base.categoria],
      titulo: base.titulo,
      descricao: descricoes.length > 2 ? descricoes[0] : descricoes.join(' / '),
      npcs: [...new Set(todos.map((p) => p.nome))],
      cidade: zona.nome,
      zonaId: zona.id,
      uiMapId: base.uiMapId,
      coords: [arred(todos.reduce((s, p) => s + p.xy[0], 0) / todos.length), arred(todos.reduce((s, p) => s + p.xy[1], 0) / todos.length)],
      fonte: [...new Set(todos.map((p) => p.fonte))],
      verificado: true,
    };
  });
}

type Correio = Record<Secao, Record<string, Mapa[]>>;

async function buscarZona(zona: (typeof ZONAS)[number], correios: Correio): Promise<ServicoCidade[]> {
  const secao: Secao = zona.secao ?? 'classic';
  const correio = correios[secao];
  // uiMapID da zona: vem do mapa das caixas de correio (a página do Wowhead traz o número que o jogo usa)
  const uiMapId = correio[String(zona.zona)]?.[0]?.uiMapId;
  if (!uiMapId) {
    console.log(`${zona.nome}: sem uiMapId no Wowhead, fica de fora`);
    return [];
  }
  const html = await pagina(`https://www.wowhead.com/${secao}/pt/zone=${zona.zona}`);
  const npcs = listaDaZona(html, 'npcs').filter((n) => n.react?.[0] === 1); // amigável para a Aliança
  const pontos: Ponto[] = [];
  let lidos = 0;
  for (const n of npcs) {
    const c = classificar(n.name, n.tag);
    const talvezConserta = n.tag ? TALVEZ_CONSERTA.test(n.tag) : false;
    if (!c && !talvezConserta) continue;
    const url = `https://www.wowhead.com/${secao}/pt/npc=${n.id}`;
    const t = secao === 'forever' ? tooltipSoForever(await tooltip('npc', n.id, 'forever'), await tooltip('npc', n.id)) : await tooltip('npc', n.id);
    const onde = pontoNaZona(t, zona.zona, uiMapId);
    lidos++;
    if (!onde) continue; // sem coordenada no Wowhead: fica de fora (não inventa)
    // "Pode consertar" só aparece na página do NPC: abre só a dos vendedores
    // (página Classic: o NPC é o mesmo, e ela já fica guardada no cache)
    const conserta = talvezConserta ? (await pagina(`https://www.wowhead.com/classic/pt/npc=${n.id}`)).includes('Pode consertar') : false;
    const base = { nome: n.name, tag: n.tag ?? null, xy: onde.xy, uiMapId: onde.uiMapId, fonte: url };
    if (conserta) {
      pontos.push({ ...base, categoria: 'conserto', titulo: 'Conserto', descricao: `Conserta seu equipamento. Vende: ${n.tag ?? 'itens'}.` });
      // quem conserta e é treinador/estalagem etc. continua com o pino do serviço principal
      if (c && !['vendedor', 'tecido', 'varinhas', 'comida'].includes(c.categoria)) pontos.push({ ...base, ...c });
    } else if (c) {
      pontos.push({ ...base, ...c });
    }
  }
  // Caixas de correio da zona
  const urlCorreio = `https://www.wowhead.com/${secao}/pt/object=${CAIXA_DE_CORREIO}`;
  const velhos = secao === 'forever' ? (correios.classic[String(zona.zona)] ?? []).flatMap((m) => m.coords ?? []) : [];
  for (const m of correio[String(zona.zona)] ?? []) {
    for (const xy of semPontosDoClassic(m.coords ?? [], velhos)) {
      pontos.push({ nome: 'Caixa de Correio', tag: null, xy, uiMapId: m.uiMapId, fonte: urlCorreio, categoria: 'correio', titulo: 'Caixa de correio', descricao: 'Mande e receba cartas, itens e dinheiro. O que você vende no leilão chega aqui.' });
    }
  }
  console.log(`${zona.nome}: ${npcs.length} NPCs amigáveis, ${lidos} NPCs lidos, ${pontos.length} pontos`);
  return juntar(pontos, zona);
}

const correios: Correio = {
  classic: mapaDaPagina(await pagina(`https://www.wowhead.com/classic/pt/object=${CAIXA_DE_CORREIO}`)),
  forever: mapaDaPagina(await pagina(`https://www.wowhead.com/forever/pt/object=${CAIXA_DE_CORREIO}`)),
};
const servicos: ServicoCidade[] = [];
for (const z of ZONAS) servicos.push(...(await buscarZona(z, correios)));

// Pinos manuais (dados de guias) ficam, a não ser que o Wowhead já traga o mesmo serviço na mesma cidade
const anterior: ServicosCidades | null = fs.existsSync(SAIDA) ? JSON.parse(fs.readFileSync(SAIDA, 'utf8')) : null;
const manuais = (anterior?.servicos ?? []).filter((s) => s.manual && !servicos.some((a) => a.zonaId === s.zonaId && a.categoria === s.categoria));
servicos.push(...manuais);

const saida: ServicosCidades = {
  atualizadoEm: new Date().toISOString().slice(0, 10),
  fonte: [
    'https://www.wowhead.com/classic/pt (lista de NPCs de cada zona + mapa da página de cada NPC)',
    'https://www.wowhead.com/forever/pt (Ventobravo: o mapa do WoW Forever é diferente)',
  ],
  zonas: ZONAS.map((z) => ({ id: z.id, nome: z.nome, onde: z.onde, zonaWowhead: z.zona })),
  servicos,
};
fs.writeFileSync(SAIDA, JSON.stringify(saida, null, 2) + '\n', 'utf8');
const porCat = new Map<string, number>();
for (const s of servicos) porCat.set(s.categoria, (porCat.get(s.categoria) ?? 0) + 1);
console.log(`\n${servicos.length} pinos gravados em data/meta/servicos-cidades.json`);
console.log([...porCat].map(([k, v]) => `${k}: ${v}`).join(', '));
