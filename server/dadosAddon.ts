// Gera RafonCompanion_Dados.lua: os dados conferidos do app (quests, magias, build,
// estalagens, voos) num arquivo Lua que o addon carrega dentro do jogo.
// Só dados do projeto, nada inventado: o que não foi verificado vai marcado (v = false).
import type { DadosJogo, LocalNpc, Quest } from '../shared/types';
import { passosDaRota } from '../shared/rota';
import { lerSavedVariables } from './luaSavedVariables';

/** uiMapID do Classic para cada zona (C_Map). Usado pela seta e pelos marcadores. */
export const MAPAS: Record<string, number> = {
  'Dun Morogh': 1426,
  'Vale Cristalgida': 1426,
  Altaforja: 1455,
  'Loch Modan': 1432,
  Pantanal: 1437,
  Ventobravo: 1453,
  'Floresta de Elwynn': 1429,
};

// ---------- Serialização Lua ----------
function luaTexto(s: string): string {
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n')}"`;
}

type ValorLua = string | number | boolean | null | undefined | ValorLua[] | { [k: string]: ValorLua };

function luaValor(v: ValorLua, nivel = 1): string {
  if (v === null || v === undefined) return 'nil';
  if (typeof v === 'string') return luaTexto(v);
  if (typeof v === 'number') return Number.isFinite(v) ? String(Math.round(v * 100) / 100) : 'nil';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  const recuo = '\t'.repeat(nivel);
  if (Array.isArray(v)) {
    if (!v.length) return '{}';
    return `{\n${v.map((x) => `${recuo}${luaValor(x, nivel + 1)},`).join('\n')}\n${'\t'.repeat(nivel - 1)}}`;
  }
  const chaves = Object.entries(v).filter(([, x]) => x !== undefined && x !== null);
  if (!chaves.length) return '{}';
  return `{\n${chaves
    .map(([k, x]) => `${recuo}${/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) ? k : `[${/^\d+$/.test(k) ? k : luaTexto(k)}]`} = ${luaValor(x, nivel + 1)},`)
    .join('\n')}\n${'\t'.repeat(nivel - 1)}}`;
}

// ---------- Montagem ----------
const local = (l: LocalNpc) => ({
  n: l.nome,
  zn: l.zona,
  m: MAPAS[l.zona] ?? null,
  x: l.coords?.[0] ?? null,
  y: l.coords?.[1] ?? null,
  l: l.local ?? null,
});

const servePara = (q: Quest) => (!q.classe || q.classe === 'sacerdote') && (!q.raca || q.raca === 'gnomo');
const wid = (q: Quest) => q.wowheadId ?? Number(q.id.slice(1));
const idsParaNumeros = (ids: string[]) => ids.map((i) => Number(i.slice(1))).filter((n) => Number.isFinite(n));

