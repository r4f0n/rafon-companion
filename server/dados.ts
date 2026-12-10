// Carrega os dados do jogo (quests, zonas, cadeias, tabela de XP) da pasta data/.
import fs from 'node:fs';
import path from 'node:path';
import type {
  Cadeia,
  DadosCoach,
  DadosConsumiveis,
  DadosJogo,
  DadosMagias,
  DadosTalentos,
  GuiaRegiao,
  Mundo,
  Quest,
  ServicosCidades,
  TabelaXp,
  Zona,
} from '../shared/types';

export function pastaRaiz(): string {
  return process.env.RAFON_RAIZ ?? process.cwd();
}

const lerJson = <T>(caminho: string): T => JSON.parse(fs.readFileSync(caminho, 'utf8')) as T;

interface ZonaInfo {
  nomePt: string;
  nomeEn: string;
  niveis: [number, number];
  descricao: string;
}

export function carregarDadosJogo(): DadosJogo {
  const pastaData = path.join(pastaRaiz(), 'data');
  const pastaMeta = path.join(pastaData, 'meta');
  const pastaQuests = path.join(pastaData, 'quests');

  const mundo = lerJson<Mundo>(path.join(pastaMeta, 'mundo.json'));
  const zonas: Zona[] = [...mundo.zonas];
  const cadeias: Cadeia[] = [...mundo.cadeias];

  // Cadeias e info de zona vindas dos arquivos cadeias-<zona>.json
  for (const nome of fs.readdirSync(pastaMeta).filter((n) => /^cadeias-.+\.json$/.test(n))) {
    const zonaId = nome.replace(/^cadeias-/, '').replace(/\.json$/, '');
    const lista = lerJson<Array<Record<string, unknown>>>(path.join(pastaMeta, nome));
    for (const item of lista) {
      if (typeof item.id === 'string') {
        if (!cadeias.some((c) => c.id === item.id)) cadeias.push(item as unknown as Cadeia);
      } else if (item.zonaInfo && !zonas.some((z) => z.id === zonaId)) {
        const info = item.zonaInfo as ZonaInfo;
        zonas.push({ id: zonaId, regiao: 'reinos-do-leste', ordem: 99, ...info });
      }
    }
  }

  const quests: Quest[] = [];
  for (const nome of fs.readdirSync(pastaQuests).filter((n) => n.endsWith('.json')).sort()) {
    quests.push(...lerJson<Quest[]>(path.join(pastaQuests, nome)));
  }

  const xp = lerJson<TabelaXp>(path.join(pastaMeta, 'xp-cata.json'));

  return {
    versaoJogo: xp.versaoJogo,
    mundo: { regioes: mundo.regioes, zonas: zonas.sort((a, b) => a.ordem - b.ordem), cadeias },
    quests,
    xp,
    coach: carregarDadosCoach(pastaMeta),
    servicos: fs.existsSync(path.join(pastaMeta, 'servicos-cidades.json'))
      ? lerJson<ServicosCidades>(path.join(pastaMeta, 'servicos-cidades.json'))
      : null,
    consumiveis: fs.existsSync(path.join(pastaMeta, 'consumiveis.json')) ? lerJson<DadosConsumiveis>(path.join(pastaMeta, 'consumiveis.json')) : null,
  };
}

function carregarDadosCoach(pastaMeta: string): DadosCoach | null {
  const arquivos = {
    magias: path.join(pastaMeta, 'sacerdote-magias.json'),
    talentos: path.join(pastaMeta, 'sacerdote-talentos.json'),
    guia: path.join(pastaMeta, 'guia-regiao.json'),
  };
  if (!Object.values(arquivos).every((a) => fs.existsSync(a))) return null;
  return {
    magias: lerJson<DadosMagias>(arquivos.magias),
    talentos: lerJson<DadosTalentos>(arquivos.talentos),
    guia: lerJson<GuiaRegiao>(arquivos.guia),
    magiasBruxo: fs.existsSync(path.join(pastaMeta, 'bruxo-magias.json')) ? lerJson<DadosMagias>(path.join(pastaMeta, 'bruxo-magias.json')) : null,
  };
}
