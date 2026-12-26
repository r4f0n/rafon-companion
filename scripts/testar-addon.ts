// Testa o addon fora do jogo: roda os arquivos Lua (na ordem do .toc) no fengari,
// com uma imitação da API do WoW, dispara eventos e confere o resultado.
// Uso: npm run addon:testar
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { carregarDadosJogo } from '../server/dados';
import { gerarLuaDadosAddon, paraLua } from '../server/dadosAddon';
import { sincronizarComJogo, statusJogo } from '../server/jogo';
import { CONFIG_PADRAO, coachInicial } from '../server/armazenamento';
import type { EstadoSalvo } from '../shared/types';
import os from 'node:os';

const require = createRequire(import.meta.url);
const { lua, lauxlib, lualib, to_luastring } = require('fengari') as typeof import('fengari');

const raiz = process.cwd();
const pastaAddon = path.join(raiz, 'addon', 'RafonCompanion');
const L = lauxlib.luaL_newstate();
lualib.luaL_openlibs(L);

function rodar(codigo: string, nome: string) {
  const r = lauxlib.luaL_loadbuffer(L, to_luastring(codigo), null, to_luastring(nome));
  if (r !== lua.LUA_OK) throw new Error(`Erro de sintaxe em ${nome}: ${lua.lua_tojsstring(L, -1)}`);
  if (lua.lua_pcall(L, 0, 1, 0) !== lua.LUA_OK) throw new Error(`Erro ao rodar ${nome}: ${lua.lua_tojsstring(L, -1)}`);
  const v = lua.lua_isstring(L, -1) ? lua.lua_tojsstring(L, -1) : null;
  lua.lua_pop(L, 1);
  return v;
}

const JSON_LUA = `
function _json(v, d)
  d = d or 0
  if d > 12 then return "null" end
  local t = type(v)
  if t == "nil" then return "null" end
  if t == "boolean" or t == "number" then return tostring(v) end
  if t == "string" then return '"' .. v:gsub('\\\\', '\\\\\\\\'):gsub('"', '\\\\"'):gsub('\\n', '\\\\n') .. '"' end
  if t == "table" then
    local n = #v
    local partes = {}
    if n > 0 then
      for i = 1, n do partes[#partes + 1] = _json(v[i], d + 1) end
      return "[" .. table.concat(partes, ",") .. "]"
    end
    for k, x in pairs(v) do
      if type(x) ~= "function" and type(k) ~= "table" then partes[#partes + 1] = '"' .. tostring(k) .. '":' .. _json(x, d + 1) end
    end
    return "{" .. table.concat(partes, ",") .. "}"
  end
  return "null"
end`;

const falhas: string[] = [];
const ok = (cond: unknown, msg: string) => {
  if (cond) console.log(`  ✅ ${msg}`);
  else {
    console.log(`  ❌ ${msg}`);
    falhas.push(msg);
  }
};
const json = <T>(expr: string): T => JSON.parse(rodar(`return _json(${expr})`, 'consulta') ?? 'null') as T;

// 1) Ambiente falso + dados do app + arquivos do addon na ordem do .toc
rodar(fs.readFileSync(path.join(raiz, 'scripts', 'addon-teste', 'wow-falso.lua'), 'utf8'), 'wow-falso.lua');
rodar(JSON_LUA, 'json');
const toc = fs.readFileSync(path.join(pastaAddon, 'RafonCompanion.toc'), 'utf8');
const arquivos = toc
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'));
const dadosLua = gerarLuaDadosAddon(carregarDadosJogo());
for (const arq of arquivos) {
  const codigo = arq === 'RafonCompanion_Dados.lua' ? dadosLua : fs.readFileSync(path.join(pastaAddon, arq), 'utf8');
  // O WoW passa (nomeDoAddon, tabelaDoAddon) como "..." para cada arquivo
  if (codigo.includes(']=====]')) throw new Error(`${arq} contém ]=====]`);
  rodar(`_ADDON_NS = _ADDON_NS or {}\nlocal f = assert(load([=====[${codigo}]=====], "=${arq}"))\nreturn f("RafonCompanion", _ADDON_NS)`, arq);
}
console.log(`\nAddon carregado: ${arquivos.join(', ')}`);

// 2) Eventos de uma sessão
rodar(`_disparar("ADDON_LOADED", "RafonCompanion") _disparar("PLAYER_LOGIN") _disparar("PLAYER_ENTERING_WORLD", true, false) _rodarTimers()`, 'login');
rodar(`_XP = 2845 _disparar("PLAYER_XP_UPDATE", "player") _rodarTimers()`, 'xp');
rodar(`_disparar("PLAYER_LOGOUT")`, 'logout');

// 3) Conferências
type Qualquer = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const db = json<Qualquer>('RafonCompanionDB');
const p = Object.values(db.personagens ?? {})[0] as Qualquer;
console.log('\nFase base (anotações):');
ok(p?.nome === 'Rafon', 'anota o personagem');
ok(p?.nivel === 11 && p?.xp === 2845, 'anota nível e XP atualizados');
ok(Array.isArray(p?.concluidas) && p.concluidas.length === 5, 'anota quests concluídas');
ok(p?.diario?.length === 2 && p.diario[0].id === 416 && p.diario[0].objetivos[0].texto.includes('7/12'), 'anota diário com objetivos');
ok(p?.magias?.length === 4, 'anota magias conhecidas');

console.log('\nFase A (dados do app no addon):');
const nQuests = json<number>('(function() local n = 0 for _ in pairs(RafonCompanionDados.quests) do n = n + 1 end return n end)()');
ok(nQuests > 50, `RafonCompanionDados tem ${nQuests} quests`);
ok(json<string>('RafonCompanionDados.quests[416].n') === 'Caça ao rato', 'quest 416 com nome PT-BR');
ok(json<number>('RafonCompanionDados.quests[416].da.m') === 1432, 'quest 416 com mapa de Loch Modan');
rodar(`_SAIDA = {} SlashCmdList.RAFONCOMPANION("dados")`, 'slash dados');
const saida = json<string[]>('_SAIDA');
ok(saida.some((l) => /\d+ quests, \d+ magias/.test(l)), '/rafon dados mostra o resumo');

console.log('\nRobustez e diagnóstico (1.2.1):');
ok(json<string[]>('RafonCompanionDB.diagnostico.eventosIgnorados').includes('QUEST_REMOVED'), 'evento desconhecido não trava o addon (fica anotado)');
ok(json<number>('RafonCompanionDB.diagnostico.tocJogo') === 16001, 'anota a versão do jogo (toc) para o app');
ok(json<boolean>('RafonCompanionDB.diagnostico.temDados') === true, 'diagnóstico sabe que os dados do app chegaram');
rodar(`_SAIDA = {} SlashCmdList.RAFONCOMPANION("resumo")`, 'slash resumo');
ok(json<string[]>('_SAIDA').some((l) => l.includes('Nível 11')), '/rafon resumo mostra nível');

