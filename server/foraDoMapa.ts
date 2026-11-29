// Fase G: quests que o jogo conhece (concluídas ou no diário) e o mapa ainda não tem.
// Os nomes PT-BR vêm da API pública de tooltip do Wowhead Classic, SÓ quando o usuário pede,
// e ficam guardados em %APPDATA%\RafonCompanion\cache-quests.json.
import fs from 'node:fs';
import path from 'node:path';
import type { EstadoSalvo } from '../shared/types';
import { pastaDoUsuario } from './armazenamento';

export interface QuestForaDoMapa {
  id: number;
  nome: string | null;
  objetivo: string | null;
  nivel: number | null;
  origem: 'diario' | 'concluida';
  /** Buscada no Wowhead e sem página: quest interna do WoW Forever (marcador invisível) */
  semPagina?: boolean;
}

interface Cache {
  [id: string]: { nome: string; objetivo: string } | null;
}

const arquivoCache = () => path.join(pastaDoUsuario(), 'cache-quests.json');

function lerCache(): Cache {
  try {
    return JSON.parse(fs.readFileSync(arquivoCache(), 'utf8')) as Cache;
  } catch {
    return {};
  }
}

export function listarForaDoMapa(estado: EstadoSalvo, idsNoMapa: Set<number>): QuestForaDoMapa[] {
  const p = estado.personagens[estado.personagemAtivo];
  const j = p?.jogo;
  if (!j) return [];
  const cache = lerCache();
  const lista: QuestForaDoMapa[] = [];
  const vistos = new Set<number>();
  // diário primeiro: é o que você está fazendo agora
  for (const d of j.diario) {
    if (idsNoMapa.has(d.id) || !d.id) continue;
    vistos.add(d.id);
    lista.push({ id: d.id, nome: d.titulo, objetivo: cache[d.id]?.objetivo ?? null, nivel: d.nivel, origem: 'diario' });
  }
  for (const id of j.concluidasForaDoMapa) {
    if (vistos.has(id)) continue;
    lista.push({ id, nome: cache[id]?.nome ?? null, objetivo: cache[id]?.objetivo ?? null, nivel: null, origem: 'concluida', semPagina: String(id) in cache && cache[id] === null });
  }
  return lista;
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Busca nomes que faltam (no máximo 'limite' por vez) e guarda no cache */
export async function buscarNomes(ids: number[], limite = 40): Promise<number> {
  const cache = lerCache();
  const faltam = ids.filter((id) => !(String(id) in cache)).slice(0, limite);
  for (const id of faltam) {
    try {
      const r = await fetch(`https://nether.wowhead.com/classic/pt/tooltip/quest/${id}`);
      if (r.status === 404) {
        cache[id] = null;
      } else if (r.ok) {
        const json = (await r.json()) as { name?: string; tooltip?: string };
        const texto = (json.tooltip ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        cache[id] = json.name ? { nome: json.name, objetivo: texto.slice(json.name.length).trim().slice(0, 200) } : null;
      }
    } catch {
      break; // sem internet: para e tenta depois
    }
    await espera(150);
  }
  fs.mkdirSync(pastaDoUsuario(), { recursive: true });
  fs.writeFileSync(arquivoCache(), JSON.stringify(cache, null, 2), 'utf8');
  return faltam.length;
}

/** Texto pronto para pedir ao Claude o próximo trecho do mapa */
export function pedidoProximoTrecho(lista: QuestForaDoMapa[], nivel: number): string {
  const linhas = lista
    .filter((q) => !q.semPagina)
    .slice(0, 60)
    .map((q) => `- q${q.id}${q.nome ? ` "${q.nome}"` : ''}${q.nivel ? ` [${q.nivel}]` : ''}${q.origem === 'diario' ? ' (no diário agora)' : ' (já concluída)'}`);
  return [
    'Projeto Rafon Companion (C:\\dev\\rafon bruxo - wow forever). Leia CLAUDE.md e docs/DADOS.md.',
    `Monte o próximo trecho do mapa (conteúdo Classic, Wowhead Classic PT-BR, com fonte e verificado/naoVerificado como sempre). Personagem no nível ${nivel}.`,
    'Quests que o jogo conhece e o mapa ainda não tem (priorize as do diário e descubra as zonas delas):',
    ...linhas,
    lista.length > 60 ? `... e mais ${lista.length - 60}.` : '',
    'Depois: npm run conferir:wowhead -- <zona>, npm run validar:dados, testar e commit.',
  ]
    .filter(Boolean)
    .join('\n');
}
