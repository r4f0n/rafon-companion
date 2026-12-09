// Monta o mapa mental: Região → Zona → Cadeia (faixa) → Quest.
// Cada zona é um bloco; dentro dela, cada cadeia é uma faixa horizontal
// e as quests andam da esquerda para a direita conforme os pré-requisitos.
import type { Edge, Node } from '@xyflow/react';
import type { Cadeia, DadosJogo, Personagem, Quest, Zona } from '../../shared/types';
import { passosDaRota } from '../../shared/rota';
import type { Filtros } from '../store';
import { questServe, statusDe } from './quests';

export const NODE_W = 300;
export const NODE_H = 146;
const GAP_X = 56;
const GAP_Y = 18;
const LABEL_W = 200;
const PAD = 28;
const ZONA_TOPO = 88;
const ZONA_GAP = 80;
const FAIXA_GAP = 22;

const COR_PRINCIPAL = '#e3bd5c';
const COR_SACERDOTE = '#e9edf5';
const CORES_SECUNDARIAS = ['#5f8ff0', '#4fb3bf', '#a07be0', '#d9826b', '#7fbf6a', '#c58fd1', '#6aa6d9', '#d1b36a'];

export interface DadosNoQuest extends Record<string, unknown> {
  quest: Quest;
  cor: string;
  ehProximo: boolean;
  /** Número do passo na rota principal (null = secundária) */
  passo: number | null;
}
export interface DadosNoZona extends Record<string, unknown> {
  zona: Zona;
  total: number;
  feitas: number;
  largura: number;
  altura: number;
}
export interface DadosNoCadeia extends Record<string, unknown> {
  cadeia: Cadeia;
  cor: string;
  altura: number;
}
export interface DadosNoRegiao extends Record<string, unknown> {
  nome: string;
  nomeEn: string;
}

export function corDaCadeia(cadeias: Cadeia[], id: string): string {
  const c = cadeias.find((x) => x.id === id);
  if (!c) return CORES_SECUNDARIAS[0];
  if (c.cor) return c.cor;
  if (/sacerdote/.test(c.id)) return COR_SACERDOTE;
  if (c.principal) return COR_PRINCIPAL;
  const secundarias = cadeias.filter((x) => !x.principal && !x.cor && !/sacerdote/.test(x.id));
  const i = secundarias.findIndex((x) => x.id === id);
  return CORES_SECUNDARIAS[Math.max(0, i) % CORES_SECUNDARIAS.length];
}

/** Passos da rota principal para este personagem (id da quest → número) */
export function rotaDoPersonagem(dados: DadosJogo, p: Personagem): Map<string, number> {
  const ordemZona = new Map(dados.mundo.zonas.map((z) => [z.id, z.ordem]));
  return passosDaRota(dados.quests.filter((q) => questServe(q, p)), ordemZona);
}

export function questVisivel(q: Quest, p: Personagem, f: Filtros, rota: Map<string, number>): boolean {
  if (!questServe(q, p)) return false;
  if (f.meuNivel && (q.nivel < p.nivel - 4 || q.nivel > p.nivel + 3)) return false;
  if (f.importantes && !rota.has(q.id)) return false;
  if (f.equipamento && !q.equipamentoUtil) return false;
  // "De Sacerdote" / "De Bruxo": só quests de classe (as de outra classe já saíram no questServe)
  if (f.sacerdote && !q.classe) return false;
  if (!f.mostrarConcluidas) {
    const s = statusDe(p, q.id);
    if (s === 'concluida' || s === 'pulada') return false;
  }
  return true;
}

