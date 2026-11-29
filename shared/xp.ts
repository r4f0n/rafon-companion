import type { Personagem, TabelaXp } from './types';

export const NIVEL_MAXIMO = 85;

export function xpParaProximo(tabela: TabelaXp, nivel: number): number {
  if (nivel >= NIVEL_MAXIMO) return 0;
  return tabela.xpParaProximo[String(nivel)] ?? 0;
}

/**
 * Soma (ou subtrai, se negativo) XP ao personagem, subindo ou descendo de nível.
 * Retorna quantos níveis mudaram (positivo = subiu).
 */
export function aplicarXp(p: Personagem, tabela: TabelaXp, delta: number): number {
  const nivelAntes = p.nivel;
  let xp = p.xpAtual + delta;
  let nivel = p.nivel;

  while (xp < 0 && nivel > 1) {
    nivel -= 1;
    xp += xpParaProximo(tabela, nivel);
  }
  if (xp < 0) xp = 0;

  while (nivel < NIVEL_MAXIMO) {
    const precisa = xpParaProximo(tabela, nivel);
    if (precisa <= 0 || xp < precisa) break;
    xp -= precisa;
    nivel += 1;
  }
  if (nivel >= NIVEL_MAXIMO) xp = 0;

  p.nivel = nivel;
  p.xpAtual = xp;
  return nivel - nivelAntes;
}
