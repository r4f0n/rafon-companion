// Tela Equipamento: nota de cada peça e análise do que vestir melhor.
// A nota é a MESMA régua do bonequinho do addon (RC.notaItem / RC.notaEquipamento em
// addon/RafonCompanion/Ajudas.lua). Com addon 1.44+ a nota já vem pronta do jogo;
// sem ela, o app calcula do mesmo jeito. É uma régua para comparar peças, não um número do jogo.
import type { EventoLinha, PecaEquipada, Personagem } from '../../shared/types';
import { classeDe } from './quests';

export type LadoSlot = 'esquerda' | 'direita' | 'baixo';

/** Lugares do boneco, na ordem da janela "C" do jogo (camisa e tabardo não contam) */
export const SLOTS_EQUIP: Record<LadoSlot, { slot: number; nome: string; icone: string }[]> = {
  esquerda: [
    { slot: 1, nome: 'Cabeça', icone: '🪖' },
    { slot: 2, nome: 'Pescoço', icone: '📿' },
    { slot: 3, nome: 'Ombros', icone: '🎽' },
    { slot: 15, nome: 'Costas', icone: '🧣' },
    { slot: 5, nome: 'Peito', icone: '👘' },
    { slot: 9, nome: 'Pulsos', icone: '⌚' },
  ],
  direita: [
    { slot: 10, nome: 'Mãos', icone: '🧤' },
    { slot: 6, nome: 'Cintura', icone: '🎗️' },
    { slot: 7, nome: 'Pernas', icone: '👖' },
    { slot: 8, nome: 'Pés', icone: '🥾' },
    { slot: 11, nome: 'Dedo 1', icone: '💍' },
    { slot: 12, nome: 'Dedo 2', icone: '💍' },
    { slot: 13, nome: 'Berloque 1', icone: '🔮' },
    { slot: 14, nome: 'Berloque 2', icone: '🔮' },
  ],
  baixo: [
    { slot: 16, nome: 'Mão principal', icone: '🗡️' },
    { slot: 17, nome: 'Mão secundária', icone: '📕' },
    { slot: 18, nome: 'Longo alcance', icone: '🪄' },
  ],
};

export const TODOS_SLOTS = [...SLOTS_EQUIP.esquerda, ...SLOTS_EQUIP.direita, ...SLOTS_EQUIP.baixo];

/** Lugares que contam mesmo vazios (colar, anéis e berloques só contam se estiver usando) */
const SEMPRE_CONTA = new Set([1, 3, 5, 6, 7, 8, 9, 10, 15, 16, 17, 18]);
const BONUS_QUALIDADE: Record<number, number> = { 0: -15, 1: 0, 2: 20, 3: 35, 4: 50, 5: 60 };

export const NOME_QUALIDADE: Record<number, string> = { 0: 'Ruim', 1: 'Comum', 2: 'Incomum', 3: 'Raro', 4: 'Épico', 5: 'Lendário' };
/** Cores de qualidade iguais às do jogo */
export const COR_QUALIDADE: Record<number, string> = { 0: '#9d9d9d', 1: '#ffffff', 2: '#1eff00', 3: '#0070dd', 4: '#a335ee', 5: '#ff8000' };

/** Cor da nota, igual ao bonequinho: verde ≥ 65, amarelo ≥ 35, vermelho abaixo */
export function corDaNota(n: number): 'verde' | 'amarelo' | 'vermelho' {
  if (n >= 65) return 'verde';
  if (n >= 35) return 'amarelo';
  return 'vermelho';
}

const ehSacerdote = (p: Personagem) => classeDe(p) === 'sacerdote';
/** Classes que vivem de magia e só vestem tecido (as que o app conhece) */
const ehConjurador = (p: Personagem) => ['sacerdote', 'bruxo'].includes(classeDe(p));

/** Nota de 0 a 100 da peça para o nível do personagem */
export function notaPeca(e: PecaEquipada, nivel: number, sacerdote: boolean): number {
  if (typeof e.nota === 'number') return Math.max(0, Math.min(100, Math.round(e.nota)));
  const base = Math.min(1.2, e.nivelItem / (nivel + 3)) * 50;
  // Int/Esp/Vig de Sacerdote (o addon só soma isso para Sacerdote)
  const atrib = sacerdote ? Math.min(15, (e.int + e.esp + 0.6 * e.vig + 0.02 * e.armadura) * 1.5) : 0;
  const nota = Math.floor(base + (BONUS_QUALIDADE[e.qualidade] ?? 0) + atrib + 0.5);
  return Math.max(0, Math.min(100, nota));
}

export interface SlotAnalisado {
  slot: number;
  nome: string;
  icone: string;
  peca: PecaEquipada | null;
  nota: number;
  /** entra na nota geral? */
  conta: boolean;
  /** durabilidade em % (null = peça sem durabilidade ou addon antigo) */
  durPct: number | null;
}

export interface Dica {
  nivel: 'ruim' | 'atencao' | 'ok';
  icone: string;
  texto: string;
}

export interface AnaliseEquipamento {
  slots: SlotAnalisado[];
  geral: number;
  /** as piores peças (até 3) com nota abaixo de 65 */
  trocarPrimeiro: SlotAnalisado[];
  dicas: Dica[];
  totais: { int: number; esp: number; vig: number; armadura: number; pecas: number };
  porQualidade: { qualidade: number; qtd: number }[];
  /** addon antes da 1.44: sem tipo, durabilidade e ícone */
  addonAntigo: boolean;
}