/** Profundidade de cada quest dentro da cadeia (coluna) e posição na coluna (linha). */
function posicionarCadeia(quests: Quest[]): Map<string, { col: number; lin: number }> {
  const ids = new Set(quests.map((q) => q.id));
  const porId = new Map(quests.map((q) => [q.id, q]));
  const temLigacao = new Set<string>();
  for (const q of quests) {
    for (const pre of q.preRequisitos) {
      if (ids.has(pre)) {
        temLigacao.add(q.id);
        temLigacao.add(pre);
      }
    }
  }

  const prof = new Map<string, number>();
  const calcular = (q: Quest, visitando: Set<string>): number => {
    if (prof.has(q.id)) return prof.get(q.id)!;
    if (visitando.has(q.id)) return 0; // proteção contra ciclo
    visitando.add(q.id);
    const pres = q.preRequisitos.filter((id) => ids.has(id)).map((id) => calcular(porId.get(id)!, visitando) + 1);
    const d = pres.length ? Math.max(...pres) : 0;
    prof.set(q.id, d);
    return d;
  };

  const ordenadas = [...quests].sort((a, b) => a.ordem - b.ordem);
  const ligadas = ordenadas.filter((q) => temLigacao.has(q.id));
  const soltas = ordenadas.filter((q) => !temLigacao.has(q.id));
  for (const q of ligadas) calcular(q, new Set());

  // Quests soltas (sem ligação na cadeia) seguem a ordem do roteiro, depois das ligadas.
  const maxLigada = ligadas.length ? Math.max(...ligadas.map((q) => prof.get(q.id)!)) + 1 : 0;
  soltas.forEach((q, i) => prof.set(q.id, ligadas.length ? maxLigada + i : i));

  const linhasPorCol = new Map<number, number>();
  const pos = new Map<string, { col: number; lin: number }>();
  for (const q of ordenadas) {
    const col = prof.get(q.id)!;
    const lin = linhasPorCol.get(col) ?? 0;
    linhasPorCol.set(col, lin + 1);
    pos.set(q.id, { col, lin });
  }
  return pos;
}