console.log('\nFase B (painel):');
// a seta das fases antigas segue o próximo passo; a Rota (1.26) é testada no fim
rodar(`RafonCompanion.definirOpcao("rotaSeta", false) _rodarTimers() RafonCompanion.atualizarPainel()`, 'painel');
const nomePainel = json<string>('RafonCompanion.painel.quest._texto') ?? '';
ok(nomePainel.includes('Uma tarefa do Montanhista Lançatroz'), `próximo passo prioriza quest pronta para entregar (${nomePainel.replace(/\|c\w{8}|\|r/g, '')})`);
ok((json<string>('RafonCompanion.painel.quest._texto') ?? '').replace(/\|c\w{8}|\|r/g, '').includes('PRONTA - entregar para'), 'mostra para quem entregar com coordenadas');
ok((json<string>('RafonCompanion.painel.xp._texto') ?? '').includes('Faltam 5.855 XP'), 'mostra XP que falta (com milhar)');
ok(json<number>('RafonCompanion.xpPorHora()') >= 0, 'calcula XP/hora da sessão');
const linha1 = json<string>('RafonCompanion.painel.linhas[1].texto._texto') ?? '';
ok(linha1.includes('Caça ao rato') || linha1.includes('Uma tarefa'), 'lista as quests do diário no painel');
rodar(`SlashCmdList.RAFONCOMPANION("")`, 'alternar painel');
ok(json<boolean>('RafonPainel._shown') === false, '/rafon fecha o painel');
rodar(`SlashCmdList.RAFONCOMPANION("")`, 'alternar painel');
ok(json<boolean>('RafonPainel._shown') === true, '/rafon abre o painel');
ok(json<boolean>('RafonCompanionDB.ui.painel.aberto') === true, 'lembra se o painel está aberto');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\nFase C (navegação):');
rodar(`_rodarTimers() RafonCompanion.atualizarSeta()`, 'seta');
ok(json<boolean>('RafonSeta._shown') === true, 'seta aparece com alvo');
const textoSeta = json<string>('RafonCompanion.seta.texto._texto') ?? '';
ok(/\d+ jardas/.test(textoSeta), `seta mostra a distância (${textoSeta.replace(/\|c\w{8}|\|r/g, '')})`);
ok((json<string>('RafonCompanion.seta.nome._texto') ?? '').startsWith('Entregar: Montanhista Lançatroz'), 'alvo automático = entregar a quest pronta');
rodar(`RafonCompanion.definirAlvo(416) RafonCompanion.atualizarSeta()`, 'definir alvo');
ok(
  (json<string>('RafonCompanion.seta.nome._texto') ?? '') === 'Caça ao rato' && (json<string>('RafonCompanion.seta.texto._texto') ?? '').includes('Faça o objetivo'),
  'clicar numa quest em andamento muda o alvo para o objetivo (sem área marcada: "Faça o objetivo")',
);
rodar(`RafonCompanion.definirAlvo(1339) _POS.x = 0.248 _POS.y = 0.184 RafonCompanion.atualizarSeta()`, 'chegar');
ok((json<string>('RafonCompanion.seta.texto._texto') ?? '').includes('Chegou!'), 'seta avisa ao chegar (entrega da quest pronta)');
rodar(`RafonCompanion.definirAlvo(1339) _POS.x = 0.30 _POS.y = 0.45 _FRENTE = 1.0 RafonCompanion.atualizarSeta()`, 'girar');
ok(json<number>('#RafonCompanion.marcadores()') > 5, 'gera marcadores do roteiro, estalagens, voos e treinadores');
rodar(`RafonCompanion.atualizarMapaMundi() RafonCompanion.atualizarMinimapa()`, 'pinos');
ok(json<number>('RafonCompanion.pinosMapaVisiveis') > 0, 'coloca pinos no mapa-múndi da zona aberta');
ok(json<number>('RafonCompanion.pinosMiniVisiveis') >= 0, 'minimapa calcula pinos por perto sem erro');
rodar(`SlashCmdList.RAFONCOMPANION("seta")`, 'seta off');
rodar(`RafonCompanion.atualizarSeta()`, 'seta off');
ok(json<boolean>('RafonSeta._shown') === false, '/rafon seta desliga a seta');
rodar(`SlashCmdList.RAFONCOMPANION("seta")`, 'seta on');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\nFase D (tooltips):');
const linhasTooltip = (cod: string) => {
  rodar(`_TOOLTIP_LINHAS = {} ${cod}`, 'tooltip');
  return (json<string[]>('_TOOLTIP_LINHAS') ?? []).map((l) => l.replace(/\|T[^|]+\|t ?|\|c\w{8}|\|r/g, '')).join(' / ');
};
const tOrelha = linhasTooltip(`RafonCompanion.tooltipItem(GameTooltip, "item:orelha")`);
ok(tOrelha.includes('Item de missão'), `item de missão: "${tOrelha}"`);
const tEspada = linhasTooltip(`RafonCompanion.tooltipItem(GameTooltip, "item:espada")`);
ok(tEspada.includes('Não serve para Sacerdote'), `espada: "${tEspada}"`);
const tRobe = linhasTooltip(`RafonCompanion.tooltipItem(GameTooltip, "item:robeNova")`);
ok(tRobe.includes('Melhor que o seu') && tRobe.includes('+3 Int') && tRobe.includes('-1 Esp'), `toga melhor: "${tRobe}"`);
const tAnel = linhasTooltip(`RafonCompanion.tooltipItem(GameTooltip, "item:anel")`);
ok(tAnel.includes('Lugar vazio') && tAnel.includes('precisa do nível 12'), `anel com lugar vazio e nível: "${tAnel}"`);
const tVestido = linhasTooltip(`RafonCompanion.tooltipItem(GameTooltip, "item:robeVelha")`);
ok(tVestido.includes('está usando'), `item vestido: "${tVestido}"`);
{
  // 1.49.2: cura, dano mágico e mana a cada 5 s contam (peças dos prints do Rafa, 25/12/2026)
  rodar(
    `_ITENS["item:civinada"] = { "Vestes de Civínada", 3, 35, 30, "INVTYPE_ROBE", 4, 1, { ITEM_MOD_STAMINA_SHORT = 7, ITEM_MOD_SPIRIT_SHORT = 12, ITEM_MOD_SPELL_HEALING_DONE_SHORT = 26, ITEM_MOD_SPELL_DAMAGE_DONE_SHORT = 9, RESISTANCE0_NAME = 54 } }
     _ITENS["item:ceu"] = { "Veste do Céu Noturno", 2, 37, 1, "INVTYPE_ROBE", 4, 1, { ITEM_MOD_STAMINA_SHORT = 8, ITEM_MOD_INTELLECT_SHORT = 8, ITEM_MOD_SPIRIT_SHORT = 8, RESISTANCE0_NAME = 49 } }
     _ITENS["item:profeta"] = { "Manto em Escamas do Profeta", 2, 29, 1, "INVTYPE_CLOAK", 4, 1, { ITEM_MOD_INTELLECT_SHORT = 4, ITEM_MOD_SPIRIT_SHORT = 2, ITEM_MOD_SPELL_HEALING_DONE_SHORT = 4, ITEM_MOD_SPELL_DAMAGE_DONE_SHORT = 1, RESISTANCE0_NAME = 21 } }
     _ITENS["item:mortalha"] = { "Mortalha dos Mares do Sul", 2, 40, 1, "INVTYPE_CLOAK", 4, 1, { ITEM_MOD_STAMINA_SHORT = 7, ITEM_MOD_SPIRIT_SHORT = 3, RESISTANCE0_NAME = 28 } }
     _ITENS["item:poder"] = { "Toga de Poder", 2, 35, 1, "INVTYPE_ROBE", 4, 1, { ITEM_MOD_STAMINA_SHORT = 7, ITEM_MOD_SPIRIT_SHORT = 12, ITEM_MOD_SPELL_POWER_SHORT = 30, RESISTANCE0_NAME = 54 } }
     for _, k in ipairs({ "ITEM_MOD_MANA_REGENERATION_SHORT", "ITEM_MOD_POWER_REGEN0_SHORT" }) do
       _ITENS["item:afogados:" .. k] = { "Veste dos Afogados", 3, 40, 1, "INVTYPE_ROBE", 4, 1, { ITEM_MOD_STAMINA_SHORT = 15, ITEM_MOD_INTELLECT_SHORT = 11, [k] = 4, RESISTANCE0_NAME = 58 } }
     end
     _VESTIDO[5] = "item:civinada" _VESTIDO[15] = "item:profeta"`,
    'peças 1.49.2',
  );
  const balao = (id: string) => linhasTooltip(`RafonCompanion.tooltipItem(GameTooltip, "${id}")`);
  const capa = balao('item:mortalha');
  ok(capa.includes('Pior que o seu') && capa.includes('-4 Cura') && capa.includes('-1 Dano mágico'), `1.49.2: capa que perde cura é pior: "${capa}"`);
  const ceu = balao('item:ceu');
  ok(ceu.includes('Pior que o seu') && ceu.includes('-26 Cura') && ceu.includes('-9 Dano mágico'), `1.49.2: veste sem cura é pior: "${ceu}"`);
  for (const k of ['ITEM_MOD_MANA_REGENERATION_SHORT', 'ITEM_MOD_POWER_REGEN0_SHORT']) {
    const af = balao(`item:afogados:${k}`);
    ok(af.includes('Pior que o seu') && af.includes('+4 Mana/5s') && af.includes('-26 Cura'), `1.49.2: mana a cada 5 s aparece (${k}): "${af}"`);
  }
  const poder = balao('item:poder');
  ok(poder.includes('Melhor que o seu') && poder.includes('+4 Cura') && poder.includes('+21 Dano mágico'), `1.49.2: poder mágico conta na cura e no dano: "${poder}"`);
  rodar(`_VESTIDO[5] = "item:robeVelha" _VESTIDO[15] = nil`, 'limpa peças 1.49.2');
}
const tKadrell = linhasTooltip(`RafonCompanion.tooltipNpc(GameTooltip, "Montanhista Kadrell")`);
ok(tKadrell.includes('Recebe: Caça ao rato'), `NPC Kadrell: "${tKadrell.slice(0, 120)}"`);
const tLanca = linhasTooltip(`RafonCompanion.tooltipNpc(GameTooltip, "Montanhista Lançatroz")`);
ok(tLanca.includes('Entregar: Uma tarefa do Montanhista Lançatroz'), `NPC Lançatroz (pronta): "${tLanca.slice(0, 120)}"`);
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\nFase E (coach no jogo):');
rodar(`_disparar("PLAYER_LEVEL_UP", 11) _rodarTimers() _rodarTimers()`, 'subiu de nível');
const limpa = (s: string | null) => (s ?? '').replace(/\|T[^|]+\|t ?|\|c\w{8}|\|r/g, '');
ok(limpa(json<string>('RafonCompanion.aviso.texto._texto')).startsWith('Magias novas no treinador'), `aviso de magias: "${limpa(json<string>('RafonCompanion.aviso.texto._texto')).slice(0, 90)}"`);
ok(json<number>('RafonCompanion.avisosMostrados') >= 2, 'também avisa o ponto de talento (fila)');
const tal = json<{ t: string; p: number }>('RafonCompanion.proximoTalento()');
ok(tal?.t === 'Especialização em Varinha' && tal.p === 2, `talento certo da build: ${tal?.t} (${tal?.p})`);
ok(limpa(json<string>('RafonCompanion.alertaPrincipal().texto')).startsWith('Treinador:'), 'alerta principal no painel');
ok((json<string>('(RafonCompanion.verificarPedra())') ?? '').includes('Vincule com Estalajadeiro Fornalenha'), 'pedra longe: sugere a estalagem de Thelsamar');
const antes = json<number>('RafonCompanion.avisosMostrados');
rodar(`_LIVRES = 1 _disparar("BAG_UPDATE", 0) _rodarTimers()`, 'bolsa');
ok(json<number>('RafonCompanion.avisosMostrados') === antes + 1, 'avisa bolsa quase cheia');
rodar(`_SAIDA = {} SlashCmdList.RAFONCOMPANION("silenciar")`, 'silenciar');
ok(json<boolean>('RafonCompanion.avisar("teste", "x")') === false, '/rafon silenciar bloqueia avisos por 2h');
rodar(`SlashCmdList.RAFONCOMPANION("avisos")`, 'religar');
ok(json<boolean>('RafonCompanion.avisar("teste2", "x")') === true, '/rafon avisos religa');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\nFase F (mais anotações):');
rodar(`_disparar("QUEST_TURNED_IN", 416, 875, 400) _disparar("PLAYER_DEAD") _LIVRES = 10 RafonCompanion.registrar("teste F")`, 'sessão');
const pf = json<Qualquer>('RafonCompanion.ultimaFoto');
const toga = (pf.equipamento ?? []).find((e: Qualquer) => e.slot === 5);
ok(toga?.nome === 'Toga Gasta' && toga.int === 2 && toga.local_ === 'Peito', 'anota o equipamento vestido com atributos');
{
  // 1.44.0: tela Equipamento do app (id do link, tipo, atributos, durabilidade e a nota do bonequinho)
  const LINK = '|cff1eff00|Hitem:6098::::::::27:::::|h[Calça do Teste]|h|r';
  rodar(
    `_ITENS["${LINK}"] = { "Calça do Teste", 2, 25, 20, "INVTYPE_LEGS", 4, 1, { ITEM_MOD_INTELLECT_SHORT = 4, ITEM_MOD_STRENGTH_SHORT = 1 } }
     _VESTIDO[7] = "${LINK}"
     _DUR_ANTES = GetInventoryItemDurability
     GetInventoryItemDurability = function(s) if s == 7 then return 30, 60 end return nil end`,
    'equip 1.44',
  );
  const eq = json<Qualquer[]>('RafonCompanion.extras.equipamento()');
  const calca = eq.find((e) => e.slot === 7);
  ok(calca?.id === 6098 && calca.equip === 'INVTYPE_LEGS' && calca.classe === 4 && calca.subclasse === 1 && calca.nivelReq === 20, '1.44.0: anota id, tipo e nível exigido da peça');
  ok(calca?.atributos?.ITEM_MOD_STRENGTH_SHORT === 1 && calca.atributos.ITEM_MOD_INTELLECT_SHORT === 4, '1.44.0: anota todos os atributos do item');
  ok(calca?.durAtual === 30 && calca.durMax === 60, '1.44.0: anota a durabilidade');
  ok(typeof calca?.nota === 'number' && calca.nota === json<number>(`(RafonCompanion.notaItem("${LINK}"))`), '1.44.0: nota igual à do bonequinho');
  const toga2 = eq.find((e) => e.slot === 5);
  ok(toga2?.id === undefined && toga2?.durAtual === undefined, '1.44.0: link sem id e peça sem durabilidade ficam vazios');
  rodar(`_VESTIDO[7] = nil GetInventoryItemDurability = _DUR_ANTES`, 'limpa equip 1.44');
}
ok(pf.bolsas?.livres === 10 && pf.bolsas?.missao?.[0]?.nome === 'Orelha de Ratatúnel' && pf.bolsas.missao[0].qtd === 7, 'anota bolsas e itens de missão');
{
  // 1.34.0: todos os itens da mochila, com preço de vendedor (para o app comparar com o leilão)
  const itens = (pf.bolsas?.itens ?? []) as Qualquer[];
  const carne = itens.find((i) => i.id === 2672);
  const orelha = itens.find((i) => i.id === 9999);
  ok(itens.length === 3 && carne?.nome === 'Carne Fibrosa de Lobo' && carne.qtd === 1 && carne.venda === 0 && !carne.preso, '1.34.0: anota todos os itens da mochila');
  ok(orelha?.preso === true && orelha.qtd === 7, '1.34.0: item de missão fica marcado como preso (não vai para o leilão)');
}
ok(pf.reputacoes?.length === 1 && pf.reputacoes[0].nome === 'Altaforja' && pf.reputacoes[0].valor === 1200, 'anota reputações');
ok(pf.sessoes?.length === 1 && pf.sessoes[0].quests === 1 && pf.sessoes[0].mortes === 1 && pf.sessoes[0].xp >= 500, 'anota a sessão (XP, quests, mortes)');
ok(pf.mortesTotal === 1, 'soma mortes no total');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\nDo jogo ao app (ponta a ponta):');
{
  rodar(`_disparar("PLAYER_LOGOUT")`, 'logout final');
  const dbFinal = json<Qualquer>('RafonCompanionDB');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rafon-wow-'));
  try {
    fs.writeFileSync(path.join(tmp, 'Wow.exe'), '');
    const sv = path.join(tmp, 'WTF', 'Account', '123#1', 'SavedVariables');
    fs.mkdirSync(sv, { recursive: true });
    fs.writeFileSync(path.join(sv, 'RafonCompanion.lua'), paraLua('RafonCompanionDB', dbFinal), 'utf8');
    // --salvar-wow-falso=<pasta>: guarda uma pasta "WoW falso" para testar o app na tela
    const salvar = process.argv.find((a) => a.startsWith('--salvar-wow-falso='))?.split('=')[1];
    if (salvar) fs.cpSync(tmp, salvar, { recursive: true });
    const estado = { versao: 2, config: { ...CONFIG_PADRAO, pastaWow: tmp }, personagemAtivo: 'rafon-bruxo', personagens: {} } as EstadoSalvo;
    estado.personagens['rafon-bruxo'] = {
      id: 'rafon-bruxo', nome: 'Rafon Bruxo', raca: 'Gnomo', classe: 'Sacerdote', faccao: 'Aliança', base: 'Altaforja', nivel: 10, xpAtual: 0,
      quests: {}, historico: [], criadoEm: '', coach: coachInicial(), diario: [], tempoJogadoMin: 0,
      linhaDoTempo: { fotos: {}, eventos: [], sessoes: [] },
    };
    const r = sincronizarComJogo(estado, carregarDadosJogo());
    const pj = estado.personagens['rafon-bruxo'];
    ok(r.ok, `app sincroniza o arquivo gerado pelo addon (${r.mensagem})`);
    ok(pj.nivel === 11 && pj.quests.q413?.status === 'concluida' && pj.quests.q416?.status === 'andamento', 'quests (feitas e do diário) e nível chegam no app');
    ok(pj.jogo?.equipamento?.some((e) => e.nome === 'Toga Gasta' && e.local === 'Peito') === true, 'equipamento chega no app');
    {
      const t = pj.jogo?.equipamento?.find((e) => e.slot === 5);
      ok(t?.equip === 'INVTYPE_ROBE' && t.classe === 4 && t.subclasse === 1 && typeof t.nota === 'number' && t.id === undefined, '1.44.0: tipo e nota da peça chegam no app');
    }
    ok(pj.jogo?.bolsas?.missao[0]?.qtd === 7 && pj.jogo?.reputacoes?.[0]?.nome === 'Altaforja', 'bolsas e reputações chegam no app');
    ok((pj.jogo?.sessoes?.length ?? 0) === 1 && pj.jogo?.mortesTotal === 1, 'sessões e mortes chegam no app');
    ok(typeof pj.jogo?.sessoes?.[0]?.ouro === 'number', '1.41.0: moedas da sessão chegam no app');
    const fotosLinha = Object.values(pj.linhaDoTempo.fotos);
    ok(fotosLinha.length === 1 && fotosLinha[0].origem === 'jogo' && fotosLinha[0].nivel === 11 && fotosLinha[0].xpMax === 8700 && pj.linhaDoTempo.sessoes.length === 1, 'Linha do Tempo: foto do dia e sessão guardadas');
    const st = statusJogo(estado);
    ok(st.diagnostico?.tocJogo === 16001 && st.diagnostico.eventosIgnorados.includes('QUEST_REMOVED'), 'app lê o diagnóstico do addon');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

console.log('\nCorreção 1.8.1 (saída do jogo):');
rodar(`UnitXPMax = function() return 0 end GetMoney = function() return 0 end _disparar("PLAYER_LOGOUT")`, 'logout vazio');
const fotoSaida = json<Qualquer>('RafonCompanionDB.personagens["Rafon"]');
ok(fotoSaida?.xpMax === 8700 && fotoSaida?.dinheiro === 15432 && (fotoSaida?.concluidas?.length ?? 0) > 0, 'ao sair com dados vazios, mantém a última anotação boa');
rodar(`UnitXPMax = function() return 8700 end GetMoney = function() return 15432 end`, 'restaura');

console.log('\n1.9.0 (API moderna, como no cliente 1.60):');
rodar(
  `
  GetNumQuestLogEntries, GetQuestLogTitle = nil, nil
  C_QuestLog.GetNumQuestLogEntries = function() return 2 end
  C_QuestLog.GetInfo = function(i)
    if i == 1 then return { title = "Loch Modan", isHeader = true } end
    return { title = "Caça ao rato", questID = 416, level = 11, isHeader = false }
  end
  C_QuestLog.GetQuestObjectives = function(id) return { { text = "Orelha de Ratatúnel: 9/12", finished = false } } end
  C_QuestLog.IsComplete = function(id) return false end
  GetNumSpellTabs = nil
  C_SpellBook = {
    GetNumSpellBookSkillLines = function() return 1 end,
    GetSpellBookSkillLineInfo = function(i) return { itemIndexOffset = 0, numSpellBookItems = 2 } end,
    GetSpellBookItemInfo = function(slot) return ({ { spellID = 589, name = "Palavra Sombria: Dor", subName = "Grau 1" }, { spellID = 17, name = "Palavra de Poder: Escudo", subName = "Grau 1" } })[slot] end,
  }
  IsSpellKnown = nil
  IsPlayerSpell = function(id) return id == 589 or id == 17 end
  GetNumFactions, GetFactionInfo = nil, nil
  C_Reputation = { GetNumFactions = function() return 1 end, GetFactionDataByIndex = function() return { name = "Altaforja", reaction = 5, currentReactionThreshold = 3000, nextReactionThreshold = 9000, currentStanding = 3600 } end }
  RafonCompanion.registrar("moderna")
`,
  'api moderna',
);
const pm = json<Qualquer>('RafonCompanion.ultimaFoto');
ok(pm.diario?.length === 1 && pm.diario[0].id === 416 && pm.diario[0].objetivos[0].texto.includes('9/12'), 'diário pela API moderna (C_QuestLog)');
ok(pm.magias?.length === 2 && pm.magias[0].id === 589, 'magias pela API moderna (C_SpellBook)');
ok(pm.reputacoes?.[0]?.valor === 600, 'reputações pela API moderna (C_Reputation)');
ok(json<boolean>('RafonCompanion.conheceMagia(17)') === true && json<number>('#RafonCompanion.magiasPendentes()') > 0, 'treinador usa IsPlayerSpell quando IsSpellKnown não existe');
ok(json<boolean>('RafonCompanion.sondarApi()["C_QuestLog.GetInfo"]') === true, 'sonda da API anota o que existe');

console.log('\n1.10.0 (seta no objetivo + talentos novos):');
rodar(
  `
  C_QuestLog.GetQuestsOnMap = function(mapa) if mapa == 1432 then return { { questID = 416, x = 0.36, y = 0.40 } } end return {} end
  GetNumTalentTabs, GetNumTalents, GetTalentInfo, UnitCharacterPoints = nil, nil, nil, nil
  C_ClassTalents = { GetActiveConfigID = function() return 1 end }
  C_Traits = {
    GetConfigInfo = function() return { treeIDs = { 10 } } end,
    GetTreeNodes = function() return { 1, 2 } end,
    GetNodeInfo = function(cfg, n) if n == 1 then return { activeRank = 2, maxRanks = 5, entryIDs = { 100 } } end return { activeRank = 0 } end,
    GetEntryInfo = function() return { definitionID = 200 } end,
    GetDefinitionInfo = function() return { spellID = 14523 } end,
    GetTreeCurrencyInfo = function() return { { quantity = 1 } } end,
  }
  C_Spell = { GetSpellName = function() return "Especialização em Varinha" end }
  _POS.mapa, _POS.x, _POS.y = 1432, 0.30, 0.45
  RafonCompanion.definirAlvo(416) RafonCompanion.definirAlvo(416) -- volta ao automático
  RafonCompanion.atualizarSeta()
`,
  'objetivo e talentos',
);
ok((json<string>('RafonCompanion.seta.nome._texto') ?? '').startsWith('Objetivo: Caça ao rato'), `seta vai para o objetivo da quest em andamento (${json<string>('RafonCompanion.seta.nome._texto')})`);
ok(/\d+ jardas/.test(json<string>('RafonCompanion.seta.texto._texto') ?? ''), 'seta mostra a distância até a área do objetivo');
const tm = json<Qualquer>('RafonCompanion.talentos()');
ok(tm.arvores?.[0]?.pontos === 2 && tm.arvores[0].talentos[0].nome === 'Especialização em Varinha' && tm.livres === 1, 'talentos pelo sistema novo (C_Traits) com pontos livres');
ok(json<Qualquer>('RafonCompanion.proximoTalento()')?.t !== undefined, 'Coach acha o próximo talento mesmo sem UnitCharacterPoints');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\n1.11.0 (contagem certa + "Como fazer"):');
rodar(
  `
  C_QuestLog.GetQuestObjectives = function(id) return { { text = "2/4 Equipamento de Mineração", finished = false, numFulfilled = 2, numRequired = 4 } } end
  RafonCompanion.atualizarPainel()
`,
  'painel 1.11',
);
const acaoTxt = limpa(json<string>('RafonCompanion.painel.quest._texto'));
ok(acaoTxt.includes('COMO FAZER\n') && acaoTxt.includes('FAZENDO') && acaoTxt.includes('OBJETIVOS'), 'aba Quest separada em blocos (FAZENDO, OBJETIVOS, COMO FAZER)');
const objTxt = limpa(json<string>('RafonCompanion.painel.quest._texto'));
ok(objTxt.includes('[2/4] Equipamento de Mineração'), `objetivo com a contagem do jogo: "${objTxt.split('\n')[0]}"`);
ok(limpa(json<string>('RafonCompanion.painel.linhas[1].texto._texto')).includes('2/4'), 'lista do diário mostra 2/4 (não 0/1)');
ok(json<string>('RafonCompanion.progressoTexto({ objetivos = { { texto = "Orelha de Ratatúnel: 7/12", feito = false } } })') === '7/12', 'tira a contagem do texto quando o jogo não informa os números');

console.log('\n1.12.0 (abas Quest e Coach):');
rodar(`RafonCompanion.trocarAba("coach")`, 'aba coach');
ok(json<boolean>('RafonCompanion.painel.coach._shown') === true && json<boolean>('RafonCompanion.painel.quest._shown') === false, 'aba Coach mostra só o Coach');
const coachTxt = limpa(json<string>('RafonCompanion.painel.coach._texto'));
ok(coachTxt.startsWith('AGORA FAÇA') && coachTxt.includes('1.'), `lista numerada "Agora faça": "${coachTxt.split('\n').slice(1, 3).join(' | ')}"`);
ok(coachTxt.includes('magias no treinador: Cura Inferior 3') && coachTxt.includes('Na volta, vincule aqui'), 'treinador com dica de QUANDO (usar a Pedra de Regresso)');
ok(coachTxt.includes('XP descansado'), 'lembra de aproveitar o XP descansado');
const acoes = json<{ texto: string }[]>('RafonCompanion.acoesAgora()');
ok(acoes.length >= 3, `${acoes.length} ações priorizadas`);
if (process.env.AMOSTRA_COACH) console.log('\n' + coachTxt + '\n');
rodar(`RafonCompanion.trocarAba("quest")`, 'aba quest');
ok(json<boolean>('RafonCompanion.painel.quest._shown') === true && json<boolean>('RafonCompanion.painel.coach._shown') === false, 'volta para a aba Quest');
ok(json<string>('RafonCompanionDB.ui.painel.aba') === 'quest', 'lembra a aba escolhida');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\n1.13.0 (/rafon barra):');
rodar(
  `
  C_SpellBook.GetSpellBookSkillLineInfo = function() return { itemIndexOffset = 0, numSpellBookItems = 8 } end
  local lista = {
    { 589, "Palavra Sombria: Dor", "Grau 1" }, { 594, "Palavra Sombria: Dor", "Grau 2" }, { 8092, "Impacto Mental", "Grau 1" },
    { 585, "Punição", "Grau 1" }, { 17, "Palavra de Poder: Escudo", "Grau 1" }, { 2053, "Cura Inferior", "Grau 3" },
    { 5019, "Disparar", "" }, { 1243, "Palavra de Poder: Fortitude", "Grau 1" },
  }
  C_SpellBook.GetSpellBookItemInfo = function(slot) local m = lista[slot] return m and { spellID = m[1], name = m[2], subName = m[3] } end
  IsPlayerSpell = function(id) for _, m in ipairs(lista) do if m[1] == id then return true end end return false end
  _BOLSA[0] = { 4536, 159, 6948 }
  GetItemSpell = function(id) if id == 4536 then return "Comer" elseif id == 159 then return "Beber" end end
  _SAIDA = {}
  SlashCmdList.RAFONCOMPANION("barra")
`,
  'barra',
);
const slot = (n: number) => json<[string, number] | null>(`_BARRA[${n}]`);
ok(slot(62)?.[1] === 594, 'barra do meio: Palavra Sombria: Dor no grau mais alto (2), na tecla E');
ok(slot(61)?.[1] === 5019 && slot(63)?.[1] === 585 && slot(64)?.[1] === 8092, 'barra do meio: Disparar (varinha, tecla Q), Punição e Impacto Mental');
ok(slot(1)?.[1] === 2053 && slot(3)?.[1] === 17 && slot(10)?.[1] === 1243, 'barra de baixo: Cura Inferior (1), Escudo (3) e Fortitude (0)');
ok(slot(11)?.[1] === 4536 && slot(12)?.[1] === 159 && slot(72)?.[1] === 6948, 'comida (-), água (=) e Pedra de Regresso no fim da barra do meio');
ok(slot(2) === null && slot(5) === null, 'magia ainda não aprendida deixa o lugar vazio (nada de ícone velho)');
ok(json<string[]>('_SAIDA').some((l) => l.includes('Ainda não aprendidas')), 'avisa as magias que ainda faltam aprender');
rodar(`SlashCmdList.RAFONCOMPANION("barra desfazer")`, 'desfazer');
ok(slot(1)?.[0] === 'spell' && slot(1)?.[1] === 585 && slot(2) === null && slot(61)?.[0] === 'macro' && slot(72) === null, '/rafon barra desfazer volta a barra como estava');
rodar(`InCombatLockdown = function() return true end _SAIDA = {} SlashCmdList.RAFONCOMPANION("barra") InCombatLockdown = function() return false end`, 'combate');
ok(json<string[]>('_SAIDA').some((l) => l.includes('Saia do combate')) && slot(1)?.[1] === 585, 'em combate não mexe em nada');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\n1.13.1 (principal antes de secundária):');
rodar(
  `
  _QUESTS_REAIS = RafonCompanionDados.quests
  RafonCompanionDados.quests = {
    [314] = { n = "Amarre sua cabra", nv = 12, min = 10, oz = 2, o = 20, p = false, da = { m = 1426, x = 63, y = 50 }, pre = {} },
    [224] = { n = "Em defesa das terras do Rei", nv = 12, min = 10, oz = 4, o = 7, p = true, r = 20, da = { m = 1432, x = 37, y = 41 }, pre = {} },
    [310] = { n = "A guerra das cervejas", nv = 6, min = 4, oz = 2, o = 12, p = true, da = { m = 1426, x = 30, y = 45 }, pre = {} },
  }
  _GNQ = C_QuestLog.GetNumQuestLogEntries
  C_QuestLog.GetNumQuestLogEntries = function() return 0 end
  _POS.mapa = 1453
`,
  'roteiro curto',
);
ok(json<number>('RafonCompanion.proximoPasso().id') === 224, 'fora das zonas do roteiro: escolhe a quest PRINCIPAL do seu nível (não a secundária)');
rodar(`_POS.mapa = 1426`, 'em dun morogh');
ok(json<number>('RafonCompanion.proximoPasso().id') === 314, 'estando na zona, prefere a quest dali');
rodar(`_POS.mapa = 1453 RafonCompanion.atualizarPainel()`, 'painel principal');
ok(limpa(json<string>('RafonCompanion.painel.quest._texto')).includes('* ROTA PRINCIPAL - passo 20'), 'painel mostra que é da rota principal e o passo');
rodar(`RafonCompanionDados.quests = _QUESTS_REAIS C_QuestLog.GetNumQuestLogEntries = _GNQ _POS.mapa = 1432`, 'restaura');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\n1.14.0 (caixinha da seta, distância e recompensa):');
rodar(`RafonCompanion.atualizarPainel()`, 'painel 1.14');
const q14 = limpa(json<string>('RafonCompanion.painel.quest._texto'));
ok(/FAZENDO - área do objetivo - [\d.]+ jardas/.test(q14), `mostra a distância no painel: "${q14.split('\n')[2]}"`);
ok(q14.includes('RECOMPENSA  +875 XP') && q14.includes('Escolha 1:') && q14.includes('boa p/ você'), 'mostra o que a quest dá: XP, dinheiro e itens (escolha 1, boa p/ você)');
rodar(`RafonCompanion.mostrarSeta(false)`, 'caixinha off');
ok(json<boolean>('RafonCompanion.setaAtiva()') === false && json<boolean>('RafonSeta._shown') === false, 'caixinha desmarcada esconde a seta');
rodar(`RafonCompanion.mostrarSeta(true)`, 'caixinha on');
ok(json<boolean>('RafonCompanion.setaAtiva()') === true && json<boolean>('RafonSeta._shown') === true, 'caixinha marcada mostra a seta');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\n1.15.0 (rota principal numerada):');
const rq = (id: number, campo: string) => json<unknown>(`(RafonCompanionDados.quests[${id}] or {}).${campo}`);
ok(rq(267, 'p') === false, 'q267 (A ameaça dos troggs) é avulsa: não está na rota');
ok(rq(224, 'p') === true && typeof rq(224, 'r') === 'number', 'q224 (Em defesa das terras do Rei) está na rota com número de passo');
ok(rq(301, 'p') === true && (rq(301, 'r') as number) < (rq(273, 'r') as number), 'pré-requisito de principal entra na rota antes dela (q301 antes da q273)');
ok(rq(182, 'r') === 1, 'a rota começa na A caverna dos trolls (passo 1)');
rodar(
  `
  _QUESTS_REAIS = RafonCompanionDados.quests
  RafonCompanionDados.quests = {
    [237] = { n = "Defesa 2", nv = 12, min = 10, oz = 4, o = 1, p = true, r = 27, da = { m = 1432, x = 30, y = 30 }, pre = {} },
    [273] = { n = "Suprimentos", nv = 12, min = 10, oz = 4, o = 50, p = true, r = 24, da = { m = 1432, x = 40, y = 40 }, pre = {} },
  }
  _GNQ = C_QuestLog.GetNumQuestLogEntries
  C_QuestLog.GetNumQuestLogEntries = function() return 0 end
  _POS.mapa = 1432
`,
  'rota curta',
);
ok(json<number>('RafonCompanion.proximoPasso().id') === 273, 'entre duas da rota, vai pelo número do passo (não pela ordem da zona)');
rodar(`RafonCompanionDados.quests = _QUESTS_REAIS C_QuestLog.GetNumQuestLogEntries = _GNQ`, 'restaura 1.15');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\n1.16.0 (aba Termos):');
rodar(`SlashCmdList.RAFONCOMPANION("termos")`, 'abre termos');
const t1 = limpa(json<string>('RafonCompanion.painel.termos._texto'));
ok(t1.startsWith('ATRIBUTOS PARA SACERDOTE  (1/5)') && t1.includes('Intelecto (Int)') && t1.includes('Vigor (Vig)') && t1.includes('Espírito (Esp)') && t1.includes('BÔNUS NAS PEÇAS'), '/rafon termos abre a aba no glossário de atributos');
const t1cru = json<string>('RafonCompanion.painel.termos._texto') ?? '';
ok(t1cru.includes('Interface\\Icons\\Spell_Holy_MagicalSentry:16:16') && (t1cru.match(/UI-RaidTargetingIcon_1/g) ?? []).length === 16, 'atributos com ícone do jogo e estrelas (16 no total)');
ok(t1.includes('Força (For)  - não serve'), 'Força aparece como "não serve"');
ok(json<boolean>('RafonCompanion.painel.termos._shown') === true && json<boolean>('RafonCompanion.painel.coach._shown') === false && json<boolean>('RafonCompanion.painel.quest._shown') === false, 'só a aba Termos aparece');
rodar(`RafonCompanion.paginaTermos(1)`, 'próxima');
ok(limpa(json<string>('RafonCompanion.painel.termos._texto')).startsWith('COMBATE E DEFESA  (2/5)'), 'botão > vai para a página 2');
rodar(`RafonCompanion.paginaTermos(-1) RafonCompanion.paginaTermos(-1)`, 'volta');
ok(limpa(json<string>('RafonCompanion.painel.termos._texto')).startsWith('GRUPO E XP  (5/5)'), 'botão < na página 1 volta para a última');
rodar(`RafonCompanion.painel.quadro._scripts.OnMouseWheel(RafonCompanion.painel.quadro, -1)`, 'rodinha');
ok(limpa(json<string>('RafonCompanion.painel.termos._texto')).startsWith('ATRIBUTOS PARA SACERDOTE  (1/5)'), 'a rodinha do mouse troca a página');
rodar(`RafonCompanion.trocarAba("quest")`, 'volta quest');
ok(json<boolean>('RafonCompanion.painel.termos._shown') === false && json<boolean>('RafonCompanion.painel.quest._shown') === true, 'voltar para Quest esconde os Termos');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\n1.17.0 (dificuldade 1 a 10):');
const dif = (nv: number, tipo = 'matar') => json<number>(`(RafonCompanion.dificuldade({ nv = ${nv}, t = "${tipo}" }))`);
const nvJog = json<number>('UnitLevel("player")');
ok(dif(nvJog) === 5, 'quest do seu nível = 5/10');
ok(dif(nvJog + 3) === 8 && dif(nvJog + 9) === 10, 'acima do seu nível sobe (laranja 8, vermelha trava em 10)');
ok(dif(nvJog - 2) === 3 && dif(nvJog - 9) === 1, 'abaixo do seu nível desce (cinza trava em 1)');
ok(dif(nvJog, 'masmorra') === 7, 'masmorra soma 2');
rodar(`RafonCompanion.trocarAba("quest") RafonCompanion.atualizarPainel()`, 'painel dificuldade');
ok(/Dificuldade \d+\/10 \(/.test(limpa(json<string>('RafonCompanion.painel.quest._texto'))), 'painel da Quest mostra a dificuldade');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\n1.19.0 (barra completa + nomes em cima dos botões):');
rodar(
  `
  for i = 1, 12 do CreateFrame("CheckButton", "ActionButton" .. i) CreateFrame("CheckButton", "MultiBarBottomLeftButton" .. i) end
  local nomes = { [594] = "Palavra Sombria: Dor", [8092] = "Impacto Mental", [17] = "Palavra de Poder: Escudo", [2053] = "Cura Inferior",
    [5019] = "Disparar", [1243] = "Palavra de Poder: Fortitude", [1259823] = "Eureca!", [1277455] = "Clarão Desconcertante" }
  C_Spell = C_Spell or {}
  C_Spell.GetSpellName = function(id) return nomes[id] end
  local velhoIPS = IsPlayerSpell
  IsPlayerSpell = function(id) if id == 1259823 or id == 1277455 then return true end return velhoIPS(id) end
  GetItemSpell = nil
  C_Item = C_Item or {}
  C_Item.GetItemSpell = function(id) if id == 4536 then return "Comer" elseif id == 159 then return "Beber" end end
  _BARRA[68] = { "spell", 999 } -- ícone velho que estava sobrando
  SlashCmdList.RAFONCOMPANION("barra")
`,
  'barra 1.19',
);
ok(slot(69)?.[1] === 1259823 && slot(68)?.[1] === 1277455, 'Eureca! e Clarão Desconcertante entram na barra do meio');
ok(slot(11)?.[1] === 4536 && slot(12)?.[1] === 159, 'comida e água funcionam no cliente novo (C_Item.GetItemSpell)');
const nome = (botao: string) => limpa(json<string>(`(rawget(_G["${botao}"], "rafonNome") and rawget(_G["${botao}"], "rafonNome")._texto) or ""`));
ok(nome('ActionButton1') === 'Cura' && nome('ActionButton3') === 'Escudo' && nome('ActionButton10') === '+Vida', 'nomes em cima da barra de baixo: Cura, Escudo, +Vida');
ok(nome('MultiBarBottomLeftButton1') === 'Varinha' && nome('MultiBarBottomLeftButton2') === 'Dor' && nome('MultiBarBottomLeftButton8') === 'Tonto', 'nomes em cima da barra do meio: Varinha, Dor, Tonto');
ok(nome('ActionButton11') === 'Comer' && nome('ActionButton12') === 'Beber' && nome('MultiBarBottomLeftButton12') === 'Casa', 'comida, água e Pedra também ganham nome');
ok(nome('ActionButton5') === '', 'lugar vazio fica sem nome');
rodar(`SlashCmdList.RAFONCOMPANION("nomes")`, 'desliga nomes');
ok(nome('ActionButton1') === '' && json<boolean>('RafonCompanion.opcao("nomes")') === false, '/rafon nomes desliga os nomes');
rodar(`SlashCmdList.RAFONCOMPANION("nomes")`, 'liga nomes');
ok(nome('ActionButton1') === 'Cura', '/rafon nomes liga de novo');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\n1.20.0 (aba Opções + ajudas na tela + dupla):');
const avisos = () => json<string[]>('_AVISOS').map(limpa);
rodar(
  `
  _AVISOS = {}
  local avisarOriginal = RafonCompanion.avisar
  RafonCompanion.avisar = function(chave, texto, ...) _AVISOS[#_AVISOS + 1] = texto return avisarOriginal(chave, texto, ...) end
  _VIDA, _MANA = { player = 100 }, { player = 100 }
  UnitHealth = function(u) return _VIDA[u] or 100 end
  UnitHealthMax = function() return 100 end
  UnitPower = function(u) return _MANA[u] or 100 end
  UnitPowerMax = function() return 100 end
  UnitPowerType = function() return 0 end
  _GRUPO = false
  IsInGroup = function() return _GRUPO end
  UnitExists = function(u) return u == "player" or (_GRUPO and u == "party1") or (u == "target" and _ALVO ~= nil) or (u == "mouseover" and _ALVO_NOME ~= nil) end
  UnitName = function(u) if u == "player" then return "Rafon" elseif u == "party1" then return "Amigo" end return _ALVO_NOME end
  _AURAS = {}
  C_UnitAuras = { GetAuraDataBySpellName = function(u, nome) return (_AURAS[u] or {})[nome] end }
`,
  'ambiente 1.20',
);

// Aba Opções
ok(json<boolean>('RafonCompanion.opcao("vida")') === true && json<boolean>('RafonCompanion.opcao("nomesDentro")') === false, 'opções começam no padrão (ligadas, menos "nomes dentro")');
rodar(`SlashCmdList.RAFONCOMPANION("opcoes")`, 'abre opções');
ok(json<boolean>('RafonCompanion.painel.quadro.opcoes._shown') === true && json<boolean>('RafonCompanion.painel.quest._shown') === false, '/rafon opcoes abre a aba Opções');
ok(json<number>('#RafonCompanion.painel.quadro.opcoes.caixas') === json<number>('#RafonCompanion.OPCOES'), 'uma caixinha para cada ajuda');
rodar(`local c = RafonCompanion.painel.quadro.opcoes.caixas[5] c._scripts.OnClick(c)`, 'clica caixinha');
ok(json<boolean>('RafonCompanion.opcao("vida")') === false, 'desmarcar a caixinha desliga a ajuda (fica salvo)');
rodar(`RafonCompanion.definirOpcao("vida", true) RafonCompanion.trocarAba("quest")`, 'religa');

// 1 + 13. Vida baixa
rodar(`_VIDA.player = 30 _disparar("UNIT_HEALTH", "player")`, 'vida 30');
ok(json<boolean>('RafonAlertaVida._shown') === true && limpa(json<string>('RafonAlertaVida.texto._texto')).includes('SE CURA!'), 'vida abaixo de 35%: tela avisa "SE CURA!"');
rodar(`_VIDA.player = 80 _disparar("UNIT_HEALTH", "player")`, 'vida 80');
ok(json<boolean>('RafonAlertaVida._shown') === false, 'vida voltou: o aviso some');
rodar(`_GRUPO = true _VIDA.party1 = 25 _disparar("UNIT_HEALTH", "party1")`, 'amigo 25');
ok(limpa(json<string>('RafonAlertaVida.texto._texto')).includes('CURE AMIGO!'), 'amigo com vida baixa: "CURE AMIGO!"');
rodar(`_VIDA.party1 = 100 _disparar("UNIT_HEALTH", "party1")`, 'amigo ok');

// 2. Mana baixa
rodar(`_MANA.player = 20 RafonCompanion.checarMana() _MANA.player = 100`, 'mana');
ok(avisos().some((a) => a.includes('Mana baixa (20%)')), 'mana baixa fora de combate: "pare e beba"');

// 3. Buffs
rodar(`_disparar("SPELLS_CHANGED") RafonCompanion.checarBuffs()`, 'buffs');
ok(avisos().some((a) => a.startsWith('Fortitude acabou')) && avisos().some((a) => a.includes('Amigo está sem Palavra de Poder: Fortitude')), 'Fortitude acabou (em você e no amigo)');
ok(!avisos().some((a) => a.startsWith('Fogo Interior')), 'não cobra buff de magia que você não tem');
rodar(`_GRUPO = false`, 'sai do grupo');

// 4. Botão certo acende
rodar(
  `
  _MAGIAS_SALVAS = RafonCompanion.magiasConhecidas
  RafonCompanion.magiasConhecidas = function() return { { id = 594, nome = "Palavra Sombria: Dor" }, { id = 8092, nome = "Impacto Mental" },
    { id = 17, nome = "Palavra de Poder: Escudo" }, { id = 2053, nome = "Cura Inferior" }, { id = 5019, nome = "Disparar" } } end
  _disparar("SPELLS_CHANGED")
  _ALVO = "Trogg" _VIDA.target = 100
  UnitCanAttack = function() return true end
  UnitIsDead = function() return false end
  HasWandEquipped = function() return true end
  C_Spell.GetSpellCooldown = function() return { duration = 0 } end
  RafonCompanion.atualizarBotaoCerto()
`,
  'botão certo',
);
ok(json<string>('RafonCompanion.botaoAceso') === 'Palavra Sombria: Dor' && json<boolean>('rawget(MultiBarBottomLeftButton2, "rafonBrilho")._shown') === true, 'alvo sem Dor: acende o botão "Dor"');
rodar(`_AURAS.target = { ["Palavra Sombria: Dor"] = {} } RafonCompanion.atualizarBotaoCerto()`, 'com dor');
ok(json<string>('RafonCompanion.botaoAceso') === 'Impacto Mental', 'Dor já no alvo: acende Impacto Mental');
rodar(`_VIDA.target = 20 RafonCompanion.atualizarBotaoCerto()`, 'alvo 20');
ok(json<string>('RafonCompanion.botaoAceso') === 'Disparar', 'alvo quase morto: acende a varinha');
rodar(`_VIDA.player = 30 RafonCompanion.atualizarBotaoCerto()`, 'eu 30');
ok(json<string>('RafonCompanion.botaoAceso') === 'Palavra de Poder: Escudo', 'sua vida baixa: acende o Escudo');
rodar(`RafonCompanion.definirOpcao("botaoCerto", false)`, 'desliga');
ok(json<boolean>('rawget(ActionButton3, "rafonBrilho")._shown') === false, 'caixinha desligada apaga a luz');
rodar(`RafonCompanion.definirOpcao("botaoCerto", true) _VIDA.player = 100 _ALVO = nil _AURAS = {} RafonCompanion.magiasConhecidas = _MAGIAS_SALVAS _disparar("SPELLS_CHANGED")`, 'restaura');

// 5. Por que eu morri? (sem o registro de combate, que o jogo proíbe)
rodar(
  `
  UnitCanAttack = function() return true end
  _disparar("PLAYER_REGEN_DISABLED")
  for _, nome in ipairs({ "Trogg A", "Trogg B", "Trogg C" }) do _ALVO, _ALVO_NOME = nome, nome _disparar("PLAYER_TARGET_CHANGED") end
  _ALVO, _ALVO_NOME = nil, nil
  _disparar("PLAYER_DEAD")
`,
  'morte',
);
ok(limpa(json<string>('RafonCompanion.ultimaMorte')).startsWith('Você morreu lutando contra Trogg A, Trogg B, Trogg C. Você lutou com 3 inimigos'), 'morreu: diz contra quem lutou e a dica (3 inimigos)');
rodar(
  `local real = issecretvalue issecretvalue = function(v) return v == "Entalhador" end
  _disparar("PLAYER_REGEN_DISABLED")
  for _, nome in ipairs({ "Entalhador", "Trogg D" }) do _ALVO, _ALVO_NOME = nome, nome _disparar("PLAYER_TARGET_CHANGED") end
  _ALVO, _ALVO_NOME = nil, nil issecretvalue = real
  _disparar("PLAYER_DEAD")`,
  'nome secreto',
);
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0 && limpa(json<string>('RafonCompanion.ultimaMorte')).includes('Trogg D') && !limpa(json<string>('RafonCompanion.ultimaMorte')).includes('Entalhador'), '1.49.1: em masmorra (nome do alvo escondido) o "Por que eu morri?" pula esse inimigo sem dar erro');
ok(!(json<string[]>('RafonCompanion.eventosIgnorados') ?? []).includes('COMBAT_LOG_EVENT_UNFILTERED') && !fs.readFileSync(path.join(pastaAddon, 'Ajudas.lua'), 'utf8').includes('"COMBAT_LOG_EVENT_UNFILTERED"'), 'não usa o registro de combate (proibido para addons)');
rodar(`_disparar("ADDON_ACTION_FORBIDDEN", "RafonCompanion", "AlgumaFuncao()")`, 'bloqueio');
ok(json<string>('RafonCompanionDB.erros[1].msg') === 'AlgumaFuncao()', 'se o jogo bloquear algo, anota qual função foi');
rodar(`table.remove(RafonCompanionDB.erros, 1)`, 'limpa erro de teste');
// 6. Mob da quest
rodar(
  `
  _DIARIO_SALVO = RafonCompanion.diarioDeQuests
  RafonCompanion.diarioDeQuests = function() return { { id = 224, titulo = "Em defesa das terras do Rei", completa = false,
    objetivos = { { texto = "Trogg Lascapedra morto: 3/10", feito = false, atual = 3, total = 10 } } } } end
  _TOOLTIP_LINHAS = {}
  RafonCompanion.tooltipMobQuest(GameTooltip, "Trogg Lascapedra")
`,
  'mob quest',
);
ok(json<string[]>('_TOOLTIP_LINHAS').map(limpa).some((l) => l === 'Quest: Em defesa das terras do Rei (3/10)'), 'mouse no mob: "Quest: Em defesa das terras do Rei (3/10)"');

// 12 + 13. Dupla
const msgs = json<string[]>('RafonCompanion.mensagensDupla()');
ok(msgs[0] === 'N|11|PRIEST' && msgs[msgs.length - 1] === 'F', 'mensagem da dupla: nível, classe e quests');
rodar(
  `
  RafonCompanion.diarioDeQuests = function() return { { id = 224, titulo = "Em defesa das terras do Rei", completa = false,
    objetivos = { { texto = "x: 5/10", atual = 5, total = 10 } } } } end
  RafonCompanion.receberDupla("Amigo-Forever", "N|10|WARLOCK")
  RafonCompanion.receberDupla("Amigo-Forever", "Q|224:3/10,267:1/8")
  RafonCompanion.receberDupla("Amigo-Forever", "F")
`,
  'recebe dupla',
);
const dupla = json<string[]>('RafonCompanion.textoDupla()').map(limpa);
ok(dupla[0] === 'Amigo (nv 10) - 1 em comum, 1 só dele' && dupla[1].includes('você 5/10 / ele 3/10'), 'painel da dupla: quests em comum e progresso dos dois');
rodar(`RafonCompanion.receberDupla("Amigo-Forever", "N|10|WARLOCK") RafonCompanion.receberDupla("Amigo-Forever", "Q|224:ok") RafonCompanion.receberDupla("Amigo-Forever", "F")`, 'amigo termina');
ok(avisos().some((a) => a.startsWith('Amigo terminou: Em defesa das terras do Rei')), 'avisa quando o amigo termina uma quest');
rodar(`RafonCompanion.atualizarPainel()`, 'painel dupla');
ok(limpa(json<string>('RafonCompanion.painel.quest._texto')).includes('DUPLA'), 'bloco DUPLA aparece no painel');
rodar(`RafonCompanion.diarioDeQuests = _DIARIO_SALVO RafonCompanion.parceiros = {}`, 'restaura diário');

// 7. Quests juntas
rodar(
  `
  _QR = RafonCompanionDados.quests
  RafonCompanionDados.quests = {
    [901] = { n = "Aqui", nv = 11, min = 1, da = { m = 1432, x = 30, y = 40 }, pre = {} },
    [902] = { n = "Pertinho", nv = 11, min = 1, da = { m = 1432, x = 35, y = 44 }, pre = {} },
    [903] = { n = "Longe", nv = 11, min = 1, da = { m = 1432, x = 80, y = 80 }, pre = {} },
    [904] = { n = "Outro mapa", nv = 11, min = 1, da = { m = 1426, x = 30, y = 40 }, pre = {} },
  }
  _PERTO = RafonCompanion.questsPerto({ id = 901, q = RafonCompanionDados.quests[901], acao = "pegar" })
  RafonCompanionDados.quests = _QR
`,
  'perto',
);
ok(json<number>('#_PERTO') === 1 && json<string>('_PERTO[1].q.n') === 'Pertinho', 'quests juntas: só a que fica pertinho no mesmo mapa');

// 8. Lixo na bolsa
rodar(
  `
  _CGI = C_Container.GetContainerItemInfo
  C_Container.GetContainerItemInfo = function(b, s) if b == 0 and s == 1 then return { quality = 0, itemID = 111, stackCount = 2 } end end
  _CII = C_Item.GetItemInfo
  C_Item.GetItemInfo = function(id) if id == 111 then return "Osso velho", nil, 0, 1, 1, "", "", 1, "", nil, 25 end return _CII and _CII(id) end
  _LIXO_N, _LIXO_V = RafonCompanion.lixoNaBolsa()
  _disparar("MERCHANT_SHOW")
  C_Container.GetContainerItemInfo = _CGI
  C_Item.GetItemInfo = _CII
`,
  'lixo',
);
ok(json<number>('_LIXO_N') === 1 && json<number>('_LIXO_V') === 50, 'conta o lixo e o valor (2 x 25c = 50c)');
ok(avisos().some((a) => a.includes('1 item(ns) cinza') && a.includes('50c')), 'no vendedor: avisa para vender o lixo');

// 9. Checklist ao subir de nível
rodar(`_disparar("PLAYER_LEVEL_UP", 14)`, 'nível 14');
ok(avisos().some((a) => a.startsWith('Nível 14!') && a.includes('Grito Psíquico') && a.includes('talento') && a.includes('/rafon barra')), 'subiu de nível: checklist (magias, talento, /rafon barra)');

// 10 + 11. Sessão e ouro
ok(limpa(json<string>('RafonCompanion.textoSessao({ dur = 4800, xp = 5400, quests = 6, mortes = 1, ouro = 4500 }, "Última sessão")')) === 'Última sessão: 1h20 - +5.400 XP - 6 quests - 1 morte(s) - +45p', 'resumo da sessão: tempo, XP, quests, mortes e ouro');
rodar(`GetMoney = function() return 20432 end RafonCompanion.atualizarPainel()`, 'ganhou ouro');
ok(limpa(json<string>('RafonCompanion.painel.rodape._texto')).includes('+50p'), 'rodapé do painel mostra o ouro da sessão (+50p)');
rodar(`_disparar("PLAYER_LOGOUT")`, 'logout');
ok(json<number>('RafonCompanionDB.ui.ultimaSessao.ouro') === 5000, 'guarda a sessão para mostrar no próximo login');

// 14. Nomes (dentro / maiores) e 15. Dicas nas magias
rodar(`RafonCompanion.definirOpcao("nomesDentro", true) RafonCompanion.definirOpcao("nomesGrandes", true)`, 'nomes dentro');
ok(limpa(json<string>('rawget(ActionButton1, "rafonNome")._texto')) === 'Cura', 'nomes continuam certos com "dentro do botão" e "maiores"');
rodar(`RafonCompanion.definirOpcao("nomesDentro", false) RafonCompanion.definirOpcao("nomesGrandes", false) _TOOLTIP_LINHAS = {} RafonCompanion.tooltipMagia(GameTooltip, 594)`, 'dica');
ok(json<string[]>('_TOOLTIP_LINHAS').map(limpa).some((l) => l.startsWith('Dica: Dano aos poucos')), 'mouse na magia: dica em português simples');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\n1.20.1 (addon no Bruxo do amigo):');
ok(json<string>('RafonCompanionDados.classe') === 'PRIEST' && json<string>('RafonCompanionDados.quests[5626].cl') === 'PRIEST', 'dados dizem que são de Sacerdote (e quais quests são só de Sacerdote)');
rodar(`UnitClass = function() return "Bruxo", "WARLOCK" end RafonCompanionDados.ajustado = nil RafonCompanion.ajustarDadosDaClasse()`, 'vira bruxo');
ok(json<boolean>('RafonCompanion.outraClasse') === true && json<unknown>('RafonCompanionDados.quests[5626]') === null && json<number>('#RafonCompanionDados.magias') === 0, 'no Bruxo: some a quest de Sacerdote e as magias de Sacerdote');
ok(json<unknown>('RafonCompanionDados.quests[224]') !== null, 'no Bruxo: as quests normais continuam');
rodar(`_SAIDA = {} _ANTES = _BARRA[1] and _BARRA[1][2] SlashCmdList.RAFONCOMPANION("barra")`, 'barra bruxo');
ok(json<string[]>('_SAIDA').some((l) => l.includes('só conhece as magias de Sacerdote')) && json<number>('_BARRA[1] and _BARRA[1][2]') === json<number>('_ANTES'), 'no Bruxo: /rafon barra não mexe na barra');
ok(limpa(json<string>('RafonCompanion.checklistNivel(14)')).includes('Passar no treinador da sua classe'), 'no Bruxo: checklist manda para o treinador da classe dele');
rodar(`_TOOLTIP_LINHAS = {} RafonCompanion.tooltipItem(GameTooltip, "item:robeVelha")`, 'tooltip bruxo');
ok(!Object.values(json<Record<string, string>>('_TOOLTIP_LINHAS')).map(limpa).some((l) => l.includes('Sacerdote')), 'no Bruxo: o balão do item não fala de Sacerdote');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\n1.21.0 (bonequinho do equipamento):');
rodar(`RafonCompanion.outraClasse = nil UnitClass = function() return "Sacerdote", "PRIEST" end _VESTIDO[11] = "item:anel" RafonCompanion.atualizarBoneco()`, 'boneco');
ok(json<number>('(RafonCompanion.notaItem("item:robeVelha", 11))') === 12, 'toga branca fraca de nível 1 no nível 11: nota 12/100');
ok(json<number>('(RafonCompanion.notaItem("item:anel", 11))') === 66, 'anel verde de nível 12 com Vigor: nota 66/100');
ok(json<number>('(RafonCompanion.notaEquipamento())') === 6, 'nota geral conta as peças vazias como 0 (anel só conta porque está usando)');
ok(json<boolean>('RafonBoneco._shown') === true && limpa(json<string>('RafonBoneco.titulo._texto')) === 'Equipamento 6/100', 'bonequinho aparece com a nota geral');
ok(limpa(json<string>('RafonBoneco.dica._texto')).startsWith('Trocar primeiro: '), 'diz qual peça trocar primeiro');
const notaPeito = json<string>('(function() for _, b in ipairs(RafonBoneco.slots) do if b.slot == 5 then return b.nota._texto end end end)()');
ok(limpa(notaPeito) === '12', 'cada peça mostra a sua nota em cima do ícone');
rodar(`RafonCompanion.definirOpcao("boneco", false)`, 'desliga boneco');
ok(json<boolean>('RafonBoneco._shown') === false, 'caixinha "Bonequinho do equip." esconde o boneco');
rodar(`RafonCompanion.definirOpcao("boneco", true) _VESTIDO[11] = nil`, 'religa boneco');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\n1.22.0 (nome e carinha no boneco + minimapa quadrado):');
rodar(`RafonCompanion.atualizarBoneco()`, 'nome boneco');
ok(json<string>('RafonBoneco.nome._texto') === 'Rafon Bruxo', 'em cima do boneco: "Rafon Bruxo"');
rodar(`SlashCmdList.RAFONCOMPANION("apelido o grande rafon")`, 'apelido');
ok(json<string>('RafonBoneco.nome._texto') === 'O Grande Rafon', '/rafon apelido troca o nome do boneco');
rodar(`SlashCmdList.RAFONCOMPANION("apelido")`, 'apelido padrão');
ok(json<string>('RafonBoneco.nome._texto') === 'Rafon Bruxo', '/rafon apelido sem nada volta ao padrão');
rodar(`Minimap = CreateFrame("Minimap", "Minimap") MinimapBorder = Minimap:CreateTexture() RafonCompanion.ajustarMinimapa(true)`, 'minimapa');
ok(json<string>('GetMinimapShape()') === 'SQUARE' && json<boolean>('RafonMinimapaBorda._shown') === true, 'minimapa quadrado com borda dourada');
rodar(`SlashCmdList.RAFONCOMPANION("minimapa maior")`, 'maior');
ok(json<number>('RafonCompanionDB.ui.minimapaEscala') === 1.3, '/rafon minimapa maior aumenta (130%)');
rodar(`RafonCompanion.definirOpcao("minimapa", false)`, 'redondo');
ok(json<string>('GetMinimapShape()') === 'ROUND' && json<boolean>('RafonMinimapaBorda._shown') === false, 'caixinha desligada: minimapa volta a ser redondo');
rodar(`RafonCompanion.definirOpcao("minimapa", true) InCombatLockdown = function() return true end RafonCompanion.definirOpcao("minimapa", false) InCombatLockdown = function() return false end`, 'combate');
ok(json<string>('GetMinimapShape()') === 'SQUARE', 'em combate não mexe no minimapa');
rodar(`_disparar("PLAYER_REGEN_ENABLED")`, 'saiu do combate');
ok(json<string>('GetMinimapShape()') === 'ROUND', 'ajusta quando a luta acaba');
rodar(`RafonCompanion.definirOpcao("minimapa", true)`, 'religa');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\n1.24.0 (ficha e acontecimentos para a Linha do Tempo):');
rodar(
  `
  UnitStat = function(u, i) local v = ({ 20, 18, 25, 41, 39 })[i] return v, v, 0, 0 end
  UnitArmor = function() return 120, 135 end
  UnitHealthMax = function() return 300 end
  UnitPowerMax = function() return 520 end
  GetSpellBonusDamage = function(escola) if escola == 6 then return 12 end return 3 end
  GetSpellBonusHealing = function() return 9 end
  GetSpellCritChance = function() return 2.3456 end
  RafonCompanion.registrar("teste ficha")`,
  'ficha',
);
const ficha = json<Qualquer>('RafonCompanionDB.personagens.Rafon.ficha');
ok(
  ficha?.intelecto === 41 && ficha.espirito === 39 && ficha.vigor === 25 && ficha.armadura === 135 && ficha.vida === 300 && ficha.mana === 520 && ficha.danoMagico === 12 && ficha.cura === 9 && ficha.critico === 2.35,
  `ficha lida da API (${JSON.stringify(ficha)})`,
);
rodar(`local real = issecretvalue issecretvalue = function(v) return v == 300 end RafonCompanion.registrar("secreto") issecretvalue = real`, 'vida secreta');
ok(json('RafonCompanionDB.personagens.Rafon.ficha.vida') === null && json<number>('RafonCompanionDB.personagens.Rafon.ficha.mana') === 520, 'valor secreto fica sem anotar (o resto continua)');
rodar(
  `
  _VESTIDO[5] = "item:robeVelha"
  _disparar("PLAYER_ENTERING_WORLD", false, true)
  _disparar("PLAYER_LEVEL_UP", 12)
  _disparar("QUEST_TURNED_IN", 418, 900, 250)
  _disparar("PLAYER_DEAD")
  _VESTIDO[5] = "item:robeNova"
  _disparar("PLAYER_EQUIPMENT_CHANGED", 5, true)
  GetRealZoneText = function() return "Pantanal" end
  _disparar("ZONE_CHANGED_NEW_AREA")
  _disparar("ZONE_CHANGED_NEW_AREA")
  _rodarTimers()
  RafonCompanion.registrar("acontecimentos")`,
  'acontecimentos',
);
const evs = json<Qualquer[]>('RafonCompanionDB.personagens.Rafon.eventos') ?? [];
const ultimoEv = (t: string) => [...evs].reverse().find((e) => e.t === t);
ok(ultimoEv('nivel')?.v === 12 && typeof ultimoEv('nivel')?.em === 'number', 'anota "subiu de nível" com horário');
ok(ultimoEv('quest')?.id === 418 && ultimoEv('quest')?.xp === 900 && ultimoEv('quest')?.din === 250, 'anota a quest entregue com XP e dinheiro');
ok(ultimoEv('morte')?.z === 'Loch Modan', 'anota a morte com a zona');
ok(ultimoEv('peca')?.s === 5 && ultimoEv('peca')?.de === 'Toga Gasta' && ultimoEv('peca')?.para === 'Toga do Aprendiz', 'anota a peça trocada (de → para)');
ok(evs.filter((e) => e.t === 'zona' && e.z === 'Pantanal').length === 1, 'zona nova anotada uma vez só');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\n1.25.0 (quadrinho "Bicho do amigo"):');
rodar(
  `
  RegisterUnitWatch = function(f) f._watch = true end
  UnregisterUnitWatch = function(f) f._watch = false end
  local existe = UnitExists
  UnitExists = function(u) if u == "partypet1" then return true end return existe(u) end
  local nomeDe = UnitName
  UnitName = function(u) if u == "partypet1" then return "Hathvhug" end return nomeDe(u) end
  local nivelDe = UnitLevel
  UnitLevel = function(u) if u == "partypet1" then return 11 end return nivelDe(u) end
  _VIDA_BICHO = 120
  UnitHealth = function(u) if u == "partypet1" then return _VIDA_BICHO end return 100 end
  UnitHealthMax = function(u) if u == "partypet1" then return 300 end return 100 end
  RafonCompanion.aplicarBicho()
  _disparar("UNIT_HEALTH", "partypet1")`,
  'bicho',
);
ok(json<string>('RafonBicho1._attr.unit') === 'partypet1' && json<string>('RafonBicho1._attr.type1') === 'target', 'quadro do jogo para o bicho do grupo: clique seleciona o bicho');
ok(json<boolean>('RafonBicho1._watch') === true && json<number>('#RafonCompanion.bichos') === 4, 'o jogo mostra/esconde sozinho (até 4 bichos no grupo)');
ok(
  json<number>('RafonBicho1.barra._valor') === 120 && json<number>('RafonBicho1.barra._max') === 300 && json<string>('RafonBicho1.vida._texto') === '120 / 300',
  `barra e número da vida (${json<string>('RafonBicho1.vida._texto')})`,
);
ok(limpa(json<string>('RafonBicho1.nome._texto')) === 'Hathvhug  nv 11' && json<number[]>('RafonBicho1.barra._cor')[1] === 0.72, 'nome, nível e cor amarela com 40% de vida');
rodar(`local real = issecretvalue issecretvalue = function(v) return v == 90 end _VIDA_BICHO = 90 _disparar("UNIT_HEALTH", "partypet1") issecretvalue = real`, 'vida secreta');
ok(json<number>('RafonBicho1.barra._valor') === 90 && json<string>('RafonBicho1.vida._texto') === '', 'vida secreta: a barra recebe o valor direto, sem número e sem erro');
rodar(`RafonCompanion.definirOpcao("bicho", false)`, 'desliga');
ok(json<boolean>('RafonBicho1._watch') === false && json<boolean>('RafonBicho1._shown') === false, 'caixinha desligada esconde o quadrinho');
rodar(`InCombatLockdown = function() return true end RafonCompanion.definirOpcao("bicho", true)`, 'liga em combate');
ok(json<boolean>('RafonBicho1._watch') === false, 'em combate não mexe (quadro protegido do jogo)');
rodar(`InCombatLockdown = function() return false end _disparar("PLAYER_REGEN_ENABLED")`, 'fim do combate');
ok(json<boolean>('RafonBicho1._watch') === true, 'liga quando a luta acaba');
rodar(`SlashCmdList.RAFONCOMPANION("bicho")`, '/rafon bicho');
ok(json<boolean>('RafonCompanion.opcao("bicho")') === false, '/rafon bicho liga e desliga');
rodar(`SlashCmdList.RAFONCOMPANION("bicho")`, '/rafon bicho de novo');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, 'nenhum erro anotado');

console.log('\n1.26.0 (Rota do dia + durabilidade no boneco):');
rodar(
  `
  RafonCompanion.definirOpcao("rotaSeta", true)
  _NIVEL = 15
  _POS = { mapa = 1432, x = 0.30, y = 0.45 }
  _DIARIO_ROTA = {
    { id = 416, titulo = "Caça ao rato", nivel = 11, completa = true, objetivos = {} },
    { id = 307, titulo = "Patas nojentas", nivel = 15, completa = false, objetivos = { { texto = "Pata de Ratatúnel: 3/8", feito = false } } },
  }
  RafonCompanion.diarioDeQuests = function() return _DIARIO_ROTA end
  RafonCompanion.questsConcluidas = function() return {} end
  C_QuestLog.GetQuestsOnMap = function(m) if m == 1432 then return { { questID = 307, x = 0.26, y = 0.20 } } end return {} end
  _disparar("QUEST_LOG_UPDATE")
  _ROTA = RafonCompanion.rota(true)
  _AVISOS_ROTA = {}
  local avisarReal = RafonCompanion.avisar
  RafonCompanion.avisar = function(chave, texto, ...) _AVISOS_ROTA[#_AVISOS_ROTA + 1] = texto return avisarReal(chave, texto, ...) end`,
  'rota',
);
const rota = json<Qualquer>('{ n = #_ROTA.paradas, nome1 = _ROTA.paradas[1].nome, a1 = _ROTA.paradas[1].acoes[1].tipo, id1 = _ROTA.paradas[1].acoes[1].id, a2 = _ROTA.paradas[1].acoes[2] and _ROTA.paradas[1].acoes[2].tipo, id2 = _ROTA.paradas[1].acoes[2] and _ROTA.paradas[1].acoes[2].id, xp = _ROTA.xp, dificeis = _ROTA.dificeis }');
ok(rota.n >= 3 && rota.nome1 === 'Montanhista Kadrell', `1ª parada = a mais perto (${rota.nome1}), ${rota.n} paradas`);
ok(rota.a1 === 'entregar' && rota.id1 === 416 && rota.a2 === 'pegar' && rota.id2 === 1339, 'no mesmo NPC: entrega primeiro, depois pega a próxima');
ok(json<boolean>('(function() for _, p in ipairs(_ROTA.paradas) do if p.objetivo and p.acoes[1].id == 307 then return true end end return false end)()'), 'fazer o objetivo vai para a área marcada pelo jogo');
ok(rota.xp >= 875 + 1350 + 550 && rota.dificeis >= 1, `XP da rota (${rota.xp}) e quests difíceis de fora (${rota.dificeis})`);
const alvoRota = json<Qualquer>('RafonCompanion.alvoInfo()');
ok(alvoRota?.id === 416 && alvoRota.tipo === 'rc' && alvoRota.parada === 1 && alvoRota.total === rota.n, 'a seta segue a rota (parada 1, entregar)');
rodar(`RafonCompanion.alternarPainel(true) RafonCompanion.trocarAba("rota")`, 'aba rota');
const cabRota = limpa(json<string>('RafonCompanion.painel.rotaCabeca._texto'));
const p1 = limpa(json<string>('RafonCompanion.painel.rotaParadas[1].texto._texto'));
ok(cabRota.startsWith('ROTA DO DIA') && cabRota.includes('Se fizer tudo: +'), `aba Rota: resumo com o XP (${cabRota.split('\n')[1]})`);
ok(p1.includes('1. Montanhista Kadrell') && p1.includes('Entregar: Caça ao rato') && p1.includes('Pegar: Uma tarefa do Montanhista Lançatroz'), 'aba Rota: parada com as ações');
ok(json<boolean>('RafonCompanion.painel.rotaParadas[1]._shown') === true && json<boolean>('RafonCompanion.painel.quest._shown') === false, 'só a aba Rota aparece');
// 1.27.0: plano completo, pouco XP, tempo, linha no mapa e cartões que cabem no painel
ok(json<boolean>('(function() for _, a in ipairs(_ROTA.poucoXp) do if a.id == 6387 then return true end end return false end)()') && !json<boolean>('(function() for _, p in ipairs(_ROTA.paradas) do for _, a in ipairs(p.acoes) do if a.id == 6387 then return true end end end return false end)()'), 'quest de nível 10 no nível 15 vai para "vale pouco XP", fora das paradas');
if (process.argv.includes('--mostrar-rota')) console.log(`${cabRota}\n${p1}\n${limpa(json<string>('RafonCompanion.painel.rotaParadas[2].texto._texto'))}`);
ok(p1.includes('Faça: ') && p1.includes('Entregue: Montanhista Lançatroz') && p1.includes('+550 XP'), `pegar mostra o plano completo: objetivo, onde entregar e XP`);
ok(limpa(json<string>('RafonCompanion.painel.rotaRodape._texto')).includes('PODE PULAR'), 'rodapé lista as quests que podem pular (pouco XP)');
rodar(`RafonCompanion.ritmoXp = function() return { xph = 6000, fonte = "media" } end RafonCompanion.atualizarPainel()`, 'ritmo');
ok(limpa(json<string>('RafonCompanion.painel.rotaCabeca._texto')).includes('rota de ~') && limpa(json<string>('RafonCompanion.painel.rotaCabeca._texto')).includes('ritmo médio'), `tempo estimado da rota (${limpa(json<string>('RafonCompanion.painel.rotaCabeca._texto')).split('\n')[1]})`);
const mostradas = json<number>('(function() local n = 0 for _, b in ipairs(RafonCompanion.painel.rotaParadas) do if b._shown then n = n + 1 end end return n end)()');
ok(mostradas >= 1 && mostradas < rota.n && limpa(json<string>('RafonCompanion.painel.rotaRodape._texto')).includes('aumente o painel'), `só os cartões que cabem no painel (${mostradas} de ${rota.n})`);
rodar(`WorldMapFrame.ScrollContainer.Child.CreateLine = function(self) return CreateFrame("Line") end RafonCompanion.atualizarMapaMundi()`, 'linha no mapa');
ok(json<number>('RafonCompanion.linhasRotaVisiveis') >= 1, `mapa-múndi: linha ligando as paradas (${json<number>('RafonCompanion.linhasRotaVisiveis')} trechos)`);
rodar(`RafonCompanion.painel.rotaParadas[2]._scripts.OnClick(RafonCompanion.painel.rotaParadas[2])`, 'clica parada 2');
const alvo2 = json<Qualquer>('RafonCompanion.alvoInfo()');
ok(alvo2?.manual === true && alvo2.id === json<number>('_ROTA.paradas[2].acoes[1].id'), 'clicar numa parada aponta a seta para ela');
rodar(`RafonCompanion.painel.rotaParadas[2]._scripts.OnClick(RafonCompanion.painel.rotaParadas[2])`, 'clica de novo');
ok(json<boolean>('RafonCompanion.alvoInfo().manual') === false, 'clicar de novo volta a seguir a rota');
ok(json<boolean>('(function() for _, m in ipairs(RafonCompanion.marcadores()) do if m.numero == 1 and m.l.x == _ROTA.paradas[1].l.x then return true end end return false end)()'), 'mapa: paradas numeradas');
rodar(
  `
  RafonCompanion.conferirRota()
  _DIARIO_ROTA = { { id = 307, titulo = "Patas nojentas", nivel = 15, completa = false, objetivos = {} }, { id = 1339, titulo = "Uma tarefa", nivel = 15, completa = false, objetivos = {} } }
  RafonCompanion.questsConcluidas = function() return { 6387, 416 } end
  _disparar("QUEST_LOG_UPDATE")
  RafonCompanion.conferirRota()`,
  'parada feita',
);
const avisosRota = json<string[]>('_AVISOS_ROTA') ?? [];
ok(avisosRota.some((t) => t.startsWith('Parada feita! Próxima:')), `aviso de parada feita (${avisosRota[0]})`);
rodar(`_DIARIO_ROTA = {} _POS.mapa = 9999 _disparar("QUEST_LOG_UPDATE") RafonCompanion.conferirRota()`, 'fim da rota');
ok((json<string[]>('_AVISOS_ROTA') ?? []).some((t) => t.startsWith('Rota feita!') && t.includes('estalagem')), 'aviso de fim da rota com a dica da estalagem');
rodar(`_POS.mapa = 1432`, 'volta mapa');

console.log('\n1.28.0 (seta maior + mapa com medalhas, tracejado e quadro da rota):');
rodar(`_POS = { mapa = 1432, x = 0.30, y = 0.45 } _disparar("QUEST_LOG_UPDATE") RafonCompanion.mostrarSeta(true) RafonCompanion.atualizarSeta() _rodarTimers() RafonCompanion.atualizarSeta()`, 'seta longe');
ok(/andando/.test(limpa(json<string>('RafonCompanion.seta.info._texto'))), `seta mostra o tempo andando (${limpa(json<string>('RafonCompanion.seta.info._texto'))})`);
rodar(`SlashCmdList.RAFONCOMPANION("seta maior")`, 'seta maior');
ok(json<number>('RafonCompanionDB.ui.seta.escala') === 1.6, '/rafon seta maior aumenta a seta (160%)');
rodar(`SlashCmdList.RAFONCOMPANION("seta menor")`, 'seta menor');
ok(json<number>('RafonCompanionDB.ui.seta.escala') === 1.4, '/rafon seta menor diminui');
rodar(`local l = RafonCompanion.alvoInfo().l _POS = { mapa = l.m, x = l.x / 100, y = l.y / 100 } RafonCompanion.atualizarSeta()`, 'chegou');
ok(limpa(json<string>('RafonCompanion.seta.texto._texto')) === 'Chegou!' && json<boolean>('RafonCompanion.seta.brilho._shown') === true, 'ao chegar: "Chegou!" com brilho');
rodar(`_POS = { mapa = 1432, x = 0.30, y = 0.45 } RafonCompanion.atualizarMapaMundi()`, 'mapa');
ok(json<number>('RafonCompanion.tracosVisiveis') >= 1, `mapa: tracejado de você até a parada 1 (${json<number>('RafonCompanion.tracosVisiveis')} traços)`);
ok(json<boolean>('RafonQuadroRota._shown') === true && limpa(json<string>('RafonQuadroRota.linhas[1].texto._texto')).startsWith('1. '), `mapa: quadro da rota no canto (${limpa(json<string>('RafonQuadroRota.linhas[1].texto._texto'))})`);
ok(limpa(json<string>('RafonQuadroRota.resumo._texto')).includes('XP'), 'quadro mostra paradas, XP e tempo');
rodar(`RafonQuadroRota.linhas[2]._scripts.OnClick(RafonQuadroRota.linhas[2])`, 'clica no quadro');
ok(json<boolean>('RafonCompanion.alvoInfo().manual') === true, 'clicar no quadro do mapa aponta a seta');
rodar(`RafonQuadroRota.linhas[2]._scripts.OnClick(RafonQuadroRota.linhas[2])`, 'volta');

console.log('\n1.29.0 (seta mais alta, medalha ao lado do "?" do jogo, cartão sem quebra torta):');
ok(json<number>('RafonCompanionDB.ui.seta.posVersao') === 2, 'seta volta uma vez para o lugar novo, mais alto');
rodar(
  `
  _DIARIO_ROTA = { { id = 416, titulo = "Caça ao rato", nivel = 11, completa = true, objetivos = {} } }
  _disparar("QUEST_LOG_UPDATE")
  RafonCompanion.rota(true)
  RafonCompanion.trocarAba("rota")
  RafonCompanion.atualizarPainel()`,
  'rota com entrega',
);
ok(json<boolean>('(function() for _, m in ipairs(RafonCompanion.marcadores()) do if m.numero == 1 then return m.aoLado == true end end return false end)()'), 'medalha da parada com entrega fica ao lado do "?" do jogo');
const balao1 = (json<string[]>('RafonCompanion.painel.rotaParadas[1].completo') ?? []).map(limpa).join(' | ');
ok(balao1.includes('Entregar: Caça ao rato') && balao1.includes('Faça') === false && balao1.length > 20, `balão do cartão com o texto inteiro (${balao1.slice(0, 120)})`);
// 1.29.1: o cartão mostra TODAS as linhas (na 1.29.0 só aparecia a primeira)
const linhasCartao = json<string[]>('(function() local r = {} for _, l in ipairs(RafonCompanion.painel.rotaParadas[1].linhas) do if l._shown then r[#r + 1] = l._texto end end return r end)()') ?? [];
ok(linhasCartao.length >= 2 && limpa(linhasCartao[0]).includes('1. Montanhista Kadrell') && limpa(linhasCartao[1]).includes('Entregar: Caça ao rato'), `cartão com uma linha por ação (${linhasCartao.length} linhas)`);
ok(json<number>('RafonCompanion.painel.rotaParadas[1]._h') === linhasCartao.length * 15 + 2, 'altura do cartão = número de linhas');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, `nenhum erro anotado ${JSON.stringify(json('RafonCompanionDB.erros'))}`);

