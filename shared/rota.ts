// Rota principal: as quests marcadas como principais + tudo o que elas exigem antes
// (pré-requisitos, mesmo que estejam numa cadeia secundária). É o caminho que
// leva de uma zona à outra. Usado pelo mapa, pelo próximo passo e pelo addon.
import type { Quest } from './types';

/**
 * Lista da rota na ordem de fazer: nível → zona (ordem do mundo) → campo `ordem`,
 * sempre colocando os pré-requisitos antes da quest que depende deles.
 */
export function ordemDaRota(quests: Quest[], ordemZona: Map<string, number>): Quest[] {
  const porId = new Map(quests.map((q) => [q.id, q]));
  const naRota = new Set<string>();
  const marcar = (q: Quest) => {
    if (naRota.has(q.id)) return;
    naRota.add(q.id);
    for (const pre of q.preRequisitos) {
      const qp = porId.get(pre);
      if (qp) marcar(qp);
    }
  };
  quests.filter((q) => q.principal).forEach(marcar);

  const chave = (q: Quest) => q.nivel * 1e6 + (ordemZona.get(q.zona) ?? 99) * 1000 + q.ordem;
  const candidatas = quests.filter((q) => naRota.has(q.id)).sort((a, b) => chave(a) - chave(b));
  const saida: Quest[] = [];
  const feito = new Set<string>();
  const emitir = (q: Quest, visitando: Set<string>) => {
    if (feito.has(q.id) || visitando.has(q.id)) return; // proteção contra ciclo
    visitando.add(q.id);
    const pres = q.preRequisitos
      .map((id) => porId.get(id))
      .filter((x): x is Quest => !!x && naRota.has(x.id))
      .sort((a, b) => chave(a) - chave(b));
    for (const pre of pres) emitir(pre, visitando);
    feito.add(q.id);
    saida.push(q);
  };
  for (const q of candidatas) emitir(q, new Set());
  return saida;
}

/** id da quest → número do passo na rota (1, 2, 3...). Quem não está na rota não aparece. */
export function passosDaRota(quests: Quest[], ordemZona: Map<string, number>): Map<string, number> {
  return new Map(ordemDaRota(quests, ordemZona).map((q, i) => [q.id, i + 1]));
}
