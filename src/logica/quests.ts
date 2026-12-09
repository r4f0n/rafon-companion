import { passosDaRota } from '../../shared/rota';
import type { DadosJogo, Personagem, Quest, StatusQuest, TipoQuest } from '../../shared/types';

export const ICONE_TIPO: Record<TipoQuest, string> = {
  matar: '⚔️',
  coletar: '📦',
  falar: '🗣️',
  explorar: '🧭',
  masmorra: '🏰',
  usar: '🛠️',
};

export const NOME_TIPO: Record<TipoQuest, string> = {
  matar: 'Matar',
  coletar: 'Coletar',
  falar: 'Falar / entregar',
  explorar: 'Explorar',
  masmorra: 'Masmorra',
  usar: 'Usar objeto',
};

export const STATUS_INFO: Record<StatusQuest, { icone: string; nome: string; cor: string }> = {
  nao_iniciada: { icone: '⬜', nome: 'Não iniciada', cor: 'var(--color-texto-suave)' },
  andamento: { icone: '🟡', nome: 'Em andamento', cor: 'var(--color-st-andamento)' },
  concluida: { icone: '✅', nome: 'Concluída', cor: 'var(--color-st-concluida)' },
  pulada: { icone: '⏭️', nome: 'Pulada de propósito', cor: 'var(--color-st-pulada)' },
};

export function statusDe(p: Personagem | undefined, questId: string): StatusQuest {
  return p?.quests[questId]?.status ?? 'nao_iniciada';
}

const racaDoPersonagem = (p: Personagem) =>
  p.raca
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/** Nome da classe para mostrar, a partir do campo `classe` da quest */
export const NOME_CLASSE: Record<string, string> = { sacerdote: 'Sacerdote', bruxo: 'Bruxo' };

/** Classe do personagem sem acento e em minúsculas (ex.: "bruxo") */
export const classeDe = (p: Personagem) =>
  p.classe
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/** Talentos, build e "serve para mim?" ainda só existem para Sacerdote */
export const ehSacerdote = (p: Personagem) => classeDe(p) === 'sacerdote';

/** A quest serve para este personagem? (classe e raça) */
export function questServe(q: Quest, p: Personagem): boolean {
  if (q.classe && q.classe !== classeDe(p)) return false;
  if (q.raca && q.raca !== racaDoPersonagem(p)) return false;
  return true;
}

/** Quest cinza: nível bem abaixo do personagem (dá pouca ou nenhuma XP) */
export function questCinza(q: Quest, nivel: number): boolean {
  return q.nivel <= nivel - 6;
}

/** Cor da quest pela diferença de nível, como no jogo */
export function corDoNivel(nivelQuest: number, nivel: number): string {
  const d = nivelQuest - nivel;
  if (d >= 5) return '#ef6b6b'; // vermelho
  if (d >= 3) return '#f39a4a'; // laranja
  if (d >= -2) return '#f2d04b'; // amarelo
  if (d >= -5) return '#5fd07a'; // verde
  return '#9aa1b2'; // cinza
}

/**
 * Dificuldade de 1 a 10 para o seu nível, na mesma lógica das cores do jogo:
 * mesmo nível = 5; cada nível acima +1, cada nível abaixo −1; masmorra +2.
 * (amarela ≈ 3–7, laranja 8–9, vermelha 10, verde/cinza 1–2). O addon usa a mesma conta.
 */
export function dificuldade(q: Quest, nivel: number): number {
  const d = 5 + (q.nivel - nivel) + (q.tipo === 'masmorra' ? 2 : 0);
  return Math.max(1, Math.min(10, Math.round(d)));
}

export function infoDificuldade(n: number): { nome: string; cor: string } {
  if (n <= 2) return { nome: 'Muito fácil', cor: '#5fd07a' };
  if (n <= 4) return { nome: 'Fácil', cor: '#b5d86a' };
  if (n <= 6) return { nome: 'Média', cor: '#f2d04b' };
  if (n <= 8) return { nome: 'Difícil', cor: '#f39a4a' };
  return { nome: 'Muito difícil', cor: '#ef6b6b' };
}

const concluidaOuPulada = (s: StatusQuest) => s === 'concluida' || s === 'pulada';