export function montarMapa(
  dados: DadosJogo,
  p: Personagem,
  filtros: Filtros,
  proximoId: string | null,
  abertaId: string | null,
): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const rota = rotaDoPersonagem(dados, p);
  const visiveis = dados.quests.filter((q) => questVisivel(q, p, filtros, rota));
  const idsVisiveis = new Set(visiveis.map((q) => q.id));
  const zonaDe = new Map(dados.quests.map((q) => [q.id, q.zona]));
  const cadeias = dados.mundo.cadeias;

  let y = 0;
  let larguraMax = 0;

  for (const regiao of dados.mundo.regioes) {
    // Zona sem nenhuma quest para este personagem (ex.: só missões de Bruxo, no Sacerdote) não aparece
    const zonas = dados.mundo.zonas.filter((z) => z.regiao === regiao.id && dados.quests.some((q) => q.zona === z.id && questServe(q, p)));
    if (!zonas.length) continue;
    const yRegiao = y;
    nodes.push({
      id: `regiao-${regiao.id}`,
      type: 'regiao',
      position: { x: 0, y: yRegiao },
      data: { nome: regiao.nomePt, nomeEn: regiao.nomeEn } satisfies DadosNoRegiao,
      draggable: false,
      selectable: false,
      focusable: false,
      className: 'no-zona',
    });
    y += 90;

    for (const zona of zonas) {
      const questsZona = visiveis.filter((q) => q.zona === zona.id);
      const todasDaZona = dados.quests.filter((q) => q.zona === zona.id && questServe(q, p));
      const feitas = todasDaZona.filter((q) => ['concluida', 'pulada'].includes(statusDe(p, q.id))).length;

      // Cadeias da zona: principal primeiro, depois pela ordem da 1ª quest
      const cadeiasZona = [...new Set(questsZona.map((q) => q.cadeia))]
        .map((id) => ({
          id,
          cadeia: cadeias.find((c) => c.id === id) ?? { id, zona: zona.id, nomePt: id, principal: false },
          quests: questsZona.filter((q) => q.cadeia === id),
        }))
        .sort(
          (a, b) =>
            Number(b.cadeia.principal) - Number(a.cadeia.principal) ||
            Math.min(...a.quests.map((q) => q.ordem)) - Math.min(...b.quests.map((q) => q.ordem)),
        );

      const yZona = y;
      let yFaixa = yZona + ZONA_TOPO;
      let larguraZona = LABEL_W + PAD * 2 + NODE_W;
      const filhos: Node[] = [];

      for (const { cadeia, quests } of cadeiasZona) {
        const cor = corDaCadeia(cadeias, cadeia.id);
        const pos = posicionarCadeia(quests);
        const linhas = Math.max(...[...pos.values()].map((v) => v.lin)) + 1;
        const colunas = Math.max(...[...pos.values()].map((v) => v.col)) + 1;
        const alturaFaixa = linhas * NODE_H + (linhas - 1) * GAP_Y;

        filhos.push({
          id: `cadeia-${cadeia.id}`,
          type: 'cadeia',
          position: { x: PAD, y: yFaixa },
          data: { cadeia, cor, altura: alturaFaixa } satisfies DadosNoCadeia,
          draggable: false,
          selectable: false,
          focusable: false,
          className: 'no-zona',
        });

        for (const q of quests) {
          const { col, lin } = pos.get(q.id)!;
          const aberta = abertaId === q.id;
          filhos.push({
            id: q.id,
            type: 'quest',
            position: { x: PAD + LABEL_W + col * (NODE_W + GAP_X), y: yFaixa + lin * (NODE_H + GAP_Y) },
            data: { quest: q, cor, ehProximo: q.id === proximoId, passo: rota.get(q.id) ?? null } satisfies DadosNoQuest,
            draggable: false,
            zIndex: aberta ? 1000 : 10,
            width: NODE_W,
            height: NODE_H,
          });
        }
        larguraZona = Math.max(larguraZona, PAD * 2 + LABEL_W + colunas * NODE_W + (colunas - 1) * GAP_X);
        yFaixa += alturaFaixa + FAIXA_GAP;
      }

      const alturaZona = Math.max(yFaixa - yZona - FAIXA_GAP + PAD, ZONA_TOPO + 90);
      nodes.push({
        id: `zona-${zona.id}`,
        type: 'zona',
        position: { x: 0, y: yZona },
        data: { zona, total: todasDaZona.length, feitas, largura: larguraZona, altura: alturaZona } satisfies DadosNoZona,
        draggable: false,
        selectable: false,
        focusable: false,
        zIndex: 0,
        className: 'no-zona',
        style: { width: larguraZona, height: alturaZona },
      });
      nodes.push(...filhos);
      larguraMax = Math.max(larguraMax, larguraZona);
      y = yZona + alturaZona + ZONA_GAP;
    }
  }

  for (const q of visiveis) {
    for (const pre of q.preRequisitos) {
      if (!idsVisiveis.has(pre)) continue;
      const entreZonas = zonaDe.get(pre) !== q.zona;
      const st = statusDe(p, q.id);
      const ativa = q.id === proximoId || st === 'andamento';
      // Linhas entre zonas cruzam o mapa inteiro: só aparecem quando uma das pontas
      // está aberta ou é o próximo passo.
      const emFoco = [pre, q.id].some((id) => id === abertaId || id === proximoId);
      if (entreZonas && !emFoco) continue;
      const cor = entreZonas ? '#c99f3a' : corDaCadeia(cadeias, q.cadeia);
      edges.push({
        id: `${pre}->${q.id}`,
        source: pre,
        target: q.id,
        type: entreZonas ? 'default' : 'smoothstep',
        animated: ativa,
        style: {
          stroke: cor,
          strokeOpacity: st === 'concluida' ? 0.35 : ativa ? 1 : 0.7,
          strokeWidth: ativa ? 2.6 : 1.8,
          strokeDasharray: entreZonas ? '6 6' : undefined,
        },
        zIndex: 5,
      });
    }
  }

  // Linha da rota principal (só no filtro "Só a rota", para não poluir o mapa):
  // liga cada passo ao seguinte quando estão na mesma zona e ainda não há
  // ligação de pré-requisito entre eles (pontilhada dourada).
  const passos = filtros.importantes ? [...rota.entries()].sort((a, b) => a[1] - b[1]).map(([id]) => id) : [];
  const ligadas = new Set(edges.map((e) => e.id));
  for (let i = 1; i < passos.length; i++) {
    const [de, para] = [passos[i - 1], passos[i]];
    if (!idsVisiveis.has(de) || !idsVisiveis.has(para) || zonaDe.get(de) !== zonaDe.get(para)) continue;
    if (ligadas.has(`${de}->${para}`) || ligadas.has(`${para}->${de}`)) continue;
    const feita = ['concluida', 'pulada'].includes(statusDe(p, para));
    edges.push({
      id: `rota-${de}->${para}`,
      source: de,
      target: para,
      type: 'default',
      style: { stroke: COR_PRINCIPAL, strokeOpacity: feita ? 0.25 : 0.6, strokeWidth: 1.6, strokeDasharray: '3 7' },
      zIndex: 4,
    });
  }

  return { nodes, edges };
}