export function montarDadosAddon(dados: DadosJogo) {
  const ordemZona = new Map(dados.mundo.zonas.map((z) => [z.id, z.ordem]));
  const quests: Record<string, ValorLua> = {};
  const serve = dados.quests.filter(servePara);
  // Rota principal: principais + o que elas exigem antes, numerada (shared/rota.ts)
  const rota = passosDaRota(serve, ordemZona);
  for (const q of serve) {
    const melhor = q.recompensas.itens.find((i) => i.bomParaSacerdote);
    quests[String(wid(q))] = {
      n: q.nomePt,
      nv: q.nivel,
      min: q.nivelMin,
      z: q.zona,
      oz: ordemZona.get(q.zona) ?? 99,
      o: q.ordem,
      // p = faz parte da rota principal; r = número do passo na rota
      p: rota.has(q.id),
      r: rota.get(q.id) ?? null,
      t: q.tipo,
      ob: q.objetivo,
      // "Como fazer" e "Cuidado" para o painel (sem referências internas como "(q416)")
      qf: q.oQueFazer.replace(/\s*\(q\d+\)/g, ''),
      cu: q.cuidado ? q.cuidado.replace(/\s*\(q\d+\)/g, '') : null,
      da: local(q.quemDa),
      rc: local(q.quemRecebe),
      pre: idsParaNumeros(q.preRequisitos),
      prox: idsParaNumeros(q.proximas),
      xp: q.xp,
      item: melhor ? melhor.nome : null,
      // Recompensa completa para o painel: dinheiro, se é "escolha 1" e todos os itens
      din: q.recompensas.dinheiro ?? null,
      esc: q.recompensas.escolha,
      rw: q.recompensas.itens.map((i) => ({ n: i.nome, t: i.tipo, b: i.bomParaSacerdote })),
      v: q.verificado,
      // quest só de uma classe (o addon de outra classe ignora)
      cl: q.classe === 'sacerdote' ? 'PRIEST' : null,
    };
  }
  const coach = dados.coach;
  return {
    versao: new Date().toISOString().slice(0, 16).replace('T', ' '),
    // Magias, build, treinadores e itens "bons" são de Sacerdote: em outra classe o addon desliga essas partes
    classe: 'PRIEST',
    mapas: MAPAS,
    zonas: dados.mundo.zonas.map((z) => ({ id: z.id, n: z.nomePt, o: z.ordem })),
    quests,
    magias: (coach?.magias.magias ?? [])
      .filter((m) => !m.naoTreinador)
      .map((m) => ({ nv: m.nivel, n: m.nomePt, g: m.grau, id: m.spellId, e: m.essencial, v: m.verificado })),
    build: (coach?.talentos.buildSolo ?? []).map((ps) => {
      const t = coach?.talentos.talentos.find((x) => x.id === ps.talentoId);
      return {
        nv: ps.nivel,
        t: t?.nomePt ?? ps.talentoId,
        p: ps.ponto,
        m: ps.motivo ?? null,
        // 1.30: nó do talento no jogo + árvore, linha e máximo (o addon acha o botão e confere os pontos de verdade)
        no: t?.no ?? null,
        a: t?.arvore ?? null,
        l: t?.linha ?? null,
        max: t?.maxPontos ?? null,
      };
    }),
    nivelPrimeiroTalento: coach?.talentos.nivelPrimeiroPonto ?? 10,
    estalagens: (coach?.guia.estalagens ?? []).map((e) => ({ id: e.id, n: e.nome, npc: local(e.npc), v: e.verificado })),
    voos: (coach?.guia.pontosDeVoo ?? []).map((v) => ({ id: v.id, n: v.nome, npc: local(v.npc), v: v.verificado })),
    treinadores: (coach?.magias.treinadores ?? []).map(local),
    // 1.32: serviços das cidades (leilão, banco, correio, treinadores...) para os pinos do mapa e /rafon ir
    servicos: (dados.servicos?.servicos ?? []).map((s) => ({
      c: s.categoria,
      g: s.grupo,
      t: s.titulo,
      d: s.descricao,
      n: s.npcs.join(', '),
      zn: s.cidade,
      m: s.uiMapId,
      x: s.coords[0],
      y: s.coords[1],
      v: s.verificado,
    })),
    // 1.45: consumíveis da aba Compras (id do item → linha) para o /rafon consumiveis e o nome no botão.
    // r = nome curto, c = cor, o = ordem na barra 6, nv = nível, ps = Primeiros Socorros, b = vai para a barra
    consumiveis: Object.fromEntries(
      (dados.consumiveis?.abas.flatMap((a) => a.linhas) ?? []).flatMap((l, ordem) =>
        l.itens.map((i) => [String(i.id), { l: l.id, r: l.rotulo, c: l.cor, o: ordem + 1, nv: i.nivel, ps: i.primeirosSocorros ?? null, b: l.naBarra !== false }]),
      ),
    ),
  };
}

/** "Nome = {...}" em Lua (usado também nos testes para simular o SavedVariables do WoW) */
export function paraLua(nome: string, valor: unknown): string {
  return `${nome} = ${luaValor(valor as ValorLua)}\n`;
}

/** Texto completo do arquivo RafonCompanion_Dados.lua, já conferido. */
export function gerarLuaDadosAddon(dados: DadosJogo): string {
  const conteudo = montarDadosAddon(dados) as unknown as ValorLua;
  const lua = `-- Gerado pelo app Bússola de Azeroth. NÃO edite: é refeito a cada "Instalar addon".\n-- Fonte: data/quests e data/meta do projeto (conferidos no Wowhead Classic).\nRafonCompanionDados = ${luaValor(conteudo)}\n`;
  // Autoconferência: se não der para ler de volta, não instala.
  const lido = lerSavedVariables(lua).RafonCompanionDados as Record<string, unknown> | undefined;
  if (!lido || typeof lido.quests !== 'object') throw new Error('Falha ao gerar os dados do addon (conferência).');
  return lua;
}