rodar(
  `
  _VESTIDO[5] = "item:robeVelha"
  _VESTIDO[7] = "item:robeNova"
  GetInventoryItemDurability = function(slot) if slot == 5 then return 20, 50 end if slot == 7 then return 0, 40 end return nil end
  RafonCompanion.definirOpcao("boneco", true)
  RafonCompanion.atualizarBoneco()
  function _DUR(slot) for _, b in ipairs(RafonCompanion.boneco.slots) do if b.slot == slot then return b.dur and b.dur.estado end end end`,
  'durabilidade',
);
ok(json<string>('_DUR(5)') === 'gasto' && json<string>('_DUR(7)') === 'quebrado', 'boneco: peça a 40% fica laranja, peça quebrada fica vermelha');
ok(limpa(json<string>('RafonCompanion.boneco.dica._texto')).startsWith('Conserte no ferreiro: 1 peça'), 'boneco: avisa para consertar');
rodar(`GetInventoryItemDurability = function() return 50, 50 end _disparar("UPDATE_INVENTORY_DURABILITY")`, 'consertou');
ok(json<string>('_DUR(5)') === 'ok' && !limpa(json<string>('RafonCompanion.boneco.dica._texto')).startsWith('Conserte'), 'consertou: volta ao normal sozinho');
rodar(`_VESTIDO[7] = nil`, 'limpa');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, `nenhum erro anotado ${JSON.stringify(json('RafonCompanionDB.erros'))}`);

