// Lista de compras do leilão: para cada tipo de consumível, a melhor versão que o personagem
// já pode usar, quantas levar e quantas já tem na bolsa (lida pelo addon).
import type { AbaConsumiveis, DadosConsumiveis, ItemConsumivel, LinhaConsumivel, Personagem } from '../../shared/types';
import { classeDe } from './quests';

export interface LinhaCompra {
  linha: LinhaConsumivel;
  /** Melhor versão que já dá para usar (null = ainda não dá: falta nível ou profissão) */
  recomendado: ItemConsumivel | null;
  /** Próxima versão mais forte, para avisar quando muda */
  proximo: ItemConsumivel | null;
  /** Quantos do recomendado tem na bolsa */
  tenho: number;
  /** Quantos faltam para chegar em "levar" */
  faltam: number;
  /** Versões mais fracas da mesma linha que estão na bolsa (gastar primeiro) */
  antigos: { item: ItemConsumivel; qtd: number }[];
}

export interface AbaCompra {
  aba: AbaConsumiveis;
  linhas: LinhaCompra[];
  /** Quantas linhas ainda têm item faltando */
  pendentes: number;
}

export interface ListaCompras {
  abas: AbaCompra[];
  /** false = o addon ainda não anotou a bolsa (contagem desconhecida) */
  temBolsa: boolean;
  /** Pontos em Primeiros Socorros (null = não aprendeu ou o addon não anotou) */
  primeirosSocorros: number | null;
}

/** Pontos de Primeiros Socorros lidos do jogo */
export function pontosPrimeirosSocorros(p: Personagem): number | null {
  const prof = p.jogo?.profissoes?.find((x) => x.nome.toLowerCase().startsWith('primeiros socorros'));
  return prof ? prof.nivel : null;
}

const podeUsar = (i: ItemConsumivel, nivel: number, socorros: number | null) =>
  i.primeirosSocorros !== undefined ? socorros !== null && socorros >= i.primeirosSocorros : i.nivel <= nivel;

export function listaDeCompras(dados: DadosConsumiveis, p: Personagem): ListaCompras {
  const classe = classeDe(p);
  const socorros = pontosPrimeirosSocorros(p);
  const itensBolsa = p.jogo?.bolsas?.itens;
  const naBolsa = new Map<number, number>();
  for (const i of itensBolsa ?? []) naBolsa.set(i.id, (naBolsa.get(i.id) ?? 0) + i.qtd);

  const abas = dados.abas.map((aba): AbaCompra => {
    const linhas = aba.linhas
      .filter((l) => !l.classes || l.classes.includes(classe))
      .map((linha): LinhaCompra => {
        const usaveis = linha.itens.filter((i) => podeUsar(i, p.nivel, socorros));
        const recomendado = usaveis.at(-1) ?? null;
        const proximo = linha.itens[recomendado ? linha.itens.indexOf(recomendado) + 1 : 0] ?? null;
        const tenho = recomendado ? (naBolsa.get(recomendado.id) ?? 0) : 0;
        const antigos = linha.itens
          .filter((i) => i !== recomendado && naBolsa.has(i.id))
          .map((item) => ({ item, qtd: naBolsa.get(item.id)! }));
        return { linha, recomendado, proximo, tenho, faltam: recomendado ? Math.max(0, linha.levar - tenho) : 0, antigos };
      });
    return { aba, linhas, pendentes: linhas.filter((l) => l.faltam > 0).length };
  });
  return { abas: abas.filter((a) => a.linhas.length > 0), temBolsa: itensBolsa !== undefined, primeirosSocorros: socorros };
}
