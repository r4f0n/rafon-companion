// Confere os dados das quests antes de montar o app.
// Erros (❌) param o build. Avisos (⚠️) só aparecem na tela.
import { carregarDadosJogo } from '../server/dados';
import type { Quest } from '../shared/types';

const TIPOS = new Set(['matar', 'coletar', 'falar', 'explorar', 'masmorra', 'usar']);
const erros: string[] = [];
const avisos: string[] = [];

const dados = carregarDadosJogo();
const ids = new Map<string, Quest>();
const zonas = new Set(dados.mundo.zonas.map((z) => z.id));
const cadeias = new Map(dados.mundo.cadeias.map((c) => [c.id, c]));

for (const q of dados.quests) {
  const ref = `${q.id} (${q.nomePt ?? '?'})`;
  if (!/^q\d+$/.test(q.id)) erros.push(`${ref}: id deve ser "q" + número do Wowhead`);
  if (ids.has(q.id)) erros.push(`${ref}: id repetido`);
  ids.set(q.id, q);
  for (const campo of ['nomePt', 'nomeEn', 'objetivo', 'oQueFazer'] as const) {
    if (!q[campo] || typeof q[campo] !== 'string') erros.push(`${ref}: falta "${campo}"`);
  }
  if (!Number.isInteger(q.nivel)) erros.push(`${ref}: nível inválido`);
  if (!zonas.has(q.zona)) erros.push(`${ref}: zona "${q.zona}" não existe em data/meta`);
  const cadeia = cadeias.get(q.cadeia);
  if (!cadeia) erros.push(`${ref}: cadeia "${q.cadeia}" não existe em data/meta`);
  if (!TIPOS.has(q.tipo)) erros.push(`${ref}: tipo "${q.tipo}" inválido`);
  if (!q.quemDa?.nome || !q.quemRecebe?.nome) erros.push(`${ref}: falta quem dá / quem recebe`);
  if (!Array.isArray(q.preRequisitos) || !Array.isArray(q.proximas)) erros.push(`${ref}: preRequisitos/proximas devem ser listas`);
  if (!Array.isArray(q.fonte) || q.fonte.length === 0) erros.push(`${ref}: sem fonte`);
  if (typeof q.verificado !== 'boolean') erros.push(`${ref}: falta "verificado"`);
  if (!q.recompensas || !Array.isArray(q.recompensas.itens)) erros.push(`${ref}: recompensas inválidas`);
  if (q.classe && q.classe !== 'sacerdote') avisos.push(`${ref}: quest de outra classe (${q.classe})`);
}

for (const q of dados.quests) {
  for (const id of [...(q.preRequisitos ?? []), ...(q.proximas ?? [])]) {
    if (!ids.has(id)) avisos.push(`${q.id} (${q.nomePt}): aponta para ${id}, que não está nos dados (fora do trecho atual?)`);
  }
}

const xpNiveis = Object.keys(dados.xp.xpParaProximo ?? {}).length;
if (xpNiveis < 20) erros.push(`Tabela de XP incompleta (${xpNiveis} níveis)`);

const naoVerificadas = dados.quests.filter((q) => !q.verificado).length;
console.log(`\nDados: ${dados.quests.length} quests, ${zonas.size} zonas, ${cadeias.size} cadeias, XP para ${xpNiveis} níveis.`);
console.log(`Quests não verificadas (aparecem com ⚠️): ${naoVerificadas}`);
if (avisos.length) console.log(`\n⚠️  ${avisos.length} avisos:\n  ` + avisos.slice(0, 40).join('\n  ') + (avisos.length > 40 ? '\n  ...' : ''));
if (erros.length) {
  console.error(`\n❌ ${erros.length} erros:\n  ` + erros.join('\n  '));
  process.exit(1);
}
console.log('\n✅ Dados OK\n');