console.log('\n1.30.0 (árvore de talentos completa, só leitura):');
rodar(
  `
  C_ClassTalents = { GetActiveConfigID = function() return 1 end }
  C_Traits = {
    GetConfigInfo = function() return { treeIDs = { 10 } } end,
    GetTreeNodes = function() return { 1, 2, 3 } end,
    GetNodeInfo = function(cfg, n)
      if n == 1 then return { posX = 1800, posY = 1200, activeRank = 2, maxRanks = 2, entryIDs = { 101 }, visibleEdges = { { targetNode = 2 } } } end
      if n == 2 then return { posX = 1800, posY = 1800, activeRank = 0, maxRanks = 5, entryIDs = { 102 } } end
      return { posX = 9000, posY = 1200, activeRank = 0, maxRanks = 5, entryIDs = { 103 }, isVisible = false }
    end,
    GetEntryInfo = function(cfg, e) return { definitionID = e + 100 } end,
    GetDefinitionInfo = function(d) return { spellID = d * 10 } end,
    GetTreeCurrencyInfo = function() return { { quantity = 1 } } end,
  }
  C_Spell = {
    GetSpellName = function(id) return ({ [2010] = "Especialização em Varinha", [2020] = "Força Mental" })[id] or "?" end,
    GetSpellDescription = function(id) if id == 2010 then return "Aumenta o dano da varinha." end return "" end,
  }
  _disparar("TRAIT_CONFIG_UPDATED")
  RafonCompanion.registrar("arvore")`,
  'arvore',
);
const arv = json<Qualquer>('RafonCompanionDB.personagens.Rafon.arvoreTalentos');
const no1 = arv?.nos?.[0];
ok(arv?.nos?.length === 2 && arv.arvoreID === 10, `anota os talentos visíveis da árvore (${arv?.nos?.length})`);
ok(no1?.nome === 'Especialização em Varinha' && no1.pontos === 2 && no1.max === 2 && no1.x === 1800 && no1.y === 1200 && no1.spell === 2010, 'cada talento com nome, pontos, máximo, posição e magia');
ok(no1?.desc === 'Aumenta o dano da varinha.' && no1.libera?.[0] === 2 && arv.nos[1].desc === undefined, 'o que faz e o que libera (descrição vazia fica de fora)');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, `nenhum erro anotado ${JSON.stringify(json('RafonCompanionDB.erros'))}`);
// Guia de talentos: a árvore do jogo com os pontos que o Rafa tinha (nós reais do WoW Forever)
rodar(dadosLua, 'dados de Sacerdote de novo (o teste do Bruxo apagou a build)');
rodar(
  `
  _NOS = {
    [105850] = { 2, 2, 1620, 2130 }, [105849] = { 2, 5, 2220, 2130 }, [110853] = { 1, 5, 1020, 2130 }, [105837] = { 1, 5, 2220, 2730 },
    [110852] = { 1, 3, 2220, 3330 }, [105833] = { 0, 5, 10280, 2130 },
  }
  C_Traits.GetTreeNodes = function() local r = {} for id in pairs(_NOS) do r[#r + 1] = id end table.sort(r) return r end
  C_Traits.GetNodeInfo = function(cfg, n) local x = _NOS[n] return { posX = x[3], posY = x[4], activeRank = x[1], maxRanks = x[2], entryIDs = { n } } end
  C_Traits.GetEntryInfo = function(cfg, e) return { definitionID = e } end
  C_Traits.GetDefinitionInfo = function(d) return { spellID = d } end
  C_Spell.GetSpellName = function(id) return ({ [105850] = "Especialização em Varinha", [105849] = "Disciplinas Gêmeas", [110853] = "Poder na Luz", [105837] = "Força Mental", [110852] = "Precisão Sagrada", [105833] = "Transfusão de Espírito" })[id] end
  local janela = CreateFrame("Frame", "TalentFrame")
  local botao = CreateFrame("Button", nil, janela)
  botao.nodeID = 105833
  botao.GetChildren = function() return nil end
  janela.GetChildren = function() return botao end
  RafonCompanion.atualizarGuiaTalentos()`,
  'guia de talentos',
);
const passoT = json<Qualquer>('RafonCompanion.passoDaBuild()');
ok(passoT?.t === 'Transfusão de Espírito' && passoT.p === 1 && passoT.no === 105833, `próximo ponto pelos pontos de verdade: ${passoT?.t} ${passoT?.p}`);
const guiaT = limpa(json<string>('RafonGuiaTalentos.texto._texto'));
ok(json<boolean>('RafonGuiaTalentos._shown') === true && guiaT.includes('Ponha o ponto aqui:') && guiaT.includes('Transfusão de Espírito  1/5') && guiaT.includes('Magia Sombria, linha 1'), 'quadro do lado da janela de Talentos com o próximo ponto');
ok(guiaT.includes('DEPOIS') && guiaT.includes('Palavra Sombria Aprimorada: Dor'), 'quadro mostra os próximos pontos');
ok(guiaT.includes('Fora da build: Precisão Sagrada (1)'), 'avisa ponto fora da build');
ok(json<boolean>('RafonBrilhoTalento._shown') === true && json<boolean>('RafonCompanion.guiaAchouBotao') === true, 'brilho dourado no ícone do talento certo');
ok(json<Qualquer>('RafonCompanion.proximoTalento()')?.t === 'Transfusão de Espírito', 'aviso de ponto livre usa a build nova');
rodar(`TalentFrame:Hide() RafonCompanion.atualizarGuiaTalentos()`, 'fecha janela');
ok(json<boolean>('RafonGuiaTalentos._shown') === false && json<boolean>('RafonBrilhoTalento._shown') === false, 'fechou a janela de Talentos: o quadro some');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, `nenhum erro anotado ${JSON.stringify(json('RafonCompanionDB.erros'))}`);

