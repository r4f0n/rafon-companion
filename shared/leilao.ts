// Regra "Vale leiloar?" (pedido do Rafa, 04/12/2026):
// vale leiloar se leilão > vendedor + 5% de taxa + depósito; senão, vende no vendedor.
// Considera vender o monte inteiro num leilão só.
import type { AnaliseLeilao, ItemMochila } from './types';

/** Taxa do leilão sobre a venda (Auctionator usa 0.95; wiki: 5%) */
export const TAXA_LEILAO = 0.05;
/**
 * ⚠️ Depósito NÃO confirmado no WoW Forever: Warcraft Wiki (página marcada como desatualizada)
 * diz 15% do preço de vendedor no leilão mais curto (12 h), mínimo de 1 prata.
 */
export const DEPOSITO_PORCENTO = 0.15;
export const DEPOSITO_MINIMO = 100; // 1 prata, em cobre

export function depositoEstimado(item: Pick<ItemMochila, 'venda' | 'qtd'>): number {
  return Math.max(DEPOSITO_MINIMO, Math.round(item.venda * item.qtd * DEPOSITO_PORCENTO));
}

export function analisarItem(item: ItemMochila, leilaoUnidade: number, leilaoVistoEm: string | null): AnaliseLeilao {
  const totalLeilao = leilaoUnidade * item.qtd;
  const taxa = Math.round(totalLeilao * TAXA_LEILAO);
  const deposito = depositoEstimado(item);
  const liquido = totalLeilao - taxa - deposito;
  const totalVendedor = item.venda * item.qtd;
  const leiloar = liquido > totalVendedor;
  return {
    item,
    leilaoUnidade,
    leilaoVistoEm,
    totalLeilao,
    taxa,
    deposito,
    liquido,
    totalVendedor,
    dica: leiloar ? 'leiloar' : 'vendedor',
    diferenca: Math.abs(liquido - totalVendedor),
  };
}

/** Mais de 3 dias desde a última varredura */
export const varreduraVelha = (iso: string | null, agora = Date.now()) => !iso || agora - new Date(iso).getTime() > 3 * 86400000;