/**
 * Próximo passo: o que fazer agora.
 * 1º quests em andamento; depois as liberadas (pré-requisitos feitos),
 * preferindo as que não estão cinza, na ordem do roteiro (zona → principal → ordem).
 */
export function proximoPasso(dados: DadosJogo, p: Personagem): Quest | null {
  const ordemZona = new Map(dados.mundo.zonas.map((z) => [z.id, z.ordem]));
  const ids = new Set(dados.quests.map((q) => q.id));
  const candidatas = dados.quests.filter((q) => {
    if (!questServe(q, p)) return false;
    const s = statusDe(p, q.id);
    if (concluidaOuPulada(s)) return false;
    if (s === 'andamento') return true;
    return q.preRequisitos.every((id) => !ids.has(id) || concluidaOuPulada(statusDe(p, id)));
  });

  // Continuação natural: quest liberada por uma que acabou de ser concluída
  const continuaCadeia = (q: Quest) => q.preRequisitos.some((id) => statusDe(p, id) === 'concluida');
  // Faixa de nível: 0 = no seu nível (amarela/laranja), 1 = um pouco baixa (verde),
  // 2 = ainda não pode pegar, 3 = cinza (quase sem XP)
  const faixa = (q: Quest) => {
    if (questCinza(q, p.nivel)) return 3;
    if (q.nivelMin > p.nivel) return 2;
    if (q.nivel < p.nivel - 3) return 1;
    return 0;
  };
  // Zona onde o personagem está (vem do addon), para preferir quests dali
  const zonaAtual = p.jogo?.zona ? dados.mundo.zonas.find((z) => normalizar(z.nomePt) === normalizar(p.jogo!.zona))?.id : undefined;
  // Rota principal: principais + o que elas exigem antes (shared/rota.ts)
  const rota = passosDaRota(
    dados.quests.filter((q) => questServe(q, p)),
    ordemZona,
  );
  const peso = (q: Quest) => [
    statusDe(p, q.id) === 'andamento' ? 0 : 1,
    continuaCadeia(q) && faixa(q) === 0 ? 0 : 1,
    faixa(q),
    zonaAtual && q.zona === zonaAtual ? 0 : 1,
    rota.has(q.id) ? 0 : 1,
    ordemZona.get(q.zona) ?? 99,
    rota.get(q.id) ?? 0,
    q.ordem,
  ];
  candidatas.sort((a, b) => {
    const pa = peso(a);
    const pb = peso(b);
    for (let i = 0; i < pa.length; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
    return 0;
  });
  return candidatas[0] ?? null;
}

/**
 * Resumo do item de recompensa para o quadradinho:
 * prioriza o item bom para Sacerdote; senão mostra o primeiro ou "escolha 1 de N".
 */
export function resumoRecompensa(q: Quest, sacerdote = true): { texto: string; bom: boolean; titulo: string } | null {
  const itens = q.recompensas.itens;
  if (!itens.length) return null;
  // "Bom para Sacerdote" só vale para Sacerdote; em outra classe fica neutro
  const ehBom = (i: (typeof itens)[number]) => sacerdote && i.bomParaSacerdote;
  const titulo = itens.map((i) => `${ehBom(i) ? '✅' : '▫️'} ${i.nome} (${i.tipo})`).join('\n');
  const bom = itens.find(ehBom);
  const resto = itens.length - 1;
  if (bom) {
    const sufixo = q.recompensas.escolha && resto > 0 ? ` · escolha entre ${itens.length}` : resto > 0 ? ` +${resto}` : '';
    return { texto: `${bom.nome} ✅${sufixo}`, bom: true, titulo };
  }
  if (q.recompensas.escolha && itens.length > 1) {
    return { texto: sacerdote ? `Escolha 1 de ${itens.length} (nenhum para Sacerdote)` : `Escolha 1 de ${itens.length}`, bom: false, titulo };
  }
  return { texto: `${itens[0].nome}${resto > 0 ? ` +${resto}` : ''}`, bom: false, titulo };
}

export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

export function formatarCoords(c: [number, number] | null): string {
  return c ? `${c[0].toFixed(1)}, ${c[1].toFixed(1)}` : '⚠️ coordenadas não verificadas';
}