console.log('\n1.31.0 ("Vale a pena?" ao pegar ou abrir uma quest):');
const vale = (id: number) => json<Qualquer>(`RafonCompanion.valeAPena(${id})`);
rodar(`_NIVEL = 15`, 'nível 15');
ok(vale(255)?.selo === 'depois' && vale(255).motivos[0].includes('volte no nível 17'), `quest 4 níveis acima: deixe para depois (${vale(255)?.motivos?.[0]})`);
ok(vale(1339)?.selo === 'vale' && vale(1339).motivos.some((m: string) => m.includes('XP cheio')), 'quest no seu nível: vale a pena (XP cheio)');
ok(vale(291)?.selo === 'pular' && vale(291).motivos.some((m: string) => m.includes('pouco XP')), 'quest opcional 5 níveis abaixo sem recompensa boa: pode pular');
ok(vale(6387)?.selo === 'vale' && vale(6387).motivos[0].startsWith('Rota principal'), 'quest da rota principal vale a pena mesmo de nível baixo');
ok(vale(99999)?.selo === undefined && vale(99999).motivos[0].includes('não conhece'), 'quest fora do mapa: sem selo, avisa que o app não conhece');
rodar(`CreateFrame("Frame", "QuestFrame") GetQuestID = function() return 255 end _disparar("QUEST_DETAIL")`, 'npc oferece');
ok(json<boolean>('RafonValeAPena._shown') === true && limpa(json<string>('RafonValeAPena.titulo._texto')) === 'DEIXE PARA DEPOIS', 'NPC oferece a quest: o quadrinho aparece do lado');
rodar(`_disparar("QUEST_FINISHED")`, 'fecha npc');
ok(json<boolean>('RafonValeAPena._shown') === false, 'fechou a conversa: o quadrinho some');
rodar(`QuestFrame:Hide() CreateFrame("Frame", "QuestLogFrame") C_QuestLog.GetSelectedQuest = function() return 418 end RafonCompanion.conferirDiarioVale()`, 'diário');
ok(json<boolean>('RafonValeAPena._shown') === true && limpa(json<string>('RafonValeAPena.titulo._texto')) === 'VALE A PENA AGORA', 'quest aberta no diário também ganha o selo');
rodar(`QuestLogFrame:Hide() RafonCompanion.conferirDiarioVale()`, 'fecha diário');
ok(json<boolean>('RafonValeAPena._shown') === false, 'fechou o diário: o quadrinho some');
rodar(`RafonCompanion.definirOpcao("valeAPena", false) GetQuestID = function() return 1339 end _disparar("QUEST_DETAIL")`, 'desligado');
ok(json<boolean>('RafonValeAPena._shown') === false, 'caixinha "Vale a pena?" desligada: não aparece');
rodar(`RafonCompanion.definirOpcao("valeAPena", true) RafonCompanion.rota(true) RafonCompanion.trocarAba("rota") RafonCompanion.atualizarPainel()`, 'rota com selo');
const rotaTxt = limpa(json<string[]>('(function() local r = {} for _, b in ipairs(RafonCompanion.painel.rotaParadas) do r[#r + 1] = b.texto._texto end return r end)()').join('\n'));
ok(/(VALE|DEPOIS|PULAR) +Pegar: /.test(rotaTxt), 'paradas da Rota com a etiqueta grande antes de cada "Pegar"');
ok(json<boolean>('(function() for _, b in ipairs(RafonCompanion.painel.rotaParadas) do if b.selo == "vale" then return true end end return false end)()'), 'faixa do cartão com a cor do selo (verde = vale)');
ok(!rotaTxt.includes('Mercenários') && limpa(json<string>('RafonCompanion.painel.rotaRodape._texto')).includes('PARA DEPOIS') && limpa(json<string>('RafonCompanion.painel.rotaRodape._texto')).includes('Mercenários (volte no 17)'), 'quest 3+ acima sai da rota e vai para "PARA DEPOIS" com o nível para voltar');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, `nenhum erro anotado ${JSON.stringify(json('RafonCompanionDB.erros'))}`);

console.log('\n1.32.0 (serviços das cidades no mapa e /rafon ir):');
if (fs.existsSync(path.join(raiz, 'data', 'meta', 'servicos-cidades.json'))) {
  const reais = json<Qualquer[]>('RafonCompanionDados.servicos') ?? [];
  ok(reais.length > 50 && reais.every((s) => s.m && s.x >= 0 && s.x <= 100 && s.t && s.n && s.d), `dados reais: ${reais.length} serviços com mapa, coordenada, nome e o que faz`);
  ok(reais.some((s) => s.c === 'leilao' && s.zn === 'Altaforja') && reais.some((s) => s.c === 'correio') && reais.some((s) => s.t === 'Treinador de Sacerdote'), 'dados reais: leilão de Altaforja, correio e treinador de Sacerdote');
  ok(reais.some((s) => s.c === 'transmog' && s.zn === 'Ventobravo' && s.v !== false && Math.abs(s.x - 48) < 1 && Math.abs(s.y - 84.5) < 1), 'dados reais: Transmogrificador de Ventobravo confirmado no Wowhead Forever (48, 84,5)');
  // 1.32.4: Ventobravo usa o mapa do WoW Forever (banco 64,80; no Classic seria 57,72)
  const bancoVb = reais.find((s) => s.c === 'banco' && s.zn === 'Ventobravo');
  ok(!!bancoVb && bancoVb.x > 62 && bancoVb.y > 78, `dados reais: banco de Ventobravo na coordenada do Forever (${bancoVb?.x}, ${bancoVb?.y})`);
}
rodar(
  `
  _POS = { mapa = 1432, x = 0.30, y = 0.45 }
  RafonCompanionDados.servicos = {
    { c = "leilao", g = "comercio", t = "Leilão", d = "Compre e venda itens com outros jogadores.", n = "Leiloeiro Um, Leiloeira Dois", zn = "Loch Modan", m = 1432, x = 35, y = 48, v = true },
    { c = "correio", g = "comercio", t = "Caixa de correio", d = "Mande e receba cartas.", n = "Caixa de Correio", zn = "Loch Modan", m = 1432, x = 60, y = 80, v = true },
    { c = "correio", g = "comercio", t = "Caixa de correio", d = "Mande e receba cartas.", n = "Caixa de Correio", zn = "Loch Modan", m = 1432, x = 31, y = 46, v = true },
    { c = "classe", g = "treino", t = "Treinador de Mago", d = "Treinador de outra classe.", n = "Mago Fulano", zn = "Loch Modan", m = 1432, x = 36, y = 46, v = true },
    { c = "voo", g = "viagem", t = "Ponto de voo", d = "Viaje voando.", n = "Thorgrum Borrelson", zn = "Loch Modan", m = 1432, x = 33.9, y = 51.0, v = true },
    { c = "banco", g = "comercio", t = "Banco", d = "Guarde itens.", n = "Caixa Fulano", zn = "Altaforja", m = 1455, x = 35, y = 60, v = true },
  }
  RafonCompanion.recarregarServicos()
  _CONTA_SERV = function()
    local n, cats = 0, {}
    for _, m in ipairs(RafonCompanion.marcadores(true)) do
      if m.servico and m.l.m == 1432 then n = n + 1 cats[#cats + 1] = m.servico.c end
    end
    return { n = n, cats = table.concat(cats, ",") }
  end
  RafonCompanion.atualizarMapaMundi()`,
  'serviços',
);
const serv = json<Qualquer>('_CONTA_SERV()');
ok(serv.n === 4 && serv.cats.includes('leilao') && serv.cats.includes('classe') && !serv.cats.includes('banco'), `pinos dos serviços só no mapa aberto (${serv.cats})`);
ok(!serv.cats.includes('voo'), 'não repete o ponto de voo que já tem pino');
ok(json<number>('#RafonCompanion.marcadores()') < json<number>('#RafonCompanion.marcadores(true)'), 'minimapa não recebe os serviços (só o mapa M)');
const pinoLeilao = json<Qualquer>('(function() for _, m in ipairs(RafonCompanion.marcadores(true)) do if m.servico and m.servico.c == "leilao" then return { t = m.titulo, sub = m.sub, desc = m.desc, icone = m.icone } end end end)()');
ok(pinoLeilao?.t === 'Leilão' && pinoLeilao.sub === 'Leiloeiro Um, Leiloeira Dois' && pinoLeilao.desc.startsWith('Compre e venda') && pinoLeilao.icone.includes('Auctioneer'), 'pino mostra o que é, o nome dos NPCs e o que fazem');
rodar(`RafonCompanion.definirOpcao("servTreino", false)`, 'sem treinadores');
ok(!json<Qualquer>('_CONTA_SERV()').cats.includes('classe'), 'caixinha "Mapa: treinadores" desligada: some o treinador');
rodar(`RafonCompanion.definirOpcao("servTreino", true) RafonCompanion.definirOpcao("servicos", false)`, 'sem serviços');
ok(json<Qualquer>('_CONTA_SERV()').n === 0, 'caixinha "Serviços no mapa" desligada: nenhum pino de serviço');
rodar(`RafonCompanion.definirOpcao("servicos", true) _SAIDA = {} SlashCmdList.RAFONCOMPANION("ir leilão")`, 'ir leilao');
const alvoServ = json<Qualquer>('RafonCompanion.alvoInfo()');
ok(alvoServ?.tipo === 'servico' && alvoServ.q.n === 'Leilão' && json<string[]>('_SAIDA').some((l) => l.includes('seta apontando para Leilão (Leiloeiro Um, Leiloeira Dois)')), '/rafon ir leilão (com acento) aponta a seta para o leilão');
rodar(`RafonCompanion.atualizarSeta()`, 'seta serviço');
ok(limpa(json<string>('RafonCompanion.seta.nome._texto')) === 'Leilão: Leiloeiro Um, Leiloeira Dois', 'seta mostra o serviço e o NPC');
rodar(`SlashCmdList.RAFONCOMPANION("ir correio")`, 'ir correio');
ok(json<number>('RafonCompanion.alvoInfo().l.x') === 31, 'com duas caixas de correio, vai na mais perto');
rodar(`SlashCmdList.RAFONCOMPANION("ir mago")`, 'ir mago');
ok(json<string>('RafonCompanion.alvoInfo().q.n') === 'Treinador de Mago', '/rafon ir acha pelo nome do treinador');
rodar(`_SAIDA = {} SlashCmdList.RAFONCOMPANION("ir transmog")`, 'ir transmog');
ok(json<string[]>('_SAIDA').some((l) => l.includes('Transmogrificador é do WoW Forever')), 'transmog sem dado: explica e pede as coordenadas (não inventa)');
rodar(`_SAIDA = {} SlashCmdList.RAFONCOMPANION("ir")`, 'ir sozinho');
ok(json<Qualquer>('RafonCompanion.alvoServico()') === null && json<string[]>('_SAIDA').some((l) => l.includes('voltou para a rota')), '/rafon ir sozinho: a seta volta para a rota');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, `nenhum erro anotado ${JSON.stringify(json('RafonCompanionDB.erros'))}`);

