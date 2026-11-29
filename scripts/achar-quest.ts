// Acha quests pelo nome (PT-BR ou inglês) no Wowhead Classic e diz se já estão no mapa.
// Uso: npm run achar -- "Caça ao rato" "Uma tarefa do Montanhista Lançatroz"
import { carregarDadosJogo } from '../server/dados';

const nomes = process.argv.slice(2);
if (!nomes.length) {
  console.log('Uso: npm run achar -- "Nome da quest" ["Outra quest" ...]');
  process.exit(0);
}

const dados = carregarDadosJogo();

for (const nome of nomes) {
  const r = await fetch(`https://www.wowhead.com/classic/pt/search/suggestions-template?q=${encodeURIComponent(nome)}`);
  const json = (await r.json()) as { results?: { type: number; id: number; name: string }[] };
  const quests = (json.results ?? []).filter((x) => x.type === 5).slice(0, 5);
  if (!quests.length) {
    console.log(`\n❓ "${nome}": nada encontrado no Wowhead Classic`);
    continue;
  }
  console.log(`\n🔎 "${nome}"`);
  for (const q of quests) {
    const tt = (await (await fetch(`https://nether.wowhead.com/classic/pt/tooltip/quest/${q.id}`)).json()) as { tooltip?: string };
    const objetivo = (tt.tooltip ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(q.name.length).trim();
    const noMapa = dados.quests.find((x) => x.id === `q${q.id}`);
    const onde = noMapa ? `✅ já no mapa (${noMapa.zona})` : '➕ fora do mapa';
    console.log(`  q${q.id} · ${q.name} · ${onde}\n     ${objetivo.slice(0, 140)}`);
  }
}
