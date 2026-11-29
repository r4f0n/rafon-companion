// Metas do dia, conquistas pessoais e avaliador de equipamento.
import type { DadosJogo, Personagem, Quest } from '../../shared/types';
import { aplicarXp, xpParaProximo } from '../../shared/xp';
import { proximoPasso, questServe, statusDe } from './quests';

// ---------- Meta do dia ----------
export interface MetaDoDia {
  quests: Quest[];
  xpTotal: number;
  nivelFinal: number;
  sobeDeNivel: boolean;
  semXp: number;
}

/**
 * Simula o roteiro: pega o "próximo passo" várias vezes, como se fosse concluindo,
 * até subir 1 nível (mínimo 3 quests, máximo 8).
 */
export function metaDoDia(dados: DadosJogo, p: Personagem): MetaDoDia {
  const sim: Personagem = structuredClone(p);
  const quests: Quest[] = [];
  let xpTotal = 0;
  let semXp = 0;
  while (quests.length < 8) {
    const q = proximoPasso(dados, sim);
    if (!q) break;
    quests.push(q);
    sim.quests[q.id] = { status: 'concluida', atualizadoEm: '' };
    if (q.xp) {
      xpTotal += q.xp;
      aplicarXp(sim, dados.xp, q.xp);
    } else semXp++;
    if (sim.nivel > p.nivel && quests.length >= 3) break;
  }
  return { quests, xpTotal, nivelFinal: sim.nivel, sobeDeNivel: sim.nivel > p.nivel, semXp };
}

export function feitoHoje(p: Personagem) {
  const hoje = new Date().toDateString();
  return p.historico.filter((e) => new Date(e.quando).toDateString() === hoje && (e.tipo === 'quest' || e.tipo === 'nivel'));
}

// ---------- Conquistas ----------
export interface Conquista {
  id: string;
  icone: string;
  nome: string;
  descricao: string;
  ok: boolean;
}

export function calcularConquistas(dados: DadosJogo, p: Personagem): Conquista[] {
  const feitas = Object.values(p.quests).filter((q) => q.status === 'concluida').length;
  const lista: Conquista[] = [
    { id: 'q1', icone: '🎯', nome: 'Primeiro passo', descricao: 'Concluir 1 quest', ok: feitas >= 1 },
    { id: 'q10', icone: '📜', nome: 'Aventureiro', descricao: 'Concluir 10 quests', ok: feitas >= 10 },
    { id: 'q25', icone: '🗺️', nome: 'Explorador', descricao: 'Concluir 25 quests', ok: feitas >= 25 },
    { id: 'q50', icone: '🏅', nome: 'Veterano', descricao: 'Concluir 50 quests', ok: feitas >= 50 },
    { id: 'q100', icone: '👑', nome: 'Lenda de Altaforja', descricao: 'Concluir 100 quests', ok: feitas >= 100 },
    ...[15, 20, 30, 40].map((n) => ({
      id: `n${n}`,
      icone: n === 40 ? '🐏' : '⬆️',
      nome: n === 40 ? 'Montaria à vista' : `Nível ${n}`,
      descricao: `Chegar ao nível ${n}`,
      ok: p.nivel >= n,
    })),
    { id: 'pedra', icone: '🪨', nome: 'Sempre volto pra casa', descricao: 'Marcar a Pedra de Regresso', ok: !!p.coach.pedraRegresso },
    { id: 'diario', icone: '✍️', nome: 'Cronista', descricao: 'Escrever no Diário', ok: p.diario.length > 0 },
  ];
  for (const z of dados.mundo.zonas) {
    const qs = dados.quests.filter((q) => q.zona === z.id && questServe(q, p));
    if (!qs.length) continue;
    const completas = qs.every((q) => ['concluida', 'pulada'].includes(statusDe(p, q.id)));
    lista.push({ id: `zona-${z.id}`, icone: '🏔️', nome: `Mestre de ${z.nomePt}`, descricao: `Fechar todas as quests de ${z.nomePt}`, ok: completas });
  }
  return lista;
}

export function percentualNivel(dados: DadosJogo, p: Personagem): number {
  const total = xpParaProximo(dados.xp, p.nivel);
  return total ? Math.min(100, (p.xpAtual / total) * 100) : 100;
}

// ---------- Coach de equipamento: próximas recompensas x o que você veste ----------
/** Onde o item vai (slot do jogo) a partir do "tipo" escrito nos dados da quest */
export function slotsDoTipo(tipo: string): number[] {
  const t = tipo.toLowerCase();
  if (/poção|consum/.test(t)) return [];
  if (/varinha/.test(t)) return [18];
  if (/cajado|adaga|maça de uma mão|arma/.test(t)) return [16];
  if (/escudo|mão secundária|livro|orbe/.test(t)) return [17];
  if (/anel|dedo/.test(t)) return [11, 12];
  if (/colar|pescoço/.test(t)) return [2];
  if (/berloque/.test(t)) return [13, 14];
  if (/costas|capa|manto/.test(t)) return [15];
  if (/cabeça|elmo|capuz/.test(t)) return [1];
  if (/ombro/.test(t)) return [3];
  if (/peito|torso|toga|túnica/.test(t)) return [5];
  if (/cintura|cinto/.test(t)) return [6];
  if (/pernas|calça/.test(t)) return [7];
  if (/pés|botas|sandália/.test(t)) return [8];
  if (/pulso|braçadeira/.test(t)) return [9];
  if (/mãos|luvas/.test(t)) return [10];
  return [];
}