console.log('\n1.32.2 (faixa do Coach não cobre a seta; guia de talentos sem erro):');
rodar(`RafonCompanion.mostrarSeta(true) RafonCompanion.seta.quadro:Show() RafonCompanion.posicionarAviso()`, 'aviso com seta');
ok(json<boolean>('RafonCompanion.aviso ~= nil') && json<string>('RafonCompanion.avisoAncora') === 'seta', 'com a seta na tela, a faixa do Coach fica embaixo dela');
rodar(`RafonCompanion.seta.quadro:Hide() RafonCompanion.posicionarAviso()`, 'aviso sem seta');
ok(json<string>('RafonCompanion.avisoAncora') === 'topo', 'sem a seta, a faixa volta para o topo');
rodar(
  `
  RafonCompanionDB.erros = {}
  RafonCompanion.esquecerJanelaTalentos()
  TalentFrame = nil
  _SEM_ISSHOWN = { GetName = function() return "AlgumaTalentCoisa" end }
  _JANELA_OK = CreateFrame("Frame", "OutraTalentJanela")
  _JANELA_OK._pai = UIParent
  EnumerateFrames = function(f) if f == nil then return _SEM_ISSHOWN elseif f == _SEM_ISSHOWN then return _JANELA_OK end return nil end
  _ACHADA = RafonCompanion.acharJanelaTalentos()`,
  'janela sem IsShown',
);
ok(json<string>('_ACHADA and _ACHADA:GetName()') === 'OutraTalentJanela', 'janela do jogo sem IsShown não quebra a procura da janela de Talentos');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, `nenhum erro anotado ${JSON.stringify(json('RafonCompanionDB.erros'))}`);

console.log('\n1.32.3 ("Vale a pena?" não fica preso na tela; botão X):');
rodar(
  `
  if QuestLogFrame then QuestLogFrame:Hide() end
  QuestFrame:Hide()
  CreateFrame("Frame", "QuestMapFrame")
  QuestMapFrame.IsVisible = function() return false end -- "ligado" dentro do mapa fechado
  C_QuestLog.GetSelectedQuest = function() return 418 end
  RafonCompanion.conferirDiarioVale()`,
  'diário dentro do mapa fechado',
);
ok(json<boolean>('RafonValeAPena._shown') === false, 'diário "ligado" dentro do mapa fechado: o quadrinho não aparece');
rodar(`QuestFrame:Show() GetQuestID = function() return 1339 end _disparar("QUEST_DETAIL")`, 'npc oferece de novo');
ok(json<boolean>('RafonValeAPena._shown') === true, 'NPC oferece a quest: aparece');
rodar(`RafonValeAPena.fechar._scripts.OnClick()`, 'clica no X');
ok(json<boolean>('RafonValeAPena._shown') === false, 'botão X fecha o quadrinho');
rodar(`_disparar("QUEST_DETAIL") QuestFrame:Hide() RafonCompanion.conferirDiarioVale()`, 'npc some sem evento');
ok(json<boolean>('RafonValeAPena._shown') === false, 'janela do NPC sumiu sem aviso do jogo: o quadrinho some também');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, `nenhum erro anotado ${JSON.stringify(json('RafonCompanionDB.erros'))}`);

console.log('\n1.33.0 (barras mais arrumadas: consumíveis em cima e nomes curtos):');
rodar(
  `
  InCombatLockdown = function() return false end
  RafonCompanion.outraClasse = nil
  for i = 1, 12 do CreateFrame("CheckButton", "MultiBarBottomRightButton" .. i) end
  local nomes = { [588] = "Fogo Interior", [1243] = "Palavra de Poder: Fortitude", [2053] = "Cura Inferior", [5019] = "Disparar",
    [594] = "Palavra Sombria: Dor", [777] = "Magia que o Rafa pôs" }
  C_Spell.GetSpellName = function(id) return nomes[id] end
  RafonCompanion.magiasConhecidas = function() return { { id = 588, nome = "Fogo Interior" }, { id = 1243, nome = "Palavra de Poder: Fortitude" },
    { id = 2053, nome = "Cura Inferior" }, { id = 594, nome = "Palavra Sombria: Dor" } } end
  C_Item.GetItemSpell = function(id)
    if id == 4536 then return "Comer" elseif id == 159 then return "Beber" elseif id == 118 then return "Healing Potion"
    elseif id == 2455 then return "Restaurar Mana" end
  end
  _BOLSA[0] = { 4536, 159, 6948, 118, 2455 }
  _BARRA[49] = { "spell", 588 } -- Fogo Interior repetido (também vai para o meio)
  _BARRA[51] = { "spell", 777 } -- magia que o Rafa pôs: fica
  _BARRA[52] = { "spell", 1243 } -- Fortitude repetida
  _BARRA[53] = { "item", 2672 } -- item qualquer do Rafa: fica
  _SAIDA = {}
  SlashCmdList.RAFONCOMPANION("barra")
`,
  'barra 1.33',
);
ok(slot(49)?.[1] === 118 && slot(50)?.[1] === 2455, 'barra de cima: poção de vida (49) e de mana (50), pelo nome do efeito (EN ou PT)');
ok(slot(51)?.[1] === 777 && slot(53)?.[1] === 2672, 'barra de cima: o que o Rafa pôs e não é repetido fica onde está');
ok(slot(52) === null && slot(70)?.[1] === 588 && slot(10)?.[1] === 1243, 'magia repetida sai da barra de cima (Fogo Interior e Fortitude ficam só embaixo/meio)');
ok(nome('MultiBarBottomRightButton1') === 'Vida' && nome('MultiBarBottomRightButton2') === 'Mana', 'barra de cima ganha nome: Vida e Mana');
ok(json<string[]>('_SAIDA').some((l) => l.includes('Em cima: poções')), 'mensagem explica as 3 barras');
rodar(`SlashCmdList.RAFONCOMPANION("barra desfazer")`, 'desfazer 1.33');
ok(slot(52)?.[1] === 1243 && slot(49)?.[0] === 'spell' && slot(49)?.[1] === 588, '/rafon barra desfazer volta a barra de cima como estava');
rodar(`SlashCmdList.RAFONCOMPANION("barra") _BOLSA[0] = { 4536, 159, 6948, 118 } SlashCmdList.RAFONCOMPANION("barra")`, 'mana acabou');
ok(slot(50)?.[1] === 2455, 'poção de mana acabou na bolsa: o botão fica no lugar (para quando comprar mais)');
const nomesCurtos = ['Cura', 'Cura+', 'Escudo', 'Renova', 'Rápida', 'Dissipa', 'Doença', '-Aggro', 'Soltar', '+Vida', '+Armad', '+10%', 'Dor', 'Dano+', 'Dano', 'Varinha', 'Canal', 'Fogo', 'Tonto', 'Medo', 'Reviver', 'Casa', 'Bandag'];
ok(nomesCurtos.every((n) => [...n].length <= 7), 'nenhum nome passa de 7 letras (não encavala)');

// /rafon visual: sem Modo de Edição no cliente, só explica (não quebra)
rodar(`_SAIDA = {} SlashCmdList.RAFONCOMPANION("visual")`, 'visual sem edit mode');
ok(json<string[]>('_SAIDA').some((l) => l.includes('Modo de Edição')), '/rafon visual sem Modo de Edição: explica como fazer na mão');
rodar(
  `
  Enum = Enum or {}
  Enum.EditModeSystem = { ActionBar = 0, UnitFrame = 3 }
  Enum.EditModeActionBarSystemIndices = { MainBar = 1, Bar2 = 2, Bar3 = 3 }
  Enum.EditModeActionBarSetting = { IconSize = 3, IconPadding = 4, HideBarArt = 6, HideBarScrolling = 8, AlwaysShowButtons = 9 }
  Enum.EditModeUnitFrameSystemIndices = { Player = 1, Target = 2 }
  Enum.EditModeLayoutType = { Account = 1 }
  local function barra(idx, x, y, arte)
    local s = { { setting = 3, value = 5 }, { setting = 4, value = 2 }, { setting = 9, value = 1 } }
    if arte then s[#s + 1] = { setting = 6, value = 0 } s[#s + 1] = { setting = 8, value = 0 } end
    return { system = 0, systemIndex = idx, isInDefaultPosition = false, settings = s,
      anchorInfo = { point = "BOTTOM", relativeTo = "UIParent", relativePoint = "BOTTOM", offsetX = x, offsetY = y } }
  end
  _LAYOUT_RAFA = { layoutName = "rafael", layoutType = 1, systems = {
    barra(1, -52.7, 67.8, true), barra(2, -51.8, 127.4), barra(3, -50.9, 186.5),
    { system = 3, systemIndex = 1, isInDefaultPosition = false, settings = {},
      anchorInfo = { point = "CENTER", relativeTo = "UIParent", relativePoint = "CENTER", offsetX = -1198.3, offsetY = -1.5 } },
    { system = 3, systemIndex = 2, isInDefaultPosition = true, settings = {},
      anchorInfo = { point = "BOTTOMLEFT", relativeTo = "UIParent", relativePoint = "BOTTOM", offsetX = 300, offsetY = 250 } },
  } }
  EditModeManagerFrame = { GetActiveLayoutInfo = function() return _LAYOUT_RAFA end }
  C_EditMode = { ConvertLayoutInfoToString = function(l) _LAYOUT_PRO = l return "1 5 0 0 TEXTO-DO-LAYOUT" end }
  _SAIDA = {}
  SlashCmdList.RAFONCOMPANION("visual")
`,
  'visual',
);
const pro = (expr: string) => json<unknown>(`(function() local l = _LAYOUT_PRO return ${expr} end)()`);
ok(pro('l.layoutName') === 'Rafon Pro' && pro('_LAYOUT_RAFA.layoutName') === 'rafael', 'monta um layout novo "Rafon Pro" (o "rafael" do Rafa fica intacto)');
ok(pro('l.systems[1].anchorInfo.offsetX') === 0 && pro('l.systems[2].anchorInfo.offsetX') === 0 && pro('l.systems[3].anchorInfo.offsetX') === 0 && pro('l.systems[3].anchorInfo.offsetY') === 186.5, 'as 3 barras de baixo ficam centralizadas e alinhadas (altura mantida)');
ok(pro('_LAYOUT_RAFA.systems[1].anchorInfo.offsetX') === -52.7, 'o layout original não é alterado (só lido)');
ok(pro('l.systems[1].settings[4].value') === 1 && pro('l.systems[1].settings[5].value') === 1, 'barra principal sem arte de fundo e sem setinhas de página');
ok(pro('l.systems[4].anchorInfo.point') === 'BOTTOMRIGHT' && pro('l.systems[4].anchorInfo.offsetX') === -300 && pro('l.systems[4].anchorInfo.offsetY') === 250, 'seu retrato espelhado com o do alvo (-300, 250)');
ok(json<string>('RafonVisual.texto._texto') === '1 5 0 0 TEXTO-DO-LAYOUT' && json<boolean>('RafonVisual._shown') === true, 'caixinha mostra o texto para copiar e importar no Modo de Edição');
ok(limpa(json<string>('RafonVisual.passos._texto')).includes('Importar') && limpa(json<string>('RafonVisual.passos._texto')).includes('"rafael"'), 'caixinha explica Importar e como voltar para o layout "rafael"');
rodar(`_LAYOUT_RAFA = _LAYOUT_PRO _SAIDA = {} SlashCmdList.RAFONCOMPANION("visual")`, 'visual de novo');
ok(json<string[]>('_SAIDA').some((l) => l.includes('já está arrumada')), 'rodar de novo no layout já arrumado: avisa que não há nada para mudar');
rodar(`EditModeManagerFrame = nil C_EditMode = nil`, 'limpa edit mode');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, `nenhum erro anotado ${JSON.stringify(json('RafonCompanionDB.erros'))}`);

console.log('\n1.33.1 (sem símbolo que a fonte do jogo não tem):');
{
  const pasta = path.join(raiz, 'addon', 'RafonCompanion');
  const comSeta = fs.readdirSync(pasta).filter((f) => f.endsWith('.lua') && f !== 'RafonCompanion_Dados.lua')
    .filter((f) => fs.readFileSync(path.join(pasta, f), 'utf8').split('\n').some((l) => l.includes('→') && !l.trim().startsWith('--')));
  ok(comSeta.length === 0, `nenhum texto do addon usa "→" (vira quadradinho no jogo) ${comSeta.join(', ')}`);
}

console.log('\n1.35.0 (clique na quest da lista do jogo):');
rodar(
  `
  _AGORA = (_AGORA or 1000) + 1000
  _ACOMPANHADA = 0
  C_SuperTrack = { GetSuperTrackedQuestID = function() return _ACOMPANHADA end }
  C_QuestLog.GetQuestTagInfo = function(id) if id == 971 then return { tagName = "Masmorra" } end end
  C_QuestLog.GetQuestsOnMap = function(m) if m == 1432 then return { { questID = 416, x = 0.36, y = 0.40 } } end return {} end
  -- Lista de missões moderna (como no cliente 1.60): Loch Modan > Caça ao rato; Profundezas Negras > Conhecimento nas Profundezas
  _QL_N, _QL_INFO, _DQ_ANTES = C_QuestLog.GetNumQuestLogEntries, C_QuestLog.GetInfo, RafonCompanion.diarioDeQuests
  RafonCompanion.diarioDeQuests = _DIARIO_SALVO -- a função de verdade (outros testes trocaram por uma de mentira)
  local LISTA = {
    { title = "Loch Modan", isHeader = true },
    { title = "Caça ao rato", questID = 416, level = 11, isHeader = false },
    { title = "Profundezas Negras", isHeader = true },
    { title = "Conhecimento nas Profundezas", questID = 971, level = 23, isHeader = false },
  }
  C_QuestLog.GetNumQuestLogEntries = function() return #LISTA end
  C_QuestLog.GetInfo = function(i) return LISTA[i] end
  _ACOMPANHADA = 971
  _disparar("SUPER_TRACKING_CHANGED")
  RafonCompanion.mostrarSeta(true)
  RafonCompanion.atualizarSeta()
`,
  'acompanhar masmorra',
);
const semCor = (s: string | null | undefined) => (s ?? '').replace(/\|c\w{8}|\|r/g, '');
ok(json<string>('RafonCompanion.seta.nome._texto') === 'Conhecimento nas Profundezas', 'clicar na quest da lista do jogo troca a seta para ela (mesmo fora do roteiro)');
ok(
  semCor(json<string>('RafonCompanion.seta.texto._texto')) === 'Fica em: Profundezas Negras (masmorra)' && semCor(json<string>('RafonCompanion.seta.info._texto')).includes('não informa o caminho'),
  'sem lugar informado pelo jogo: mostra a zona da lista ("Profundezas Negras (masmorra)") e não aponta para outra quest',
);
ok(json<string>('(function() for _, q in ipairs(RafonCompanion.diarioDeQuests()) do if q.id == 416 then return q.zona end end end)()') === 'Loch Modan', 'diário guarda a zona (cabeçalho) de cada quest');
rodar(`_ACOMPANHADA = 416 _disparar("SUPER_TRACKING_CHANGED") RafonCompanion.atualizarSeta()`, 'acompanhar 416');
ok(json<number>('RafonCompanion.alvoInfo().id') === 416 && json<boolean>('RafonCompanion.alvoInfo().doJogo') === true && json<string>('RafonCompanion.alvoInfo().tipo') === 'objetivo', 'quest do roteiro clicada na lista: seta vai para o objetivo');
ok(/\d+ jardas/.test(semCor(json<string>('RafonCompanion.seta.texto._texto'))), 'com a área marcada pelo jogo, a seta mostra a distância');
rodar(`_ACOMPANHADA = 0 _disparar("SUPER_TRACKING_CHANGED")`, 'parar de acompanhar');
ok(json<boolean>('RafonCompanion.alvoInfo().manual') === false, 'parar de acompanhar no jogo volta a seta para a rota automática');
rodar(`_disparar("QUEST_ACCEPTED", 999) _ACOMPANHADA = 971 _disparar("SUPER_TRACKING_CHANGED")`, 'aceitou');
ok(json<boolean>('RafonCompanion.alvoInfo().manual') === false, 'logo depois de aceitar uma quest, a troca automática do jogo não tira a rota');
rodar(`_AGORA = _AGORA + 10 C_QuestLog.GetNextWaypoint = function(id) if id == 971 then return 1432, 0.10, 0.10 end end _disparar("SUPER_TRACKING_CHANGED") RafonCompanion.atualizarSeta()`, 'caminho do jogo');
ok(json<number>('RafonCompanion.alvoInfo().l.x') === 10 && /\d+ jardas/.test(semCor(json<string>('RafonCompanion.seta.texto._texto'))), 'quando o jogo informa o próximo ponto do caminho, a seta aponta para ele');
rodar(`_ACOMPANHADA = 4242 _disparar("SUPER_TRACKING_CHANGED")`, 'quest desconhecida');
ok(json<number>('RafonCompanion.alvoInfo().id') === 971, 'quest que nem está no diário nem no roteiro: a seta não muda');
rodar(
  `_ACOMPANHADA = 0 _disparar("SUPER_TRACKING_CHANGED") C_QuestLog.GetNextWaypoint = nil C_SuperTrack = nil
   C_QuestLog.GetNumQuestLogEntries, C_QuestLog.GetInfo = _QL_N, _QL_INFO RafonCompanion.diarioDeQuests = _DQ_ANTES`,
  'limpa 1.35',
);
ok(json<boolean>('RafonCompanion.sondarApi()["C_SuperTrack"] ~= nil') === true, 'diagnóstico anota se o jogo tem C_SuperTrack');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, `nenhum erro anotado ${JSON.stringify(json('RafonCompanionDB.erros'))}`);

