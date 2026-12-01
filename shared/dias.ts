// Datas no horário do PC (o dia de jogo é o dia que o Rafa vê no relógio, não o de Londres).

const dois = (n: number) => String(n).padStart(2, '0');

/** AAAA-MM-DD no horário local */
export function diaLocal(d: Date): string {
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

/** Date ao meio-dia local do dia AAAA-MM-DD (evita pular de dia por causa de fuso) */
export function dataDoDia(dia: string): Date {
  const [a, m, d] = dia.split('-').map(Number);
  return new Date(a, m - 1, d, 12);
}

/** Segunda-feira da semana do dia (AAAA-MM-DD) */
export function inicioDaSemana(dia: string): string {
  const d = dataDoDia(dia);
  const recuo = (d.getDay() + 6) % 7; // segunda = 0
  d.setDate(d.getDate() - recuo);
  return diaLocal(d);
}

/** AAAA-MM do dia */
export function mesDoDia(dia: string): string {
  return dia.slice(0, 7);
}

/** Dias entre duas datas AAAA-MM-DD (b - a) */
export function diasEntre(a: string, b: string): number {
  return Math.round((dataDoDia(b).getTime() - dataDoDia(a).getTime()) / 86_400_000);
}
