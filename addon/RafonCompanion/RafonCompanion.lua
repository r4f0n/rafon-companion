-- Bússola de Azeroth (addon) - NÚCLEO
-- Só OBSERVA, MOSTRA e ANOTA. Não anda, não ataca, não clica, não automatiza nada.
-- O WoW salva as anotações em WTF\Account\<conta>\SavedVariables\RafonCompanion.lua
-- quando você dá /reload, desloga ou fecha o jogo.
-- Lua 5.1 (cliente WoW Forever 1.60.1, API Classic).

local NOME_ADDON, RC = ...
RC = RC or {}
_G.RafonCompanion = RC

RC.VERSAO = "1.49.2"
RC.COR = "|cffe3bd5c"       -- dourado
RC.AZUL = "|cff8fb3ff"
RC.VERDE = "|cff4fbf86"
RC.VERMELHO = "|cffef6b6b"
RC.CINZA = "|cffa8b0c6"

RafonCompanionDB = RafonCompanionDB or {}

-- ---------- Erros: nunca travar, sempre anotar ----------
local avisouErro = false
function RC.erro(onde, msg)
  local db = RafonCompanionDB
  db.erros = db.erros or {}
  table.insert(db.erros, 1, { onde = onde, msg = tostring(msg), quando = time and time() or 0, versao = RC.VERSAO })
  while #db.erros > 15 do table.remove(db.erros) end
  if not avisouErro then
    avisouErro = true
    print(RC.COR .. "Bússola de Azeroth|r: algo falhou em '" .. tostring(onde) .. "'. O app vai ler o detalhe no /reload.")
  end
end

--- Chama f(...) protegido. Em erro, anota e devolve nil.
function RC.seguro(onde, f, ...)
  if type(f) ~= "function" then return nil end
  local r = { pcall(f, ...) }
  if r[1] then return select(2, unpack(r)) end
  RC.erro(onde, r[2])
  return nil
end
local seguro = RC.seguro

-- ---------- Barramento de eventos (um quadro só, registro protegido) ----------
local quadro = CreateFrame("Frame")
local ouvintes = {}
RC.eventosIgnorados = {}

