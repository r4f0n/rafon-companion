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
  if (q.classe && !['sacerdote', 'bruxo'].includes(q.classe)) avisos.push(`${ref}: quest de outra classe (${q.classe})`);
}

for (const q of dados.quests) {
  for (const id of [...(q.preRequisitos ?? []), ...(q.proximas ?? [])]) {
    if (!ids.has(id)) avisos.push(`${q.id} (${q.nomePt}): aponta para ${id}, que não está nos dados (fora do trecho atual?)`);
  }
}

// ---------- Dados do Coach ----------
if (!dados.coach) {
  avisos.push('Dados do Coach ausentes (sacerdote-magias.json, sacerdote-talentos.json ou guia-regiao.json)');
} else {
  const { magias, talentos, guia } = dados.coach;
  for (const m of [...magias.magias, ...(dados.coach.magiasBruxo?.magias ?? [])]) {
    if (!m.nomePt || !Number.isInteger(m.nivel)) erros.push(`Magia inválida: ${JSON.stringify(m).slice(0, 80)}`);
    if (!m.fonte?.length) erros.push(`Magia sem fonte: ${m.nomePt}`);
  }
  if (!dados.coach.magiasBruxo) avisos.push('Magias de Bruxo ausentes (data/meta/bruxo-magias.json)');
  const idsTalento = new Set(talentos.talentos.map((t) => t.id));
  talentos.buildSolo.forEach((ps, i) => {
    if (!idsTalento.has(ps.talentoId)) erros.push(`Build solo, passo ${i + 1}: talento "${ps.talentoId}" não existe`);
  });
  const contagem = new Map<string, number>();
  for (const ps of talentos.buildSolo) {
    const n = (contagem.get(ps.talentoId) ?? 0) + 1;
    contagem.set(ps.talentoId, n);
    const max = talentos.talentos.find((t) => t.id === ps.talentoId)?.maxPontos ?? 0;
    if (n > max) erros.push(`Build solo: "${ps.talentoId}" passou do máximo (${max})`);
  }
  for (const lista of [guia.pontosDeVoo, guia.estalagens]) {
    const vistos = new Set<string>();
    for (const x of lista) {
      if (vistos.has(x.id)) erros.push(`Guia: id repetido ${x.id}`);
      vistos.add(x.id);
      if (x.zonaId && !zonas.has(x.zonaId)) erros.push(`Guia: ${x.id} aponta para zona "${x.zonaId}" que não existe`);
    }
  }
  console.log(`Coach: ${magias.magias.length} magias de Sacerdote, ${dados.coach.magiasBruxo?.magias.length ?? 0} de Bruxo, ${talentos.talentos.length} talentos, build de ${talentos.buildSolo.length} pontos, ${guia.pontosDeVoo.length} voos, ${guia.estalagens.length} estalagens.`);
}

// ---------- Serviços das cidades (pinos do mapa no addon) ----------
if (dados.servicos) {
  const vistos = new Set<string>();
  for (const s of dados.servicos.servicos) {
    const ref = `Serviço ${s.id}`;
    if (vistos.has(s.id)) erros.push(`${ref}: id repetido`);
    vistos.add(s.id);
    if (!s.titulo || !s.descricao || !s.npcs?.length) erros.push(`${ref}: falta título, descrição ou NPC`);
    if (!Number.isInteger(s.uiMapId)) erros.push(`${ref}: sem uiMapId`);
    const [x, y] = s.coords ?? [];
    if (!(x >= 0 && x <= 100 && y >= 0 && y <= 100)) erros.push(`${ref}: coordenadas fora do mapa`);
    if (!Array.isArray(s.fonte) || s.fonte.length === 0) erros.push(`${ref}: sem fonte`);
    if (typeof s.verificado !== 'boolean') erros.push(`${ref}: falta "verificado"`);
    if (!s.verificado && !s.naoVerificado?.length) erros.push(`${ref}: não verificado sem dizer o quê (naoVerificado)`);
    // O mapa de Ventobravo do WoW Forever é diferente do Classic: as coordenadas têm que vir da seção Forever
    if (s.zonaId === 'ventobravo' && !s.manual && !s.fonte?.some((f) => f.includes('/forever/'))) erros.push(`${ref}: Ventobravo precisa de coordenada do Wowhead Forever`);
  }
  console.log(`Serviços das cidades: ${dados.servicos.servicos.length} pinos em ${dados.servicos.zonas.length} zonas.`);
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