export function analisarEquipamento(p: Personagem): AnaliseEquipamento | null {
  const equip = p.jogo?.equipamento;
  if (!equip) return null;
  const sac = ehSacerdote(p);
  const nivel = p.nivel;
  const porSlot = new Map(equip.map((e) => [e.slot, e]));
  const principal = porSlot.get(16);
  // Addon antigo não manda o tipo: cajado é sempre de 2 mãos no Classic
  const duasMaos = principal?.equip !== undefined ? principal.equip === 'INVTYPE_2HWEAPON' : /^cajado/i.test(principal?.nome ?? '');

  const slots: SlotAnalisado[] = TODOS_SLOTS.map(({ slot, nome, icone }) => {
    const peca = porSlot.get(slot) ?? null;
    const durPct = peca?.durMax && peca.durMax > 0 && typeof peca.durAtual === 'number' ? Math.round((peca.durAtual / peca.durMax) * 100) : null;
    return {
      slot,
      nome,
      icone,
      peca,
      nota: peca ? notaPeca(peca, nivel, sac) : 0,
      conta: (SEMPRE_CONTA.has(slot) || !!peca) && !(slot === 17 && duasMaos),
      durPct,
    };
  });

  const contam = slots.filter((s) => s.conta);
  const geral = contam.length ? Math.round(contam.reduce((t, s) => t + s.nota, 0) / contam.length) : 0;
  const trocarPrimeiro = contam
    .filter((s) => s.nota < 65)
    .sort((a, b) => a.nota - b.nota)
    .slice(0, 3);

  const dicas: Dica[] = [];
  const vazios = contam.filter((s) => !s.peca);
  if (vazios.length) {
    dicas.push({
      nivel: 'ruim',
      icone: '🕳️',
      texto: `${vazios.length === 1 ? 'Lugar vazio' : 'Lugares vazios'}: ${vazios.map((s) => s.nome).join(', ')}. Qualquer peça de tecido já ajuda.`,
    });
  }
  for (const s of slots) {
    const e = s.peca;
    if (!e) continue;
    if (e.nivelItem > 0 && e.nivelItem + 10 <= nivel) {
      dicas.push({ nivel: 'atencao', icone: '📉', texto: `${s.nome}: "${e.nome}" é de nível ${e.nivelItem} e você já é ${nivel}. Está bem abaixo do seu nível.` });
    }
    if (ehConjurador(p) && e.atributos) {
      const forca = e.atributos.ITEM_MOD_STRENGTH_SHORT ?? 0;
      const agi = e.atributos.ITEM_MOD_AGILITY_SHORT ?? 0;
      if ((forca > 0 || agi > 0) && e.int + e.esp === 0) {
        const quais = [forca > 0 ? 'Força' : '', agi > 0 ? 'Agilidade' : ''].filter(Boolean).join(' e ');
        dicas.push({ nivel: 'atencao', icone: '🔀', texto: `${s.nome}: "${e.nome}" dá ${quais}, que não ajuda quem usa magia. Procure Intelecto, Espírito ou Vigor.` });
      }
    }
    if (ehConjurador(p) && e.classe === 4 && e.subclasse !== undefined && [2, 3, 4].includes(e.subclasse)) {
      dicas.push({ nivel: 'atencao', icone: '🧵', texto: `${s.nome}: "${e.nome}" não é de tecido. ${p.classe} usa tecido.` });
    }
    if (s.durPct !== null && s.durPct <= 20) {
      dicas.push({ nivel: 'ruim', icone: '🔧', texto: `${s.nome}: "${e.nome}" está ${s.durPct <= 0 ? 'quebrada (não conta nada)' : `com ${s.durPct}% de durabilidade`}. Conserte no ferreiro.` });
    } else if (s.durPct !== null && s.durPct <= 50) {
      dicas.push({ nivel: 'atencao', icone: '🔧', texto: `${s.nome}: "${e.nome}" está com ${s.durPct}% de durabilidade. Conserte na próxima cidade.` });
    }
  }
  if (!dicas.length && geral >= 65) dicas.push({ nivel: 'ok', icone: '✅', texto: 'Equipamento bom para o seu nível. Continue de olho nas recompensas das quests.' });

  const totais = equip
    .filter((e) => e.slot !== 4 && e.slot !== 19)
    .reduce((t, e) => ({ int: t.int + e.int, esp: t.esp + e.esp, vig: t.vig + e.vig, armadura: t.armadura + e.armadura, pecas: t.pecas + 1 }), {
      int: 0,
      esp: 0,
      vig: 0,
      armadura: 0,
      pecas: 0,
    });
  const contagem = new Map<number, number>();
  for (const s of slots) if (s.peca) contagem.set(s.peca.qualidade, (contagem.get(s.peca.qualidade) ?? 0) + 1);
  const porQualidade = [...contagem.entries()].map(([qualidade, qtd]) => ({ qualidade, qtd })).sort((a, b) => b.qualidade - a.qualidade);

  return {
    slots,
    geral,
    trocarPrimeiro,
    dicas,
    totais,
    porQualidade,
    addonAntigo: equip.length > 0 && equip.every((e) => e.equip === undefined && e.nota === undefined),
  };
}

/** Peças trocadas (Linha do Tempo), da mais nova para a mais velha */
export function ultimasTrocas(p: Personagem, limite = 8): EventoLinha[] {
  return (p.linhaDoTempo?.eventos ?? [])
    .filter((e) => e.tipo === 'peca')
    .sort((a, b) => b.quando.localeCompare(a.quando))
    .slice(0, limite);
}

export const nomeDoSlot = (slot: number | undefined) => TODOS_SLOTS.find((s) => s.slot === slot)?.nome ?? 'Peça';