--- RC.ouvir("EVENTO", function(evento, ...) end)
function RC.ouvir(evento, fn)
  if not ouvintes[evento] then
    ouvintes[evento] = {}
    local ok = pcall(quadro.RegisterEvent, quadro, evento)
    if not ok then RC.eventosIgnorados[#RC.eventosIgnorados + 1] = evento end
  end
  table.insert(ouvintes[evento], fn)
end

quadro:SetScript("OnEvent", function(_, evento, ...)
  for _, fn in ipairs(ouvintes[evento] or {}) do
    seguro("evento " .. evento, fn, evento, ...)
  end
end)

-- Se o jogo bloquear alguma função do addon, anota QUAL foi (o app mostra no próximo /reload)
local function anotarBloqueio(evento, addon, funcao)
  if addon == "RafonCompanion" then RC.erro("jogo bloqueou (" .. tostring(evento) .. ")", tostring(funcao)) end
end
quadro:RegisterEvent("ADDON_ACTION_FORBIDDEN")
quadro:RegisterEvent("ADDON_ACTION_BLOCKED")
ouvintes.ADDON_ACTION_FORBIDDEN = { anotarBloqueio }
ouvintes.ADDON_ACTION_BLOCKED = { anotarBloqueio }

function RC.depois(segundos, onde, fn)
  if C_Timer and C_Timer.After then
    C_Timer.After(segundos, function() seguro(onde, fn) end)
  else
    seguro(onde, fn)
  end
end

-- ---------- Leituras do personagem ----------
function RC.questsConcluidas()
  local lista = {}
  if C_QuestLog and C_QuestLog.GetAllCompletedQuestIDs then
    local ids = seguro("GetAllCompletedQuestIDs", C_QuestLog.GetAllCompletedQuestIDs)
    if type(ids) == "table" then
      for _, id in ipairs(ids) do lista[#lista + 1] = id end
      return lista
    end
  end
  if GetQuestsCompleted then
    local t = seguro("GetQuestsCompleted", GetQuestsCompleted)
    if type(t) == "table" then
      for id, feita in pairs(t) do
        if feita then lista[#lista + 1] = id end
      end
      table.sort(lista)
      return lista
    end
  end
  if C_QuestLog and C_QuestLog.IsQuestFlaggedCompleted then
    for id = 1, 12000 do
      if C_QuestLog.IsQuestFlaggedCompleted(id) then lista[#lista + 1] = id end
    end
  end
  return lista
end

-- O cliente WoW Forever 1.60 usa partes da API moderna (C_QuestLog, C_SpellBook, C_Reputation...).
-- Cada leitura tenta primeiro a API antiga do Classic e, se não existir, a moderna.

function RC.diarioDeQuests()
  local diario = {}
  if GetNumQuestLogEntries and GetQuestLogTitle then
    local total = seguro("GetNumQuestLogEntries", GetNumQuestLogEntries) or 0
    local zona
    for i = 1, total do
      local titulo, nivel, _, ehCabecalho, _, completa, _, id = GetQuestLogTitle(i)
      if titulo and ehCabecalho then zona = titulo end
      if titulo and not ehCabecalho then
        local q = { id = id or 0, titulo = titulo, nivel = nivel or 0, completa = (completa == 1 or completa == true), objetivos = {}, indice = i, zona = zona }
        local nObj = (GetNumQuestLeaderBoards and seguro("GetNumQuestLeaderBoards", GetNumQuestLeaderBoards, i)) or 0
        for j = 1, nObj do
          local texto, _, feito = GetQuestLogLeaderBoard(j, i)
          if texto then q.objetivos[#q.objetivos + 1] = { texto = texto, feito = feito and true or false } end
        end
        diario[#diario + 1] = q
      end
    end
    return diario
  end
  -- API moderna
  if not (C_QuestLog and C_QuestLog.GetNumQuestLogEntries and C_QuestLog.GetInfo) then return diario end
  local total = seguro("C_QuestLog.GetNumQuestLogEntries", C_QuestLog.GetNumQuestLogEntries) or 0
  local zona
  for i = 1, total do
    local info = C_QuestLog.GetInfo(i)
    if info and info.isHeader then zona = info.title end
    if info and not info.isHeader and not info.isHidden and (info.questID or 0) > 0 then
      local id = info.questID
      local completa = false
      if C_QuestLog.IsComplete then completa = C_QuestLog.IsComplete(id) and true or false end
      if not completa and C_QuestLog.ReadyForTurnIn then completa = C_QuestLog.ReadyForTurnIn(id) and true or false end
      local q = { id = id, titulo = info.title or "?", nivel = info.level or 0, completa = completa, objetivos = {}, indice = i, zona = zona }
      local objs = C_QuestLog.GetQuestObjectives and C_QuestLog.GetQuestObjectives(id) or {}
      for _, o in ipairs(objs) do
        if o.text and o.text ~= "" then
          q.objetivos[#q.objetivos + 1] = { texto = o.text, feito = o.finished and true or false, atual = o.numFulfilled, total = o.numRequired }
        end
      end
      diario[#diario + 1] = q
    end
  end
  return diario
end

--- Progresso de um objetivo: usa os números do jogo ou tira do texto ("2/4 Equipamento" / "Orelha: 7/12")
function RC.contagemObjetivo(o)
  local atual, total = o.atual, o.total
  if (not atual or not total) and o.texto then
    local a, t = o.texto:match("(%d+)%s*/%s*(%d+)")
    atual, total = tonumber(a), tonumber(t)
  end
  return atual, total
end

--- Resumo do progresso de uma quest do diário: "pronta", "2/4", "1/2 objetivos"
function RC.progressoTexto(d)
  if d.completa then return RC.VERDE .. "pronta|r" end
  local objs = d.objetivos or {}
  if #objs == 0 then return "" end
  if #objs == 1 then
    local a, t = RC.contagemObjetivo(objs[1])
    if a and t then return string.format("%d/%d", a, t) end
    return objs[1].feito and (RC.VERDE .. "ok|r") or ""
  end
  local feitos = 0
  for _, o in ipairs(objs) do if o.feito then feitos = feitos + 1 end end
  return string.format("%d/%d objetivos", feitos, #objs)
end

function RC.talentos()
  local r = { livres = 0, arvores = {} }
  if UnitCharacterPoints then r.livres = seguro("UnitCharacterPoints", UnitCharacterPoints, "player") or 0 end
  local numAbas = GetNumTalentTabs and seguro("GetNumTalentTabs", GetNumTalentTabs) or 0
  if numAbas == 0 or not GetNumTalents or not GetTalentInfo then
    -- Cliente 1.60: sistema novo de talentos (C_ClassTalents + C_Traits)
    return seguro("talentos modernos", RC.talentosModernos, r) or r
  end
  for aba = 1, numAbas do
    local nomeAba = seguro("GetTalentTabInfo", GetTalentTabInfo, aba)
    if type(nomeAba) ~= "string" then
      -- algumas versões devolvem (id, nome, ...)
      local _, n2 = GetTalentTabInfo(aba)
      nomeAba = type(n2) == "string" and n2 or ("Árvore " .. aba)
    end
    local arvore = { nome = nomeAba, pontos = 0, talentos = {} }
    for t = 1, (seguro("GetNumTalents", GetNumTalents, aba) or 0) do
      local nome, _, linha, coluna, pontos, maximo = GetTalentInfo(aba, t)
      if nome then
        pontos = pontos or 0
        arvore.pontos = arvore.pontos + pontos
        if pontos > 0 then
          arvore.talentos[#arvore.talentos + 1] = { nome = nome, pontos = pontos, maximo = maximo or 0, linha = linha or 0, coluna = coluna or 0 }
        end
      end
    end
    r.arvores[#r.arvores + 1] = arvore
  end
  return r
end

--- Talentos pelo sistema novo (C_Traits). Junta tudo numa árvore "Talentos".
function RC.talentosModernos(r)
  if not (C_ClassTalents and C_ClassTalents.GetActiveConfigID and C_Traits and C_Traits.GetConfigInfo and C_Traits.GetTreeNodes and C_Traits.GetNodeInfo) then
    return r
  end
  local cfg = C_ClassTalents.GetActiveConfigID()
  if not cfg then return r end
  local info = C_Traits.GetConfigInfo(cfg)
  local arvore = { nome = "Talentos", pontos = 0, talentos = {} }
  for _, arv in ipairs((info and info.treeIDs) or {}) do
    for _, no in ipairs(C_Traits.GetTreeNodes(arv) or {}) do
      local ni = C_Traits.GetNodeInfo(cfg, no)
      local grau = ni and (ni.activeRank or ni.currentRank or 0) or 0
      if grau > 0 then
        arvore.pontos = arvore.pontos + grau
        local nome = "?"
        local entrada = (ni.activeEntry and ni.activeEntry.entryID) or (ni.entryIDs and ni.entryIDs[1])
        if entrada and C_Traits.GetEntryInfo and C_Traits.GetDefinitionInfo then
          local ei = C_Traits.GetEntryInfo(cfg, entrada)
          local di = ei and ei.definitionID and C_Traits.GetDefinitionInfo(ei.definitionID)
          if di then
            nome = di.overrideName
              or (di.spellID and C_Spell and C_Spell.GetSpellName and C_Spell.GetSpellName(di.spellID))
              or (di.spellID and GetSpellInfo and GetSpellInfo(di.spellID))
              or nome
          end
        end
        arvore.talentos[#arvore.talentos + 1] = { nome = nome, pontos = grau, maximo = ni.maxRanks or 0 }
      end
    end
    if C_Traits.GetTreeCurrencyInfo then
      local moedas = C_Traits.GetTreeCurrencyInfo(cfg, arv, false)
      if moedas and moedas[1] and moedas[1].quantity then r.livres = moedas[1].quantity end
    end
  end
  r.arvores = { arvore }
  r.sistema = "traits"
  return r
end

-- ---------- 1.30.0: árvore de talentos COMPLETA (só leitura) ----------
-- O WoW Forever tem talentos diferentes do Classic. Para a build certa, o addon anota a árvore
-- inteira do jogo: cada talento com posição, pontos (atual e máximo), o que faz e o que libera.
local arvoreCache, arvoreSuja = nil, true

local function nomeEDescricao(spellID)
  if not spellID then return nil, nil end
  local nome = (C_Spell and C_Spell.GetSpellName and C_Spell.GetSpellName(spellID)) or (GetSpellInfo and GetSpellInfo(spellID))
  local desc = (C_Spell and C_Spell.GetSpellDescription and C_Spell.GetSpellDescription(spellID)) or (GetSpellDescription and GetSpellDescription(spellID))
  if desc == "" then desc = nil end
  return nome, desc
end

function RC.lerArvoreTalentos()
  if not (C_ClassTalents and C_ClassTalents.GetActiveConfigID and C_Traits and C_Traits.GetConfigInfo and C_Traits.GetTreeNodes and C_Traits.GetNodeInfo) then
    return nil
  end
  local cfg = C_ClassTalents.GetActiveConfigID()
  if not cfg then return nil end
  local info = C_Traits.GetConfigInfo(cfg)
  local r = { lidoEm = time(), nos = {} }
  for _, arv in ipairs((info and info.treeIDs) or {}) do
    r.arvoreID = arv
    for _, no in ipairs(C_Traits.GetTreeNodes(arv) or {}) do
      local ni = C_Traits.GetNodeInfo(cfg, no)
      if ni and (ni.isVisible ~= false) then
        local item = {
          id = no, x = ni.posX, y = ni.posY, max = ni.maxRanks or 0,
          pontos = ni.activeRank or ni.currentRank or 0,
          sub = ni.subTreeID, tipo = ni.type, libera = {}, opcoes = {},
        }
        for _, aresta in ipairs(ni.visibleEdges or {}) do
          if aresta.targetNode then item.libera[#item.libera + 1] = aresta.targetNode end
        end
        for _, entrada in ipairs(ni.entryIDs or {}) do
          local ei = C_Traits.GetEntryInfo and C_Traits.GetEntryInfo(cfg, entrada)
          local di = ei and ei.definitionID and C_Traits.GetDefinitionInfo and C_Traits.GetDefinitionInfo(ei.definitionID)
          if di then
            local nome, desc = nomeEDescricao(di.spellID)
            item.opcoes[#item.opcoes + 1] = { entrada = entrada, spell = di.spellID, nome = di.overrideName or nome, desc = desc }
          end
        end
        local o = item.opcoes[1]
        if o then item.nome, item.spell, item.desc = o.nome, o.spell, o.desc end
        r.nos[#r.nos + 1] = item
      end
    end
  end
  return r
end

-- Anotada uma vez e de novo só quando os talentos mudam (a árvore inteira é grande)
RC.extras = RC.extras or {}
RC.extras.arvoreTalentos = function(anterior)
  if arvoreSuja or not arvoreCache then
    local nova = seguro("arvore de talentos", RC.lerArvoreTalentos)
    if nova and #nova.nos > 0 then arvoreCache, arvoreSuja = nova, false end
  end
  return arvoreCache or anterior
end
for _, ev in ipairs({ "TRAIT_CONFIG_UPDATED", "PLAYER_TALENT_UPDATE", "CHARACTER_POINTS_CHANGED", "PLAYER_LEVEL_UP" }) do
  RC.ouvir(ev, function() arvoreSuja = true end)
end

function RC.magiasConhecidas()
  local lista = {}
  if GetNumSpellTabs and GetSpellTabInfo and GetSpellBookItemName then
    local tipoLivro = (BOOKTYPE_SPELL or "spell")
    for aba = 1, (seguro("GetNumSpellTabs", GetNumSpellTabs) or 0) do
      local _, _, inicio, quantidade = GetSpellTabInfo(aba)
      for slot = (inicio or 0) + 1, (inicio or 0) + (quantidade or 0) do
        local nome, grau = GetSpellBookItemName(slot, tipoLivro)
        local id
        if GetSpellBookItemInfo then
          local _, spellId = GetSpellBookItemInfo(slot, tipoLivro)
          id = spellId
        end
        if nome then lista[#lista + 1] = { id = id or 0, nome = nome, grau = grau or "" } end
      end
    end
    return lista
  end
  -- API moderna
  if not (C_SpellBook and C_SpellBook.GetNumSpellBookSkillLines and C_SpellBook.GetSpellBookSkillLineInfo and C_SpellBook.GetSpellBookItemInfo) then return lista end
  local banco = (Enum and Enum.SpellBookSpellBank and Enum.SpellBookSpellBank.Player) or 0
  for linha = 1, (seguro("C_SpellBook.GetNumSpellBookSkillLines", C_SpellBook.GetNumSpellBookSkillLines) or 0) do
    local info = C_SpellBook.GetSpellBookSkillLineInfo(linha)
    if info then
      local inicio, quantidade = info.itemIndexOffset or 0, info.numSpellBookItems or 0
      for slot = inicio + 1, inicio + quantidade do
        local item = C_SpellBook.GetSpellBookItemInfo(slot, banco)
        if item and item.name and (item.spellID or 0) > 0 and not item.isPassive then
          lista[#lista + 1] = { id = item.spellID, nome = item.name, grau = item.subName or "" }
        end
      end
    end
  end
  return lista
end

--- Conhece a magia? (antiga, moderna ou só do jogador)
function RC.conheceMagia(id)
  if not id then return false end
  if IsSpellKnown and IsSpellKnown(id) then return true end
  if IsPlayerSpell and IsPlayerSpell(id) then return true end
  if C_SpellBook and C_SpellBook.IsSpellKnown and C_SpellBook.IsSpellKnown(id) then return true end
  return false
end
RC.podeVerMagias = function()
  return (IsSpellKnown or IsPlayerSpell or (C_SpellBook and C_SpellBook.IsSpellKnown)) ~= nil
end

function RC.profissoes()
  local lista = {}
  if GetNumSkillLines and GetSkillLineInfo then
    for i = 1, (seguro("GetNumSkillLines", GetNumSkillLines) or 0) do
      local nome, ehCabecalho, _, nivel, _, _, maximo = GetSkillLineInfo(i)
      if nome and not ehCabecalho then lista[#lista + 1] = { nome = nome, nivel = nivel or 0, maximo = maximo or 0 } end
    end
    return lista
  end
  -- API moderna
  if GetProfessions and GetProfessionInfo then
    local indices = { GetProfessions() }
    for i = 1, 6 do
      local idx = indices[i]
      if idx then
        local nome, _, nivel, maximo = GetProfessionInfo(idx)
        if nome then lista[#lista + 1] = { nome = nome, nivel = nivel or 0, maximo = maximo or 0 } end
      end
    end
  end
  return lista
end

--- Lista quais funções existem neste cliente (o app lê isso para acertar a próxima versão)
function RC.sondarApi()
  local nomes = {
    "GetNumQuestLogEntries", "GetQuestLogTitle", "GetQuestsCompleted", "GetNumTalentTabs", "GetTalentTabInfo", "GetNumTalents",
    "GetTalentInfo", "UnitCharacterPoints", "GetNumSpellTabs", "GetSpellBookItemName", "IsSpellKnown", "IsPlayerSpell",
    "GetNumFactions", "GetFactionInfo", "GetNumSkillLines", "GetSkillLineInfo", "GetProfessions", "GetItemStats",
    "GetContainerNumFreeSlots", "GetBindLocation", "GetPlayerFacing", "NumTaxiNodes", "TooltipDataProcessor",
    "issecretvalue", "canaccessvalue", "UnitHealthPercent", "UnitPowerPercent", "UnitHealthMissing",
    -- 1.36: mapa da quest selecionada
    "GetQuestUiMapID", "QuestMapFrame_ShowQuestDetails", "GetUnitSpeed",
    -- 1.37: /rafon macros
    "CreateMacro", "GetMacroIndexByName", "GetNumMacros", "MultiBar5Button1",
    -- 1.38: ícones e nomes das macros
    "EditMacro", "GetMacroInfo", "GetFileIDFromPath",
  }
  local mods = {
    C_QuestLog = { "GetNumQuestLogEntries", "GetInfo", "GetQuestObjectives", "IsComplete", "ReadyForTurnIn", "GetAllCompletedQuestIDs", "IsQuestFlaggedCompleted", "GetQuestsOnMap", "GetNextWaypoint", "GetQuestTagInfo", "GetSelectedQuest" },
    -- 1.35: quest acompanhada (clique na lista de missões do jogo)
    C_SuperTrack = { "GetSuperTrackedQuestID", "SetSuperTrackedQuestID" },
    C_Spell = { "GetSpellName", "GetSpellInfo" },
    C_SpellBook = { "GetNumSpellBookSkillLines", "GetSpellBookSkillLineInfo", "GetSpellBookItemInfo", "IsSpellKnown" },
    C_Reputation = { "GetNumFactions", "GetFactionDataByIndex" },
    C_Container = { "GetContainerNumFreeSlots", "GetContainerItemID", "GetContainerItemInfo" },
    C_Item = { "GetItemInfo", "GetItemStats" },
    C_Map = { "GetBestMapForUnit", "GetPlayerMapPosition", "GetWorldPosFromMapPos", "GetMapInfo", "GetMapChildrenInfo" },
    C_EncounterJournal = { "GetDungeonEntrancesForMap" },
    C_SpecializationInfo = { "GetTalentInfo", "GetSpecialization" },
    C_ClassTalents = { "GetActiveConfigID" },
    C_Traits = { "GetConfigInfo", "GetTreeNodes", "GetNodeInfo", "GetEntryInfo", "GetDefinitionInfo", "GetTreeCurrencyInfo" },
    C_TalentUI = {},
    C_CurveUtil = { "CreateCurve", "CreateColorCurve" },
  }
  local r = {}
  for _, n in ipairs(nomes) do r[n] = _G[n] ~= nil end
  for mod, fns in pairs(mods) do
    local m = _G[mod]
    r[mod] = m ~= nil
    if m then for _, f in ipairs(fns) do r[mod .. "." .. f] = m[f] ~= nil end end
  end
  return r
end

-- Pontos de voo: lidos quando o mapa de voo do grifo está aberto
local function lerVoos(anteriores)
  local voos = {}
  for _, nome in ipairs(anteriores or {}) do voos[nome] = true end
  if NumTaxiNodes and TaxiNodeName then
    for i = 1, (seguro("NumTaxiNodes", NumTaxiNodes) or 0) do
      local nome = TaxiNodeName(i)
      local tipo = TaxiNodeGetType and TaxiNodeGetType(i) or "REACHABLE"
      if nome and tipo ~= "NONE" then voos[nome] = true end
    end
  end
  local lista = {}
  for nome in pairs(voos) do lista[#lista + 1] = nome end
  table.sort(lista)
  return lista
end

-- ---------- Foto completa do personagem ----------
-- A chave é o código único do personagem (GUID). Até a 1.47 era só o nome, e dois personagens
-- com o mesmo nome (ex.: "Rafon" Sacerdote e "Rafon" Caçador) gravavam um por cima do outro.
-- A anotação antiga com o nome passa para a chave nova só se for da mesma classe e raça.
local chaveCerta
local function migrarChaveAntiga(nome, guid)
  local db = RafonCompanionDB
  if not db or not db.personagens or db.personagens[guid] then return end
  local velho = db.personagens[nome]
  local _, classe = UnitClass("player")
  local _, raca = UnitRace("player")
  if velho and velho.classe == classe and velho.raca == raca then
    velho.guid = guid
    db.personagens[guid] = velho
    db.personagens[nome] = nil
    if db.zonasVisitadas and db.zonasVisitadas[nome] then
      db.zonasVisitadas[guid] = db.zonasVisitadas[nome]
      db.zonasVisitadas[nome] = nil
    end
  end
end

function RC.chave()
  if chaveCerta then return chaveCerta end
  local nome = UnitName("player") or "?"
  local guid = UnitGUID and UnitGUID("player")
  if not guid or guid == "" or not RafonCompanionDB then return nome end
  chaveCerta = guid
  migrarChaveAntiga(nome, guid)
  return guid
end

local tempoJogado
local voosAbertos = false
RC.extras = RC.extras or {} -- outras partes do addon acrescentam campos: RC.extras.nome = function() return valor end

function RC.registrar(motivo)
  local db = RafonCompanionDB
  db.versaoAddon = RC.VERSAO
  db.personagens = db.personagens or {}
  local anterior = db.personagens[RC.chave()] or {}
  -- Ao sair do jogo, este cliente já "esvaziou" os dados (XP máx. 0, sem quests, sem dinheiro).
  -- Nesse caso guardamos a última anotação boa em vez de apagá-la.
  if (UnitXPMax("player") or 0) <= 0 then
    if anterior.nome then
      anterior.saiuEm = time()
      RC.ultimaFoto = anterior
    end
    return anterior
  end
  local voos = anterior.voos or {}
  if voosAbertos then voos = seguro("voos", lerVoos, voos) or voos end
  local _, classe = UnitClass("player")
  local _, raca = UnitRace("player")
  local p = {
    voos = voos,
    nome = UnitName("player"),
    guid = (UnitGUID and UnitGUID("player")) or nil,
    reino = (GetRealmName and seguro("GetRealmName", GetRealmName)) or "",
    classe = classe,
    raca = raca,
    faccao = (UnitFactionGroup and seguro("UnitFactionGroup", UnitFactionGroup, "player")) or "",
    nivel = UnitLevel("player") or 0,
    xp = UnitXP("player") or 0,
    xpMax = UnitXPMax("player") or 0,
    descansado = (GetXPExhaustion and seguro("GetXPExhaustion", GetXPExhaustion)) or 0,
    dinheiro = (GetMoney and seguro("GetMoney", GetMoney)) or 0,
    zona = (GetRealZoneText and seguro("GetRealZoneText", GetRealZoneText)) or "",
    subzona = (GetSubZoneText and seguro("GetSubZoneText", GetSubZoneText)) or "",
    pedra = (GetBindLocation and seguro("GetBindLocation", GetBindLocation)) or "",
    concluidas = seguro("concluidas", RC.questsConcluidas) or {},
    diario = seguro("diario", RC.diarioDeQuests) or {},
    talentos = seguro("talentos", RC.talentos) or { livres = 0, arvores = {} },
    magias = seguro("magias", RC.magiasConhecidas) or {},
    profissoes = seguro("profissoes", RC.profissoes) or {},
    tempoJogado = tempoJogado or anterior.tempoJogado or 0,
    atualizado = time(),
    motivo = motivo,
  }
  for nome, fn in pairs(RC.extras) do
    p[nome] = seguro("extra " .. nome, fn, anterior[nome])
  end
  db.personagens[RC.chave()] = p
  RC.ultimaFoto = p
  return p
end

local pendente = false
function RC.registrarDepois(motivo)
  -- Junta vários eventos seguidos num registro só
  if pendente then return end
  pendente = true
  RC.depois(2, "registrar", function()
    pendente = false
    RC.registrar(motivo)
  end)
end

-- ---------- Diagnóstico (ajuda o app a achar problemas sem print) ----------
local function diagnostico()
  local db = RafonCompanionDB
  local versao, build, data, toc = nil, nil, nil, nil
  if GetBuildInfo then versao, build, data, toc = GetBuildInfo() end
  db.diagnostico = {
    versaoAddon = RC.VERSAO,
    versaoJogo = versao,
    build = build,
    tocJogo = toc,
    api = RC.sondarApi and RC.sondarApi() or nil,
    eventosIgnorados = RC.eventosIgnorados,
    buscaQuest = RC.ultimaBuscaQuest, -- 1.36: como o addon achou o mapa da última quest escolhida
    temDados = RafonCompanionDados ~= nil,
    quando = time(),
  }
end

-- ---------- Eventos de anotação ----------
--- Os dados do app são de Sacerdote. Em outra classe (ex.: o Bruxo do amigo):
--- tira as quests de classe que não são dele e desliga magias, build e treinadores de Sacerdote.
function RC.ajustarDadosDaClasse()
  local d = RafonCompanionDados
  if not d or d.ajustado or not UnitClass then return end
  local _, minha = UnitClass("player")
  if not minha then return end
  d.ajustado = true
  for id, q in pairs(d.quests or {}) do
    if q.cl and q.cl ~= minha then d.quests[id] = nil end
  end
  if d.classe and d.classe ~= minha then
    RC.outraClasse = true
    d.magias, d.build, d.treinadores = {}, {}, {}
  end
end
seguro("classe dos dados", RC.ajustarDadosDaClasse)

RC.ouvir("PLAYER_LOGIN", function()
  seguro("classe dos dados", RC.ajustarDadosDaClasse)
  seguro("diagnostico", diagnostico)
  RC.depois(5, "registrar login", function() RC.registrar("PLAYER_LOGIN") end)
end)
RC.ouvir("PLAYER_ENTERING_WORLD", function() RC.registrarDepois("PLAYER_ENTERING_WORLD") end)
for _, ev in ipairs({
  "PLAYER_LEVEL_UP", "QUEST_TURNED_IN", "QUEST_ACCEPTED", "QUEST_REMOVED", "QUEST_LOG_UPDATE",
  "PLAYER_XP_UPDATE", "PLAYER_MONEY", "CHARACTER_POINTS_CHANGED", "LEARNED_SPELL_IN_TAB", "SKILL_LINES_CHANGED",
}) do
  RC.ouvir(ev, function(evento) RC.registrarDepois(evento) end)
end
RC.ouvir("TIME_PLAYED_MSG", function(_, total)
  tempoJogado = total
  RC.registrarDepois("TIME_PLAYED_MSG")
end)
RC.ouvir("TAXIMAP_OPENED", function()
  voosAbertos = true
  seguro("voos", RC.registrar, "TAXIMAP_OPENED")
  voosAbertos = false
end)
RC.ouvir("PLAYER_LOGOUT", function()
  seguro("diagnostico", diagnostico)
  RC.registrar("PLAYER_LOGOUT") -- na saída, registra na hora
end)

-- ---------- /rafon ----------
local function dinheiroTexto(cobre)
  cobre = math.floor(cobre or 0)
  return string.format("%do %dp %dc", math.floor(cobre / 10000), math.floor((cobre % 10000) / 100), cobre % 100)
end
RC.dinheiroTexto = dinheiroTexto

RC.comandos = {} -- outras partes registram subcomandos: RC.comandos.nome = function(resto) end

-- ---------- Opções (caixinhas da aba Opções do painel) ----------
-- Cada ajuda liga/desliga aqui. Guardado em RafonCompanionDB.ui.opcoes.
-- 1.46.0: cada opção tem grupo (caixa com título na aba Opções) e uma linha explicando o que faz.
RC.GRUPOS_OPCOES = {
  { id = "barra", titulo = "Barra de ações" },
  { id = "alertas", titulo = "Alertas e lembretes" },
  { id = "quests", titulo = "Quests e rota" },
  { id = "mapa", titulo = "Mapa e minimapa" },
  { id = "dupla", titulo = "Dupla" },
  { id = "contadores", titulo = "Contadores e visual" },
}
RC.OPCOES = {
  { chave = "nomes", rotulo = "Nomes na barra", padrao = true, grupo = "barra", dica = "Nome curto do que faz em cima de cada botão" },
  { chave = "nomesDentro", rotulo = "Nomes dentro do botão", padrao = false, grupo = "barra", dica = "O nome fica dentro do botão, não em cima" },
  { chave = "nomesGrandes", rotulo = "Nomes maiores", padrao = false, grupo = "barra", dica = "Letra maior nos nomes dos botões" },
  { chave = "dicas", rotulo = "Dicas nas magias", padrao = true, grupo = "barra", dica = "Dica de uso quando passa o mouse na magia" },
  { chave = "vida", rotulo = "Alerta de vida baixa", padrao = true, grupo = "alertas", dica = "Aviso grande na tela: SE CURA! ou CURE AMIGO!" },
  { chave = "mana", rotulo = "Alerta de mana baixa", padrao = true, grupo = "alertas", dica = "Avisa a hora de parar e beber" },
  { chave = "buffs", rotulo = "Lembrete de buffs", padrao = true, grupo = "alertas", dica = "Avisa quando um buff seu acabou" },
  { chave = "botaoCerto", rotulo = "Botão certo acende", padrao = true, grupo = "barra", dica = "Acende o botão da magia certa para a hora" },
  { chave = "morte", rotulo = "Por que eu morri?", padrao = true, grupo = "alertas", dica = "Depois de morrer, explica o que aconteceu" },
  { chave = "mobQuest", rotulo = "Mob da quest no balão", padrao = true, grupo = "quests", dica = "No balão do bicho, de qual quest ele é" },
  { chave = "juntas", rotulo = "Quests juntas na área", padrao = true, grupo = "quests", dica = "Quests pertinho para fazer na mesma viagem" },
  { chave = "lixo", rotulo = "Lixo na bolsa", padrao = true, grupo = "alertas", dica = "No vendedor, lembra de vender os itens cinza" },
  { chave = "nivel", rotulo = "Checklist ao subir nível", padrao = true, grupo = "alertas", dica = "Magias novas, talento e barra ao subir" },
  { chave = "sessao", rotulo = "Resumo da sessão", padrao = true, grupo = "contadores", dica = "Ao entrar, mostra como foi a última sessão" },
  { chave = "ouro", rotulo = "Ouro por hora", padrao = true, grupo = "contadores", dica = "Ganho de ouro no rodapé do painel" },
  { chave = "dupla", rotulo = "Dupla no jogo", padrao = true, grupo = "dupla", dica = "Troca a quest e o alvo com o amigo no grupo" },
  { chave = "parceiro", rotulo = "Avisos do parceiro", padrao = true, grupo = "dupla", dica = "Avisa quando o amigo precisa de cura ou buff" },
  { chave = "boneco", rotulo = "Bonequinho do equip.", padrao = true, grupo = "contadores", dica = "Boneco com o estado das peças equipadas" },
  { chave = "minimapa", rotulo = "Minimapa quadrado", padrao = true, grupo = "mapa", dica = "Minimapa quadrado e maior (/rafon minimapa)" },
  { chave = "bicho", rotulo = "Bicho do amigo", padrao = true, grupo = "dupla", dica = "Quadrinho com a vida do bicho do amigo" },
  { chave = "rota", rotulo = "Rota do dia", padrao = true, grupo = "quests", dica = "Paradas na ordem certa para andar menos" },
  { chave = "rotaSeta", rotulo = "Seta segue a rota", padrao = true, grupo = "quests", dica = "A seta aponta a próxima parada da rota" },
  { chave = "valeAPena", rotulo = "Vale a pena?", padrao = true, grupo = "quests", dica = "Selo dizendo se a quest compensa" },
  { chave = "servicos", rotulo = "Serviços no mapa", padrao = true, grupo = "mapa", dica = "Marcas dos NPCs de serviço no mapa da cidade" },
  { chave = "servComercio", rotulo = "Mapa: comércio", padrao = true, grupo = "mapa", dica = "Vendedores, banco, leilão e correio" },
  { chave = "servTreino", rotulo = "Mapa: treinadores", padrao = true, grupo = "mapa", dica = "Treinadores de classe, profissão e armas" },
  { chave = "servViagem", rotulo = "Mapa: viagem e outros", padrao = true, grupo = "mapa", dica = "Voo, estalagem, guilda e estábulo" },
  { chave = "contadorXp", rotulo = "Contador de XP", padrao = true, grupo = "contadores", dica = "XP por bicho, ritmo e quanto falta (/rafon xp)" },
  { chave = "botaoMinimapa", rotulo = "Botão no minimapa", padrao = true, grupo = "mapa", dica = "Botão redondo: clique abre o painel" },
}
RC.aoMudarOpcao = {} -- chave -> função chamada quando a caixinha muda

function RC.opcao(chave)
  local ui = RafonCompanionDB and RafonCompanionDB.ui
  local v = ui and ui.opcoes and ui.opcoes[chave]
  if v ~= nil then return v end
  if chave == "nomes" and ui and ui.nomesBarra == false then return false end -- versão 1.19 guardava aqui
  for _, o in ipairs(RC.OPCOES) do
    if o.chave == chave then return o.padrao end
  end
  return true
end

function RC.definirOpcao(chave, valor)
  RafonCompanionDB.ui = RafonCompanionDB.ui or {}
  RafonCompanionDB.ui.opcoes = RafonCompanionDB.ui.opcoes or {}
  RafonCompanionDB.ui.opcoes[chave] = valor and true or false
  local fn = RC.aoMudarOpcao[chave]
  if fn then seguro("opção " .. chave, fn, valor and true or false) end
end

-- Atalhos de teclado (Bindings.xml): Esc > Opções > Teclas de atalho > Bússola de Azeroth
BINDING_HEADER_RAFON = "Bússola de Azeroth"
BINDING_NAME_RAFON_PAINEL = "Abrir/fechar o painel do Rafon"
BINDING_NAME_RAFON_SETA = "Mostrar/esconder a seta"
function RafonCompanion_AlternarPainel()
  if RC.alternarPainel then seguro("atalho painel", RC.alternarPainel) end
end
function RafonCompanion_AlternarSeta()
  if RC.alternarSeta then seguro("atalho seta", RC.alternarSeta) end
end

SLASH_RAFONCOMPANION1 = "/rafon"
SlashCmdList["RAFONCOMPANION"] = function(msg)
  msg = (msg or ""):lower():gsub("^%s+", ""):gsub("%s+$", "")
  local cmd, resto = msg:match("^(%S*)%s*(.-)$")
  if cmd and cmd ~= "" and RC.comandos[cmd] then
    seguro("/rafon " .. cmd, RC.comandos[cmd], resto)
    return
  end
  if cmd == "dados" then
    local d = RafonCompanionDados
    if not d then
      print(RC.COR .. "Bússola de Azeroth|r: dados do app não carregados. Use \"Instalar addon\" no app e reabra o jogo.")
      return
    end
    local nq = 0
    for _ in pairs(d.quests or {}) do nq = nq + 1 end
    print(RC.COR .. "Bússola de Azeroth|r - dados do app (" .. (d.versao or "?") .. ")")
    print(string.format("%d quests, %d magias do treinador, %d passos de talento, %d estalagens, %d voos", nq, #(d.magias or {}), #(d.build or {}), #(d.estalagens or {}), #(d.voos or {})))
    return
  end
  if cmd == "resumo" or (cmd == "" and not RC.alternarPainel) then
    local p = RC.registrar("/rafon")
    print(RC.COR .. "Bússola de Azeroth|r v" .. RC.VERSAO)
    print(string.format("Nível %d - %d/%d XP - descansado: %d", p.nivel, p.xp, p.xpMax, p.descansado))
    print(string.format("Quests concluídas: %d - no diário: %d - magias: %d", #p.concluidas, #p.diario, #p.magias))
    print("Pedra de Regresso: " .. (p.pedra or "?") .. " - Dinheiro: " .. dinheiroTexto(p.dinheiro or 0))
    print(RC.COR .. "Digite /reload para o app receber os dados agora.|r")
    return
  end
  if cmd == "" and RC.alternarPainel then
    RC.alternarPainel()
    return
  end
  print(RC.COR .. "Bússola de Azeroth|r comandos: /rafon (painel), /rafon resumo, /rafon dados" .. (RC.ajudaExtra or ""))
end