console.log('\n1.36.0 (quest selecionada no mapa: qual mapa e onde):');
rodar(
  `
  _AGORA = (_AGORA or 1000) + 1000
  _CMAP_ANTES = { GetMapInfo = C_Map.GetMapInfo, GetMapChildrenInfo = C_Map.GetMapChildrenInfo, GetWorldPosFromMapPos = C_Map.GetWorldPosFromMapPos }
  _WMF_ANTES = { GetMapID = WorldMapFrame.GetMapID, SetMapID = WorldMapFrame.SetMapID }
  _QOM_ANTES = C_QuestLog.GetQuestsOnMap
  -- Mapas como o jogo informa: Mundo > continentes > zonas; a masmorra fica "dentro" de Vale Gris
  _MAPAS = {
    [947] = { mapID = 947, name = "Azeroth", mapType = 1, parentMapID = 0 },
    [1414] = { mapID = 1414, name = "Kalimdor", mapType = 2, parentMapID = 947 },
    [1415] = { mapID = 1415, name = "Reinos do Leste", mapType = 2, parentMapID = 947 },
    [1432] = { mapID = 1432, name = "Loch Modan", mapType = 3, parentMapID = 1415 },
    [1439] = { mapID = 1439, name = "Costa Negra", mapType = 3, parentMapID = 1414 },
    [1440] = { mapID = 1440, name = "Vale Gris", mapType = 3, parentMapID = 1414 },
    [221] = { mapID = 221, name = "Profundezas Negras", mapType = 4, parentMapID = 1440 },
  }
  C_Map.GetMapInfo = function(m) return _MAPAS[m] end
  C_Map.GetMapChildrenInfo = function(m, tipo, todos)
    local r = {}
    for _, i in pairs(_MAPAS) do if i.mapID ~= m and (todos or i.parentMapID == m) then r[#r + 1] = i end end
    return r
  end
  local function continente(m) local i = _MAPAS[m] while i and i.mapType ~= 2 do i = _MAPAS[i.parentMapID] end return i and i.mapID or 0 end
  C_Map.GetWorldPosFromMapPos = function(m, v) local x, y = v:GetXY() return continente(m), CreateVector2D((1 - y) * 3000, (1 - x) * 2000) end
  C_EncounterJournal = { GetDungeonEntrancesForMap = function(m) if m == 1440 then return { { name = "Profundezas Negras", position = CreateVector2D(0.14, 0.14) } } end return {} end }
  _MAPA_ABERTO, _TROCOU_MAPA = 1432, nil
  WorldMapFrame.GetMapID = function() return _MAPA_ABERTO end
  WorldMapFrame.SetMapID = function(self, m) _MAPA_ABERTO, _TROCOU_MAPA = m, m end
  _SELECIONADA = 416
  C_QuestLog.GetSelectedQuest = function() return _SELECIONADA end
  C_QuestLog.GetQuestsOnMap = function(m) if m == 1432 then return { { questID = 416, x = 0.36, y = 0.40 } } end return {} end
  _QL_N, _QL_INFO, _DQ_ANTES = C_QuestLog.GetNumQuestLogEntries, C_QuestLog.GetInfo, RafonCompanion.diarioDeQuests
  RafonCompanion.diarioDeQuests = _DIARIO_SALVO
  local LISTA = {
    { title = "Loch Modan", isHeader = true },
    { title = "Caça ao rato", questID = 416, level = 11, isHeader = false },
    { title = "Profundezas Negras", isHeader = true },
    { title = "Conhecimento nas Profundezas", questID = 971, level = 23, isHeader = false },
  }
  C_QuestLog.GetNumQuestLogEntries = function() return #LISTA end
  C_QuestLog.GetInfo = function(i) return LISTA[i] end
  RafonCompanion.esquecerMapas()
  RafonCompanion.conferirQuestSelecionada() -- abriu o mapa: só anota a que já estava selecionada
`,
  'preparar 1.36',
);
ok(json<boolean>('RafonCompanion.alvoInfo().manual') === false, 'abrir o mapa com uma quest já selecionada não troca a seta sozinho');
rodar(`_SELECIONADA = 971 RafonCompanion.conferirQuestSelecionada() RafonCompanion.atualizarSeta()`, 'selecionar masmorra');
ok(json<number>('RafonCompanion.alvoInfo().id') === 971, 'selecionar a quest na lista do mapa do jogo troca a seta para ela');
ok(
  json<string>('RafonCompanion.mapaDaQuest(971).nome') === 'Vale Gris' && json<string>('RafonCompanion.mapaDaQuest(971).masmorra') === 'Profundezas Negras' && json<string>('RafonCompanion.ultimaBuscaQuest.origem') === 'nome',
  'masmorra "Profundezas Negras" (cabeçalho da lista): acha o mapa de fora, Vale Gris',
);
ok(json<number>('RafonCompanion.alvoInfo().l.x') === 14 && json<string>('RafonCompanion.alvoInfo().l.n') === 'Entrada: Profundezas Negras', 'o lugar dentro do mapa é a entrada da masmorra que o jogo marca');
ok(
  semCor(json<string>('RafonCompanion.seta.texto._texto')) === 'Mapa: Vale Gris (Kalimdor)' && semCor(json<string>('RafonCompanion.seta.info._texto')) === 'Fica em outro continente',
  'em outro continente: a seta diz primeiro em qual mapa fica ("Mapa: Vale Gris (Kalimdor)")',
);
ok(json<number>('_TROCOU_MAPA') === 1440, 'o mapa do jogo troca para o mapa da quest (Vale Gris)');
ok(json<boolean>('RafonCompanion.pinoAlvoVisivel') === true, 'pino dourado no lugar da quest, no mapa');
rodar(
  `_POS.mapa = 1439 _AGORA = _AGORA + 5
   GetUnitSpeed = function() return 3.5 end
   issecretvalue = function(v) return v == 3.5 end -- velocidade "secreta": não pode comparar
   RafonCompanion.atualizarSeta()`,
  'mesmo continente',
);
ok(/\d+ jardas/.test(semCor(json<string>('RafonCompanion.seta.texto._texto'))), 'no mesmo continente: a seta aponta e mostra a distância');
ok(semCor(json<string>('RafonCompanion.seta.info._texto')).startsWith('Mapa: Vale Gris'), 'e avisa que o lugar fica em outro mapa (Vale Gris)');
ok(semCor(json<string>('RafonCompanion.seta.info._texto')).includes('~2 min andando'), 'velocidade "secreta" não dá erro: usa ~7 jardas/s');
rodar(`C_EncounterJournal = nil RafonCompanion.esquecerMapas() RafonCompanion.atualizarSeta()`, 'sem entrada');
ok(
  json<boolean>('RafonCompanion.alvoInfo().l == nil') === true &&
    semCor(json<string>('RafonCompanion.seta.texto._texto')) === 'Mapa: Vale Gris (Kalimdor)' &&
    semCor(json<string>('RafonCompanion.seta.info._texto')).includes('não marcou a entrada'),
  'sem a entrada informada: mostra o mapa e avisa que o jogo não marcou a entrada',
);
rodar(`GetQuestUiMapID = function(id) if id == 971 then return 1440 end end RafonCompanion.esquecerMapas() RafonCompanion.mapaDaQuest(971)`, 'jogo informa');
ok(json<string>('RafonCompanion.ultimaBuscaQuest.origem') === 'jogo', 'quando o jogo informa o mapa da quest, usa o do jogo primeiro');
rodar(`C_QuestLog.GetQuestsOnMap = function(m) if m == 1440 then return { { questID = 971, x = 0.5, y = 0.6 } } end return {} end`, 'objetivo no mapa da quest');
ok(json<number>('RafonCompanion.posicaoDoObjetivo(971).m') === 1440 && json<number>('RafonCompanion.posicaoDoObjetivo(971).y') === 60, 'procura a área do objetivo no mapa da quest, não só no mapa onde você está');
rodar(`_SELECIONADA = 416 WorldMapFrame.IsShown = function() return false end RafonCompanion.conferirQuestSelecionada()`, 'mapa fechado');
ok(json<number>('RafonCompanion.alvoInfo().id') === 971, 'com o mapa fechado, a seleção não é seguida');
rodar(
  `WorldMapFrame.IsShown = function() return true end
   RafonCompanion.seguirQuestDoJogo(0)
   _POS.mapa = 1432 GetQuestUiMapID = nil GetUnitSpeed = nil issecretvalue = nil C_QuestLog.GetSelectedQuest = nil
   C_Map.GetMapInfo, C_Map.GetMapChildrenInfo, C_Map.GetWorldPosFromMapPos = _CMAP_ANTES.GetMapInfo, _CMAP_ANTES.GetMapChildrenInfo, _CMAP_ANTES.GetWorldPosFromMapPos
   WorldMapFrame.GetMapID, WorldMapFrame.SetMapID = _WMF_ANTES.GetMapID, _WMF_ANTES.SetMapID
   C_QuestLog.GetQuestsOnMap = _QOM_ANTES
   C_QuestLog.GetNumQuestLogEntries, C_QuestLog.GetInfo = _QL_N, _QL_INFO RafonCompanion.diarioDeQuests = _DQ_ANTES
   RafonCompanion.esquecerMapas()`,
  'limpa 1.36',
);
ok(json<boolean>('RafonCompanion.sondarApi()["C_QuestLog.GetSelectedQuest"] ~= nil and RafonCompanion.sondarApi()["GetQuestUiMapID"] ~= nil') === true, 'diagnóstico anota GetSelectedQuest e GetQuestUiMapID');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, `nenhum erro anotado ${JSON.stringify(json('RafonCompanionDB.erros'))}`);

console.log('\n1.37.0 / 1.38.0 / 1.45.0 / 1.49.0 (/rafon macros nas barras 4, 5, 7 e 8, com ícones e nomes):');
rodar(
  `
  -- Macros como o jogo guarda: da conta (1 a 120) e do personagem (121 em diante)
  _MACROS = {
    [121] = { nome = "Seguir", corpo = "/follow party1", icone = 134400 }, -- criada pela 1.37 (sem ícone)
    [122] = { nome = "Espera", corpo = "/wait\\n/p Espera um pouco, vou beber.", icone = 134400 }, -- texto da 1.38
    [1] = { nome = "Oi", corpo = "/wave minha", icone = 111 }, -- macro do Rafa com o mesmo nome
    [2] = { nome = "Caveira", corpo = '/run SetRaidTarget("target", 8)', icone = 134400 }, -- texto da 1.38
  }
  MAX_CHARACTER_MACROS, MAX_ACCOUNT_MACROS = 18, 120
  GetNumMacros = function() local g, n = 0, 0 for i in pairs(_MACROS) do if i > 120 then n = n + 1 else g = g + 1 end end return g, n end
  GetMacroIndexByName = function(nome) for i, m in pairs(_MACROS) do if m.nome == nome then return i end end return 0 end
  GetMacroInfo = function(i) local m = _MACROS[i] if m then return m.nome, m.icone, m.corpo end end
  EditMacro = function(i, nome, icone, corpo) _MACROS[i] = { nome = nome, icone = icone, corpo = corpo } return i end
  CreateMacro = function(nome, icone, corpo, doPersonagem)
    assert(#nome <= 16 and #corpo <= 255, "nome ou texto grande demais")
    local i = doPersonagem and 121 or 1
    while _MACROS[i] do i = i + 1 end
    _MACROS[i] = { nome = nome, corpo = corpo, icone = icone }
    return i
  end
  GetFileIDFromPath = function(p) if p:find("Dice", 1, true) then return nil end if p:find("RaidTargetingIcon_4", 1, true) then return 137004 end return 900000 + #p end
  _TEXTURA_ANTES = C_Spell.GetSpellTexture
  C_Spell.GetSpellTexture = function(n) if n == "Renovar" then return 135953 end end
  for i = 1, 12 do
    for _, prefixo in ipairs({ "MultiBar5Button", "MultiBar6Button", "MultiBar7Button", "MultiBarRightButton", "MultiBarLeftButton" }) do
      local b = CreateFrame("CheckButton", prefixo .. i)
      local nomeJogo = b:CreateFontString()
      nomeJogo.SetAlpha = function(self, a) self._alpha = a end
      rawset(b, "Name", nomeJogo)
    end
  end
  MultiBar5Button1.action, MultiBar6Button1.action, MultiBar7Button1.action, MultiBarRightButton1.action, MultiBarLeftButton1.action = 145, 157, 169, 25, 37
  _BARRA[169] = { "spell", 528 } _BARRA[175] = { "spell", 8122 } -- magias do Rafa no começo da barra 8
  _OUTRAS = {} for i = 1, 24 do local a = _BARRA[i] _OUTRAS[i] = a and (a[1] .. ":" .. tostring(a[2])) or "-" end
  for i = 49, 144 do local a = _BARRA[i] _OUTRAS[i] = a and (a[1] .. ":" .. tostring(a[2])) or "-" end
  _BARRA[145] = { "spell", 585 }
  _BARRA[30] = { "item", 6948 }
  InCombatLockdown = function() return true end
  _SAIDA = {} SlashCmdList.RAFONCOMPANION("macros")
  _EM_COMBATE = { saida = _SAIDA, n = select(2, GetNumMacros()) }
  InCombatLockdown = function() return false end
`,
  'preparar macros',
);
ok(json<string[]>('_EM_COMBATE.saida').some((l) => l.includes('Saia do combate')) && json<number>('_EM_COMBATE.n') === 2, 'em combate não cria nem mexe em nada');
rodar(`_SAIDA = {} SlashCmdList.RAFONCOMPANION("macros")`, 'macros');
const nomeNoBotaoCedo = (b: string) => limpa(json<string>(`(rawget(_G["${b}"], "rafonNome") and rawget(_G["${b}"], "rafonNome")._texto) or ""`));
const macroNoLugar = (n: number) => json<string | null>(`(function() local a = _BARRA[${n}] return a and a[1] == "macro" and _MACROS[a[2]] and _MACROS[a[2]].nome or nil end)()`);
ok(json<number>('_BARRA[145][2]') === 585 && macroNoLugar(147) === null && json<number>('GetMacroIndexByName("EscudoAmigo")') > 0, '1.45: macros de grupo só no /macro; a barra 6 (dos consumíveis) não é mexida');
ok(macroNoLugar(25) === 'Oi' && macroNoLugar(29) === 'Grupo' && macroNoLugar(36) === 'GG', 'barra 4 (25 a 36): conversa em inglês e português, de Oi a GG');
ok(macroNoLugar(37) === 'Convidar' && macroNoLugar(42) === 'Todos' && macroNoLugar(43) === 'Recarregar' && macroNoLugar(47) === 'Consumiveis' && macroNoLugar(48) === 'ArrumarBarra', '1.49: barra 5 (37 a 48) em duas metades: grupo (Convidar a Todos?) e sistema (Recarregar a Barra)');
ok(json<string>('_BARRA[169][1]') === 'spell' && json<number>('_BARRA[169][2]') === 528 && json<number>('_BARRA[175][2]') === 8122, '1.49: os 7 primeiros botões da barra 8 (magias do Rafa) não são mexidos');
ok(macroNoLugar(176) === 'MarcaTanque' && macroNoLugar(177) === 'Caveira' && macroNoLugar(178) === 'MarcaX' && macroNoLugar(179) === 'EscudoTanque' && macroNoLugar(180) === 'CuraTanque', '1.49: masmorra no fim da barra 8 (176 a 180): Tanque, Caveira, X, Esc>Tnq e Cur>Tnq');
ok(json<string>('_MACROS[2].corpo') === '/tm [mod:ctrl] 0; 8', '1.49.1: a Caveira da 1.38 ganha o texto novo: /tm do jogo (Ctrl+clique tira a marca)');
ok(json<boolean>('(function() for _, m in pairs(_MACROS) do if m.nome == "MarcaX" and m.corpo:find("GetRaidTargetIndex", 1, true) then return true end end return false end)()') === false, '1.49.1: nenhuma marca usa GetRaidTargetIndex (o jogo esconde em masmorra)');
ok(json<string>('(function() for _, m in pairs(_MACROS) do if m.nome == "MarcaTanque" then return m.corpo end end end)()').startsWith('/focus'), '1.49: Tanque também deixa o alvo como foco');
ok(json<string>('(function() for _, m in pairs(_MACROS) do if m.nome == "EscudoTanque" then return m.corpo end end end)()').includes('[@focus,help,nodead][@mouseover,help,nodead][help,nodead][@player]'), '1.49: Escudo no tanque vai no foco, depois mouse, alvo amigo e você');
ok(macroNoLugar(157) === 'Acenar' && macroNoLugar(164) === 'Nao' && macroNoLugar(168) === 'Vitoria', 'barra 7 (157 a 168): animações, de Acenar a Vitória');
ok(nomeNoBotaoCedo('MultiBar6Button8') === 'Não', 'barra 7 também ganha nome colorido');
ok(json<number>('select(2, GetNumMacros())') === 18, 'do personagem até o limite (18)');
ok(json<number>('(function() local n = 0 for i, m in pairs(_MACROS) do if i <= 120 and m.nome ~= "Oi" and m.nome ~= "Caveira" then n = n + 1 end end return n end)()') === 29, 'o resto vai como macro da conta (29)');
ok(json<string>('_MACROS[1].corpo') === '/wave minha' && json<number>('_MACROS[1].icone') === 111 && macroNoLugar(25) === 'Oi', 'macro do Rafa com o mesmo nome (Oi) não é trocada: só vai para a barra');
ok(json<string>('_MACROS[122].corpo').includes('Wait, drinking'), 'macro nossa com o texto da 1.38 (Espera) ganha o texto novo em inglês e português');
ok(json<number>('_MACROS[121].icone') !== 134400 && json<number>('_MACROS[121].icone') > 900000, 'macro que a 1.37 criou (Seguir) ganha o ícone novo');
const iconeDe = (nome: string) => json<number | string>(`(function() for _, m in pairs(_MACROS) do if m.nome == "${nome}" then return m.icone end end end)()`);
ok(iconeDe('RenovarAmigo') === 135953, 'macro de magia usa o ícone da própria magia (o jogo informa)');
ok(iconeDe('Dado') === 134400, 'ícone que o jogo não reconhece fica com o "?" (não inventa)');
ok(iconeDe('MarcaTanque') === 137004, '1.49: Tanque usa o desenho da marca (triângulo) quando o jogo reconhece o arquivo');
ok(json<string[]>('_SAIDA').some((l) => l.includes('41 macros nas barras') && l.includes('1 suas mantidas')), 'avisa quantas pôs e que manteve a macro do Rafa');
ok(json<string[]>('_SAIDA').some((l) => l.includes('29 foram como macros da conta')), 'avisa que parte foi como macro da conta');
const nomeNoBotao = (b: string) => limpa(json<string>(`(rawget(_G["${b}"], "rafonNome") and rawget(_G["${b}"], "rafonNome")._texto) or ""`));
ok(nomeNoBotao('MultiBarRightButton4') === 'Descul' && nomeNoBotao('MultiBarLeftButton1') === 'Convida' && nomeNoBotao('MultiBar7Button8') === 'Tanque', 'nome colorido em cima das macros, igual ao das magias');
ok(json<number>('rawget(MultiBarRightButton1, "Name")._alpha') === 0, 'o nome cinza que o jogo escreve na macro fica escondido');
rodar(`_SAIDA = {} SlashCmdList.RAFONCOMPANION("macros")`, 'de novo');
ok(json<number>('(function() local n = 0 for _ in pairs(_MACROS) do n = n + 1 end return n end)()') === 49, 'rodar de novo não duplica as macros');
rodar(
  `for i, m in pairs(_MACROS) do if m.nome == "EscudoTanque" or m.nome == "CuraTanque" then _MACROS[i] = nil end end
  RafonCompanion.outraClasse = true _SAIDA = {} SlashCmdList.RAFONCOMPANION("macros") RafonCompanion.outraClasse = nil`,
  'macros no amigo',
);
ok(json<number>('GetMacroIndexByName("EscudoTanque")') === 0 && json<number>('GetMacroIndexByName("CuraTanque")') === 0 && json<number>('GetMacroIndexByName("MarcaTanque")') > 0, '1.49: no amigo de outra classe, Esc>Tnq e Cur>Tnq (magias de Sacerdote) não são criados; as marcas sim');
rodar(`_BARRA[145] = { "spell", 585 } _BARRA[30] = { "item", 6948 } SlashCmdList.RAFONCOMPANION("macros") SlashCmdList.RAFONCOMPANION("macros desfazer")`, 'desfazer');
ok(json<number>('_BARRA[145][2]') === 585 && json<number>('_BARRA[30][2]') === 6948, '/rafon macros desfazer volta as barras como estavam');
ok(json<boolean>('(function() for i, v in pairs(_OUTRAS) do local a = _BARRA[i] if (a and (a[1] .. ":" .. tostring(a[2])) or "-") ~= v then return false end end return true end)()') === true, 'não mexe nas outras barras (1 a 24 e 49 a 144)');
rodar(`CreateMacro, GetMacroIndexByName, GetNumMacros, GetMacroInfo, EditMacro, GetFileIDFromPath = nil, nil, nil, nil, nil, nil C_Spell.GetSpellTexture = _TEXTURA_ANTES`, 'limpa macros');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, `nenhum erro anotado ${JSON.stringify(json('RafonCompanionDB.erros'))}`);

console.log('\n1.45.0 (/rafon consumiveis na barra 6, com o nome do que faz):');
rodar(
  `
  _NIVEL_ANTES, _NIVEL = _NIVEL, 29
  -- comida e água (ficam fora), cura forte e fraca, mana, rapidez, elixires (um alto demais),
  -- pergaminhos e bandagens (Primeiros Socorros 45: a de lã, 50, ainda não)
  _BOLSA[0] = { 4536, 159, 929, 1710, 3827, 2459, 3389, 13445, 250345, 1712, 2290, 2581, 3530 }
  _BARRA[145] = { "spell", 585 } _BARRA[150] = { "macro", 121 } _BARRA[156] = { "item", 2672 }
  InCombatLockdown = function() return true end
  _SAIDA = {} SlashCmdList.RAFONCOMPANION("consumiveis")
  _EM_COMBATE = { saida = _SAIDA, a = _BARRA[145][2] }
  InCombatLockdown = function() return false end
  _SAIDA = {} SlashCmdList.RAFONCOMPANION("consumiveis")
`,
  'consumiveis',
);
ok(json<string[]>('_EM_COMBATE.saida').some((l) => l.includes('Saia do combate')) && json<number>('_EM_COMBATE.a') === 585, 'em combate não mexe na barra 6');
const naBarra6 = json<(number | null)[]>('(function() local r = {} for s = 145, 156 do r[#r + 1] = _BARRA[s] and _BARRA[s][2] or false end return r end)()');
ok(
  JSON.stringify(naBarra6) === JSON.stringify([1710, 3827, 2459, 3389, 250345, 2290, 1712, 2581, false, false, false, false]),
  `ordem da aba Compras: Vida, Mana, Correr, Defesa, +Espír, +Int, +Espír, Bandagem (${JSON.stringify(naBarra6)})`,
);
ok(!naBarra6.includes(929) && !naBarra6.includes(13445) && !naBarra6.includes(3530) && !naBarra6.includes(4536), 'só a melhor versão que já usa; comida e água ficam fora');
const nomeB6 = (n: number) => limpa(json<string>(`(rawget(MultiBar5Button${n}, "rafonNome") and rawget(MultiBar5Button${n}, "rafonNome")._texto) or ""`));
ok(nomeB6(1) === 'Vida' && nomeB6(3) === 'Correr' && nomeB6(4) === 'Defesa' && nomeB6(5) === '+Espír' && nomeB6(8) === 'Bandag', 'nome do que faz em cima de cada botão');
ok(json<string[]>('_SAIDA').some((l) => l.includes('barra 6 com 8 consumíveis')), 'avisa quantos pôs');
rodar(`_SAIDA = {} SlashCmdList.RAFONCOMPANION("consumiveis desfazer")`, 'desfazer consumiveis');
ok(json<number>('_BARRA[145][2]') === 585 && json<string>('_BARRA[150][1]') === 'macro' && json<number>('_BARRA[156][2]') === 2672, '/rafon consumiveis desfazer volta a barra 6 como estava');
rodar(`_NIVEL = _NIVEL_ANTES _BOLSA[0] = { 4536, nil, 2672 } for s = 145, 156 do _BARRA[s] = nil end`, 'limpa consumiveis');