export interface SugestaoEquipamento {
  quest: Quest;
  item: { nome: string; tipo: string; motivo?: string };
  slots: number[];
  vestido: { nome: string; int: number; esp: number; vig: number; armadura: number } | null;
}

/** Recompensas boas para Sacerdote nas próximas quests (nível até +4), com o item vestido no mesmo lugar */
export function sugestoesEquipamento(dados: DadosJogo, p: Personagem): SugestaoEquipamento[] {
  const equip = p.jogo?.equipamento ?? [];
  const r: SugestaoEquipamento[] = [];
  for (const q of dados.quests) {
    if (!questServe(q, p)) continue;
    const st = statusDe(p, q.id);
    if (st === 'concluida' || st === 'pulada' || q.nivel > p.nivel + 4) continue;
    for (const item of q.recompensas.itens) {
      if (!item.bomParaSacerdote) continue;
      const slots = slotsDoTipo(item.tipo);
      if (!slots.length) continue;
      const vestidos = equip.filter((e) => slots.includes(e.slot));
      const pior = vestidos.sort((a, b) => a.int + a.esp + a.vig - (b.int + b.esp + b.vig))[0];
      r.push({ quest: q, item, slots, vestido: slots.length > vestidos.length ? null : (pior ?? null) });
    }
  }
  return r.sort((a, b) => Number(!!a.vestido) - Number(!!b.vestido) || a.quest.nivel - b.quest.nivel).slice(0, 12);
}

// ---------- Avaliador de equipamento ----------
export const TIPOS_ITEM = [
  { id: 'tecido', nome: 'Armadura de tecido', usa: true },
  { id: 'couro', nome: 'Armadura de couro', usa: false },
  { id: 'malha', nome: 'Armadura de malha', usa: false },
  { id: 'placa', nome: 'Armadura de placa', usa: false },
  { id: 'escudo', nome: 'Escudo', usa: false },
  { id: 'cajado', nome: 'Cajado', usa: true },
  { id: 'varinha', nome: 'Varinha', usa: true },
  { id: 'maca1', nome: 'Maça de uma mão', usa: true },
  { id: 'adaga', nome: 'Adaga', usa: true },
  { id: 'maca2', nome: 'Maça de duas mãos', usa: false },
  { id: 'espada', nome: 'Espada', usa: false },
  { id: 'machado', nome: 'Machado', usa: false },
  { id: 'distancia', nome: 'Arco, besta ou arma de fogo', usa: false },
  { id: 'acessorio', nome: 'Anel, colar, capa ou berloque', usa: true },
  { id: 'segunda-mao', nome: 'Item de mão secundária (livro, orbe)', usa: true },
] as const;

export const ATRIBUTOS = [
  { id: 'int', nome: 'Intelecto', bom: true },
  { id: 'esp', nome: 'Espírito', bom: true },
  { id: 'vig', nome: 'Vigor', bom: true },
  { id: 'magia', nome: '+Dano de magia / +Sombra', bom: true },
  { id: 'cura', nome: '+Cura', bom: true },
  { id: 'for', nome: 'Força', bom: false },
  { id: 'agi', nome: 'Agilidade', bom: false },
] as const;

export function avaliarItem(tipo: string, atributos: string[]): { veredito: 'sim' | 'talvez' | 'nao'; texto: string } {
  const t = TIPOS_ITEM.find((x) => x.id === tipo);
  if (!t) return { veredito: 'talvez', texto: 'Escolha o tipo do item.' };
  if (!t.usa) return { veredito: 'nao', texto: `Sacerdote não consegue usar ${t.nome.toLowerCase()}. Venda ou guarde para outro personagem.` };
  const bons = ATRIBUTOS.filter((a) => a.bom && atributos.includes(a.id)).map((a) => a.nome);
  const ruins = ATRIBUTOS.filter((a) => !a.bom && atributos.includes(a.id)).map((a) => a.nome);
  if (bons.length) {
    return {
      veredito: 'sim',
      texto: `Serve! ${bons.join(', ')} ${bons.length > 1 ? 'são ótimos' : 'é ótimo'} para Sacerdote. Compare com o que está usando: equipe se tiver mais desses atributos.${
        ruins.length ? ` (${ruins.join(' e ')} não ajudam você.)` : ''
      }`,
    };
  }
  if (ruins.length) {
    return { veredito: 'talvez', texto: `Você pode usar, mas ${ruins.join(' e ')} não ajudam Sacerdote. Só vale se for muito melhor na armadura do que o atual.` };
  }
  return { veredito: 'talvez', texto: 'Sem atributos: só vale se for melhor que o seu atual (mais armadura ou mais dano, no caso da varinha).' };
}