console.log('\n1.46.0 (painel no estilo das janelas do jogo e botão no minimapa):');
rodar(`_SAIDA = {} SlashCmdList.RAFONCOMPANION("opcoes")`, 'abre opções 1.46');
ok(json<number>('#RafonCompanion.painel.quadro.opcoes.grupos') === 6, 'aba Opções separada em 6 assuntos');
ok(
  json<boolean>('(function() for i, c in ipairs(RafonCompanion.painel.quadro.opcoes.caixas) do if (c.dica._texto or "") == "" or c.chave ~= RafonCompanion.OPCOES[i].chave then return false end end return true end)()') === true,
  'cada caixinha tem a linha explicando o que faz (e continua na ordem das opções)',
);
ok(json<boolean>('(function() for _, o in ipairs(RafonCompanion.OPCOES) do if (o.dica or "") == "" or not o.grupo or #o.rotulo > 28 then return false end end return true end)()') === true, 'toda opção tem grupo e nome curto');
ok(json<number>('#RafonCompanion.painel.quadro.opcoes.atalhos.botoes') === 4, '4 atalhos: Arrumar barra, Criar macros, Consumíveis e Visual pro');
rodar(`_SAIDA = {} local b = RafonCompanion.painel.quadro.opcoes.atalhos.botoes[3] b._scripts.OnClick(b, "RightButton")`, 'atalho desfazer');
ok(json<string[]>('_SAIDA').some((l) => /barra 6 voltou|nada para desfazer|não tem c[óo]pia|sem c[óo]pia/i.test(l)), `atalho Consumíveis com botão direito roda o desfazer (${json<string[]>('_SAIDA').join(' | ')})`);
ok(limpa(json<string>('RafonCompanion.painel.quadro.titulo._texto')) === 'Bússola de Azeroth', 'título no topo do painel');
ok(json<boolean>('RafonCompanion.painel.quadro.opcoes._shown') === true && json<boolean>('RafonCompanion.painel.quest._shown') === false, 'aba aberta: só o conteúdo dela aparece');
rodar(`RafonCompanion.rolarOpcoes(10000)`, 'rola até o fim');
ok(json<boolean>('RafonCompanion.painel.quadro.opcoes.trilho.tem') === true, 'lista maior que o painel: aparece a barrinha de rolagem');
ok(json<boolean>('RafonBotaoMinimapa ~= nil and RafonBotaoMinimapa._shown') === true, 'botão redondo no minimapa');
rodar(`RafonCompanion.alternarPainel(false) RafonBotaoMinimapa._scripts.OnClick(RafonBotaoMinimapa, "LeftButton")`, 'clique minimapa');
ok(json<boolean>('RafonPainel._shown') === true, 'clique no botão do minimapa abre o painel');
rodar(`RafonCompanion.trocarAba("quest") RafonBotaoMinimapa._scripts.OnClick(RafonBotaoMinimapa, "RightButton")`, 'direito minimapa');
ok(json<boolean>('RafonCompanion.painel.quadro.opcoes._shown') === true, 'botão direito no minimapa abre a aba Opções');
rodar(`GetCursorPosition = function() return 100, 200 end RafonBotaoMinimapa._scripts.OnDragStart(RafonBotaoMinimapa) RafonBotaoMinimapa._scripts.OnUpdate(RafonBotaoMinimapa) RafonBotaoMinimapa._scripts.OnDragStop(RafonBotaoMinimapa)`, 'arrasta');
ok(Math.round(json<number>('RafonCompanionDB.ui.botaoMinimapaAngulo')) === 90, 'arrastar o botão guarda o lugar na borda do minimapa');
rodar(`RafonCompanion.definirOpcao("botaoMinimapa", false)`, 'desliga botão');
ok(json<boolean>('RafonBotaoMinimapa._shown') === false, 'opção "Botão no minimapa" desligada: o botão some');
rodar(`RafonCompanion.definirOpcao("botaoMinimapa", true) RafonCompanion.trocarAba("quest")`, 'religa botão');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, `painel novo sem erro ${JSON.stringify(json('RafonCompanionDB.erros'))}`);

console.log('\n1.39.0 (contador de XP: média por bicho, ritmo e quanto falta):');
rodar(
  `
  _XPMAX_ANTES, _TIME_ANTES, _EXA_ANTES, _UAC_ANTES = UnitXPMax, time, GetXPExhaustion, UnitAffectingCombat
  _XPMAX, _DESCANSO, _COMBATE = 31700, 5000, false
  UnitXPMax = function() return _XPMAX end
  GetXPExhaustion = function() return _DESCANSO end
  UnitAffectingCombat = function() return _COMBATE end
  time = function() return 40000 + _AGORA end
  _AGORA = 5000 _XP = 17913
  _disparar("PLAYER_XP_UPDATE", "player") _rodarTimers()
  RafonCompanionDB.ui.contador.bichos = {}
  function _bicho(segundos, xp, bonus)
    _AGORA = _AGORA + segundos _COMBATE = true _XP = _XP + xp _DESCANSO = _DESCANSO - bonus
    _disparar("PLAYER_XP_UPDATE", "player") _rodarTimers() _COMBATE = false
  end
  for i = 1, 5 do _bicho(30, 109, 55) end
  _bicho(300, 109, 55) -- voltou de uma pausa de 5 min
  _AGORA = _AGORA + 10 _XP = _XP + 800 _disparar("PLAYER_XP_UPDATE", "player") _disparar("QUEST_TURNED_IN", 999, 800, 0) _rodarTimers()
  _AGORA = _AGORA + 10 _XP = _XP + 150 _disparar("PLAYER_XP_UPDATE", "player") _rodarTimers() -- descobriu um lugar
  _AGORA = _AGORA + 8 _disparar("PLAYER_REGEN_ENABLED")
  _AGORA = _AGORA + 2 _XP = _XP + 109 _DESCANSO = _DESCANSO - 55 _disparar("PLAYER_XP_UPDATE", "player") _rodarTimers() -- XP logo depois do combate
`,
  'caçada',
);
const contas = json<Record<string, number>>('RafonCompanion.contasContador()');
ok(contas.bichos === 7, `conta só os bichos: quest e descoberta ficam de fora (${contas.bichos})`);
ok(contas.xpBicho === 109 && contas.base === 54, `média por bicho 109, sendo 54 sem o descanso (${contas.xpBicho}/${contas.base})`);
ok(contas.intervalo === 30, `ritmo de 1 bicho a cada 30 s, sem contar a pausa de 5 min (${contas.intervalo})`);
const falta = 31700 - json<number>('_XP');
const desc = json<number>('_DESCANSO');
const esperado = desc >= falta / 2 ? Math.ceil(falta / 108) : Math.ceil(desc / 54 + (falta - 2 * desc) / 54);
ok(contas.falta === falta && contas.faltamBichos === esperado, `faltam ${falta} XP: ~${esperado} bichos contando o descanso (${contas.faltamBichos})`);
ok(contas.tempo === esperado * 30 && contas.xpHora === 13080, `tempo para subir e XP/h da caçada (${contas.tempo}, ${contas.xpHora})`);
const textoContador = limpa(json<string>('RafonContadorXp.texto._texto'));
ok(textoContador.includes('Por bicho: 109 XP') && textoContador.includes('1 a cada 30 s - 2,0 por min') && textoContador.includes('13.080 XP/h') && textoContador.includes('com XP dobrado'), `quadro mostra as médias: ${JSON.stringify(textoContador)}`);
rodar(`_SAIDA = {} SlashCmdList.RAFONCOMPANION("xp")`, 'desliga');
ok(json<boolean>('RafonContadorXp._shown') === false && json<string[]>('_SAIDA').some((l) => l.includes('desligado')), '/rafon xp esconde o quadro');
rodar(`SlashCmdList.RAFONCOMPANION("xp")`, 'liga');
ok(json<boolean>('RafonContadorXp._shown') === true, '/rafon xp mostra de novo');
rodar(`RafonContadorXp._scripts.OnDragStop(RafonContadorXp)`, 'arrastar');
ok(json<string>('RafonCompanionDB.ui.contador.pos.ponto') === 'CENTER', 'guarda o lugar depois de arrastar');
rodar(`for i = 1, 45 do _bicho(30, 61, 0) end`, 'muitos bichos');
ok(json<number>('#RafonCompanionDB.ui.contador.bichos') === 40 && json<number>('RafonCompanion.contasContador().xpBicho') === 61, 'guarda só os últimos 40 bichos');
rodar(`_SAIDA = {} SlashCmdList.RAFONCOMPANION("xp zerar")`, 'zerar');
ok(json<number>('#RafonCompanionDB.ui.contador.bichos') === 0 && limpa(json<string>('RafonContadorXp.texto._texto')).includes('Mate 2 bichos'), '/rafon xp zerar recomeça a média');
rodar(`UnitXPMax, time, GetXPExhaustion, UnitAffectingCombat = _XPMAX_ANTES, _TIME_ANTES, _EXA_ANTES, _UAC_ANTES _AGORA = 1000`, 'limpa contador');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, `nenhum erro anotado ${JSON.stringify(json('RafonCompanionDB.erros'))}`);

console.log('\n1.40.0 (contador: moedas da sessão, saque por bicho e lixo na bolsa):');
rodar(
  `
  _GM_ANTES, _LIXO_ANTES = GetMoney, RafonCompanion.lixoNaBolsa
  _DINHEIRO = 15432
  GetMoney = function() return _DINHEIRO end
  RafonCompanion.lixoNaBolsa = function() return 3, 245 end
  _AGORA = 5000
  _disparar("PLAYER_MONEY")
  RafonCompanionDB.ui.contador.bichos = { { t = time(), xp = 100, base = 100 }, { t = time() + 30, xp = 100, base = 100 } }
  _disparar("LOOT_OPENED") _DINHEIRO = _DINHEIRO + 50 _disparar("PLAYER_MONEY") _disparar("LOOT_CLOSED")
  _disparar("MERCHANT_SHOW") _DINHEIRO = _DINHEIRO + 1000 _disparar("PLAYER_MONEY") _disparar("MERCHANT_CLOSED")
  _AGORA = 5100 _disparar("LOOT_OPENED") _disparar("LOOT_CLOSED") _AGORA = 5101 _DINHEIRO = _DINHEIRO + 30 _disparar("PLAYER_MONEY")
  _AGORA = 5200 _disparar("QUEST_TURNED_IN", 998, 0, 500) _DINHEIRO = _DINHEIRO + 500 _disparar("PLAYER_MONEY")
  _rodarTimers()
`,
  'moedas',
);
ok(json<number>('RafonCompanion.contasContador().saqueBicho') === 40, `saque por bicho só com o que caiu dos bichos: vendedor e quest ficam de fora (${json<number>('RafonCompanion.contasContador().saqueBicho')})`);
const textoMoedas = limpa(json<string>('RafonContadorXp.texto._texto'));
ok(textoMoedas.includes('Moedas: +15p 80c na sessão') && textoMoedas.includes('/h'), `moedas da sessão e por hora: ${JSON.stringify(textoMoedas)}`);
ok(textoMoedas.includes('Saque: 40c por bicho') && textoMoedas.includes('Lixo na bolsa: 3 itens - vale 2p 45c'), 'saque por bicho e lixo na bolsa no quadro');
rodar(`RafonCompanionDB.ui.contador.bichos = {} RafonCompanion.atualizarContador()`, 'sem bichos');
ok(limpa(json<string>('RafonContadorXp.texto._texto')).includes('Moedas: +15p 80c'), 'moedas aparecem mesmo antes de matar bichos');
rodar(`GetMoney, RafonCompanion.lixoNaBolsa = _GM_ANTES, _LIXO_ANTES _AGORA = 1000`, 'limpa moedas');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, `nenhum erro anotado ${JSON.stringify(json('RafonCompanionDB.erros'))}`);

console.log('\n1.41.0 (sessão continua no /reload; moedas da sessão para o app):');
rodar(
  `
  _GM_ANTES = GetMoney
  _DINHEIRO = 20000 GetMoney = function() return _DINHEIRO end
  _AGORA = 2000
  _SESSAO_ANTES = { inicio = RafonCompanion.sessao.comecouEm, xp = RafonCompanion.sessao.xp, mortes = RafonCompanion.sessao.mortes, ouroIni = RafonCompanion.sessao.ouroInicial }
  _DINHEIRO = _SESSAO_ANTES.ouroIni + 5000
  _disparar("PLAYER_LOGOUT")
  _AGORA = 10 -- o relógio do jogo pode recomeçar
  _disparar("PLAYER_LOGIN") _rodarTimers()
  RafonCompanion.registrar("teste 1.41")
`,
  'reload',
);
ok(json<boolean>('RafonCompanion.sessao.continuou') === true, 'depois do /reload a sessão continua');
ok(json<boolean>('RafonCompanion.sessao.comecouEm == _SESSAO_ANTES.inicio and RafonCompanion.sessao.xp == _SESSAO_ANTES.xp and RafonCompanion.sessao.mortes == _SESSAO_ANTES.mortes') === true, 'mantém o começo, o XP e as mortes da sessão');
ok(json<number>('RafonCompanion.ouroSessao()') === 5000, 'moedas da sessão não zeram no /reload');
ok(json<number>('RafonCompanion.duracaoSessao()') >= 1000, `o tempo da sessão continua contando (${json<number>('RafonCompanion.duracaoSessao()')} s)`);
const sessoesSalvas = json<{ inicio: number; ouro?: number }[]>('RafonCompanionDB.personagens[RafonCompanion.chave()].sessoes');
const ultimaSalva = sessoesSalvas?.[sessoesSalvas.length - 1];
ok(ultimaSalva?.ouro === 5000, `a sessão anotada para o app leva as moedas (${ultimaSalva?.ouro})`);
ok(sessoesSalvas.filter((x) => x.inicio === ultimaSalva?.inicio).length === 1, 'o /reload não cria sessão repetida');
rodar(`_disparar("PLAYER_LOGOUT") RafonCompanionDB.ui.sessaoViva.saida = time() - 600 _disparar("PLAYER_LOGIN") _rodarTimers()`, 'entrou bem depois');
ok(json<boolean>('RafonCompanion.sessao.continuou') === false && json<number>('RafonCompanion.ouroSessao()') === 0, 'entrar no jogo depois de 10 min começa sessão nova');
rodar(`GetMoney = _GM_ANTES _AGORA = 1000`, 'limpa 1.41');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, `nenhum erro anotado ${JSON.stringify(json('RafonCompanionDB.erros'))}`);

console.log('\n1.42.0 (contador e XP/h caçando no app):');
rodar(
  `
  _UXM_ANTES = UnitXPMax
  UnitXPMax = function() return 31700 end _XP = 20000
  RafonCompanionDB.ui.contador.bichos = { { t = time(), xp = 100, base = 100, moedas = 20 }, { t = time() + 30, xp = 100, base = 100 } }
  RafonCompanion.registrar("teste 1.42")
`,
  'contador para o app',
);
{
  const fotoC = json<Qualquer>('RafonCompanionDB.personagens[RafonCompanion.chave()]');
  ok(fotoC.contador?.xpHora === 12000 && fotoC.contador?.xpBicho === 100 && fotoC.contador?.intervalo === 30 && fotoC.contador?.saqueBicho === 10, `addon anota o contador para o app ${JSON.stringify(fotoC.contador)}`);
  const sess = fotoC.sessoes?.[fotoC.sessoes.length - 1];
  ok(sess?.xpHoraCaca === 12000, `a sessão leva o XP/h caçando (${sess?.xpHoraCaca})`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rafon-wow-'));
  try {
    fs.writeFileSync(path.join(tmp, 'Wow.exe'), '');
    const sv = path.join(tmp, 'WTF', 'Account', '123#1', 'SavedVariables');
    fs.mkdirSync(sv, { recursive: true });
    fs.writeFileSync(path.join(sv, 'RafonCompanion.lua'), paraLua('RafonCompanionDB', json<Qualquer>('RafonCompanionDB')), 'utf8');
    const estado = { versao: 2, config: { ...CONFIG_PADRAO, pastaWow: tmp }, personagemAtivo: 'rafon-bruxo', personagens: {} } as EstadoSalvo;
    estado.personagens['rafon-bruxo'] = {
      id: 'rafon-bruxo', nome: 'Rafon Bruxo', raca: 'Gnomo', classe: 'Sacerdote', faccao: 'Aliança', base: 'Altaforja', nivel: 10, xpAtual: 0,
      quests: {}, historico: [], criadoEm: '', coach: coachInicial(), diario: [], tempoJogadoMin: 0,
      linhaDoTempo: { fotos: {}, eventos: [], sessoes: [] },
    };
    sincronizarComJogo(estado, carregarDadosJogo());
    const pj = estado.personagens['rafon-bruxo'].jogo;
    ok(pj?.contador?.xpHora === 12000 && pj.contador.faltamBichos !== undefined && pj.contador.quando.endsWith('Z'), 'o contador chega no app (card Contador de XP)');
    ok(pj?.sessoes?.some((x) => x.xpHoraCaca === 12000) === true, 'o XP/h caçando chega na tabela de sessões do app');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
rodar(`UnitXPMax = _UXM_ANTES RafonCompanionDB.ui.contador.bichos = {}`, 'limpa 1.42');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, `nenhum erro anotado ${JSON.stringify(json('RafonCompanionDB.erros'))}`);

console.log('\n1.44.1 (todo botão da barra com nome):');
ok(json<string>('RafonCompanion.nomeCurto("Toque de Fraqueza")') === 'Toque', 'nome curto pula o "de" e pega a 1ª palavra');
ok(json<string>('RafonCompanion.nomeCurto("Palavra de Poder: Fortitude")') === 'Fortitu', 'nome curto usa o que vem depois do ":" e corta em 7 letras');
ok(json<string>('RafonCompanion.nomeCurto("Proteção contra Sombra")') === 'Proteçã', 'corta em 7 letras sem quebrar o acento');
ok(json<string>('RafonCompanion.nomeCurto(nil)') === '', 'sem nome fica vazio');
rodar(
  `
  _GSN_ANTES, _GAT_ANTES, _ICL_ANTES = C_Spell.GetSpellName, GetActionText, InCombatLockdown
  InCombatLockdown = function() return false end
  local nomes = { [17] = "Palavra de Poder: Escudo", [7128] = "Toque de Fraqueza", [6346] = "Proteção contra Medo" }
  C_Spell.GetSpellName = function(id) return nomes[id] end
  for i = 1, 12 do
    local b = CreateFrame("CheckButton", "MultiBar7Button" .. i)
    local nomeJogo = b:CreateFontString()
    nomeJogo.SetAlpha = function(self, a) self._alpha = a end
    rawset(b, "Name", nomeJogo)
  end
  _TEXTO_ACAO = {}
  GetActionText = function(slot) return _TEXTO_ACAO[slot] end
  -- cliente novo: macro com #showtooltip devolve o id da MAGIA (17), não o da macro
  _BARRA[169] = { "macro", 17 } _TEXTO_ACAO[169] = "EscudoAmigo"
  _BARRA[170] = { "spell", 7128 }
  _BARRA[171] = { "spell", 6346 }
  _BARRA[172] = { "macro", 5 } _TEXTO_ACAO[172] = "help"
  RafonCompanion.definirOpcao("nomes", true)
  RafonCompanion.atualizarNomesBarra()
`,
  'barra 8',
);
const nomeB8 = (b: string) => limpa(json<string>(`(rawget(_G["${b}"], "rafonNome") and rawget(_G["${b}"], "rafonNome")._texto) or ""`));
ok(nomeB8('MultiBar7Button1') === 'Esc>Am', 'macro com magia ganha o nome certo mesmo quando o jogo devolve o id da magia');
ok(nomeB8('MultiBar7Button2') === 'Toque', 'magia fora da lista ganha nome curto do próprio nome');
ok(nomeB8('MultiBar7Button3') === 'SemMedo', 'Proteção contra Medo tem nome próprio');
ok(nomeB8('MultiBar7Button4') === 'help' && json<number>('rawget(MultiBar7Button4, "Name")._alpha') === 0, 'macro sua também ganha nome colorido (e o cinza do jogo some)');
ok(nomeB8('MultiBar7Button5') === '', 'barra 8 entra nos nomes; lugar vazio continua sem nome');
rodar(
  `for i = 169, 172 do _BARRA[i] = nil end
  C_Spell.GetSpellName, GetActionText, InCombatLockdown = _GSN_ANTES, _GAT_ANTES, _ICL_ANTES
  RafonCompanion.atualizarNomesBarra()`,
  'limpa 1.44.1',
);
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, `nenhum erro anotado ${JSON.stringify(json('RafonCompanionDB.erros'))}`);

console.log('\n1.48.0 (um registro por personagem, mesmo com o mesmo nome):');
// O caso real: o Caçador "Rafon" gravou por cima do Sacerdote "Rafon" na chave do nome
rodar(
  `RafonCompanionDB.personagens["Rafon"] = { nome = "Rafon", classe = "HUNTER", raca = "Skyborne", nivel = 1, xpMax = 400 }
  UnitGUID = function(u) if u == "player" then return "Player-1-0000AAAA" end end
  RafonCompanion.registrar("teste 1.48")`,
  'chave nova',
);
ok(json<string>('RafonCompanion.chave()') === 'Player-1-0000AAAA', 'a chave passa a ser o código único (GUID) do personagem');
ok(json<string>('RafonCompanionDB.personagens["Player-1-0000AAAA"].classe') === 'PRIEST', 'o Sacerdote ganha o registro próprio');
ok(json<string>('RafonCompanionDB.personagens["Player-1-0000AAAA"].guid') === 'Player-1-0000AAAA', 'o registro leva o código para o app');
ok(json<string>('RafonCompanionDB.personagens["Rafon"].classe') === 'HUNTER', 'o registro de outra classe com o mesmo nome não é tocado');
ok(json<string>('RafonCompanion.apelido()') === 'Rafon Bruxo', 'o Sacerdote "Rafon" continua "Rafon Bruxo" no boneco');
rodar(`SlashCmdList.RAFONCOMPANION("apelido rafon teste")`, 'apelido por personagem');
ok(json<string>('RafonCompanionDB.ui.apelidos["Player-1-0000AAAA"]') === 'Rafon Teste', 'o apelido fica guardado só neste personagem');
rodar(`SlashCmdList.RAFONCOMPANION("apelido")`, 'limpa apelido');
ok(json<number>('#(RafonCompanionDB.erros or {})') === 0, `nenhum erro anotado ${JSON.stringify(json('RafonCompanionDB.erros'))}`);

// ---- (testes das fases seguintes entram aqui) ----

if (falhas.length) {
  console.log(`\n❌ ${falhas.length} falha(s)`);
  process.exit(1);
}
console.log('\n✅ Addon OK no teste simulado');
