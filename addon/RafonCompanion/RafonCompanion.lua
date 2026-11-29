-- Rafon Companion (addon)
-- Só OBSERVA e anota informações do personagem para o app Rafon Companion.
-- Não anda, não ataca, não clica, não automatiza nada.
-- O WoW salva estas anotações em WTF\Account\<conta>\SavedVariables\RafonCompanion.lua
-- quando você dá /reload, desloga ou fecha o jogo.

local NOME_ADDON = ...
local VERSAO = "1.2.0"

RafonCompanionDB = RafonCompanionDB or {}

local function seguro(f, ...)
  local ok, a, b, c, d, e, f2, g, h, i, j = pcall(f, ...)
  if ok then return a, b, c, d, e, f2, g, h, i, j end
  return nil
end

local function chavePersonagem()
  local nome = UnitName("player") or "?"
  local reino = GetRealmName and GetRealmName() or "?"
  return nome .. " - " .. reino
end

-- ---------- Quests concluídas ----------
local function questsConcluidas()
  local lista = {}
  if C_QuestLog and C_QuestLog.GetAllCompletedQuestIDs then
    local ids = seguro(C_QuestLog.GetAllCompletedQuestIDs)
    if ids then
      for _, id in ipairs(ids) do lista[#lista + 1] = id end
      return lista
    end
  end
  if GetQuestsCompleted then
    local t = seguro(GetQuestsCompleted)
    if t then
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

-- ---------- Diário de quests ----------
local function diarioDeQuests()
  local diario = {}
  if not GetNumQuestLogEntries or not GetQuestLogTitle then return diario end
  local total = seguro(GetNumQuestLogEntries) or 0
  for i = 1, total do
    local titulo, nivel, _, ehCabecalho, _, completa, _, id = GetQuestLogTitle(i)
    if titulo and not ehCabecalho then
      local q = { id = id or 0, titulo = titulo, nivel = nivel or 0, completa = (completa == 1 or completa == true), objetivos = {} }
      local nObj = (GetNumQuestLeaderBoards and seguro(GetNumQuestLeaderBoards, i)) or 0
      for j = 1, nObj do
        local texto, _, feito = GetQuestLogLeaderBoard(j, i)
        if texto then q.objetivos[#q.objetivos + 1] = { texto = texto, feito = feito and true or false } end
      end
      diario[#diario + 1] = q
    end
  end
  return diario
end

-- ---------- Talentos ----------
local function talentos()
  local r = { livres = 0, arvores = {} }
  if UnitCharacterPoints then r.livres = seguro(UnitCharacterPoints, "player") or 0 end
  if not GetNumTalentTabs or not GetNumTalents or not GetTalentInfo then return r end
  for aba = 1, (seguro(GetNumTalentTabs) or 0) do
    local nomeAba = seguro(GetTalentTabInfo, aba)
    if type(nomeAba) ~= "string" then nomeAba = "Árvore " .. aba end
    local arvore = { nome = nomeAba, pontos = 0, talentos = {} }
    for t = 1, (seguro(GetNumTalents, aba) or 0) do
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

-- ---------- Magias conhecidas ----------
local function magiasConhecidas()
  local lista = {}
  if not GetNumSpellTabs or not GetSpellTabInfo then return lista end
  local tipoLivro = (BOOKTYPE_SPELL or "spell")
  for aba = 1, (seguro(GetNumSpellTabs) or 0) do
    local _, _, inicio, quantidade = GetSpellTabInfo(aba)
    for slot = (inicio or 0) + 1, (inicio or 0) + (quantidade or 0) do
      local nome, grau = nil, nil
      if GetSpellBookItemName then nome, grau = GetSpellBookItemName(slot, tipoLivro) end
      local id = nil
      if GetSpellBookItemInfo then
        local _, spellId = GetSpellBookItemInfo(slot, tipoLivro)
        id = spellId
      end
      if nome then lista[#lista + 1] = { id = id or 0, nome = nome, grau = grau or "" } end
    end
  end
  return lista
end

-- ---------- Profissões / habilidades ----------
local function profissoes()
  local lista = {}
  if not GetNumSkillLines or not GetSkillLineInfo then return lista end
  for i = 1, (seguro(GetNumSkillLines) or 0) do
    local nome, ehCabecalho, _, nivel, _, _, maximo = GetSkillLineInfo(i)
    if nome and not ehCabecalho then lista[#lista + 1] = { nome = nome, nivel = nivel or 0, maximo = maximo or 0 } end
  end
  return lista
end

-- ---------- Pontos de voo (lidos quando o mapa de voo do grifo é aberto) ----------
local function lerVoos(anteriores)
  local voos = {}
  for _, nome in ipairs(anteriores or {}) do voos[nome] = true end
  if NumTaxiNodes and TaxiNodeName then
    for i = 1, (seguro(NumTaxiNodes) or 0) do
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
local tempoJogado = nil
local voosAbertos = false

local function registrar(motivo)
  local db = RafonCompanionDB
  db.versaoAddon = VERSAO
  db.personagens = db.personagens or {}
  local _, classe = UnitClass("player")
  local _, raca = UnitRace("player")
  local anterior = db.personagens[chavePersonagem()] or {}
  local voos = anterior.voos or {}
  if voosAbertos then voos = lerVoos(voos) end
  local p = {
    voos = voos,
    nome = UnitName("player"),
    reino = GetRealmName and GetRealmName() or "",
    classe = classe,
    raca = raca,
    faccao = UnitFactionGroup and UnitFactionGroup("player") or "",
    nivel = UnitLevel("player"),
    xp = UnitXP("player"),
    xpMax = UnitXPMax("player"),
    descansado = GetXPExhaustion and (GetXPExhaustion() or 0) or 0,
    dinheiro = GetMoney and GetMoney() or 0,
    zona = GetRealZoneText and GetRealZoneText() or "",
    subzona = GetSubZoneText and GetSubZoneText() or "",
    pedra = GetBindLocation and GetBindLocation() or "",
    concluidas = questsConcluidas(),
    diario = diarioDeQuests(),
    talentos = talentos(),
    magias = magiasConhecidas(),
    profissoes = profissoes(),
    tempoJogado = tempoJogado or (db.personagens[chavePersonagem()] and db.personagens[chavePersonagem()].tempoJogado) or 0,
    atualizado = time(),
    motivo = motivo,
  }
  db.personagens[chavePersonagem()] = p
  return p
end

-- ---------- Eventos ----------
local quadro = CreateFrame("Frame")
local pendente = false

local function registrarDepois(motivo)
  -- Junta vários eventos seguidos num registro só
  if pendente then return end
  pendente = true
  C_Timer.After(2, function()
    pendente = false
    seguro(registrar, motivo)
  end)
end

quadro:RegisterEvent("PLAYER_LOGIN")
quadro:RegisterEvent("PLAYER_LEVEL_UP")
quadro:RegisterEvent("QUEST_TURNED_IN")
quadro:RegisterEvent("QUEST_ACCEPTED")
quadro:RegisterEvent("QUEST_REMOVED")
quadro:RegisterEvent("PLAYER_XP_UPDATE")
quadro:RegisterEvent("PLAYER_MONEY")
quadro:RegisterEvent("CHARACTER_POINTS_CHANGED")
quadro:RegisterEvent("LEARNED_SPELL_IN_TAB")
quadro:RegisterEvent("SKILL_LINES_CHANGED")
quadro:RegisterEvent("TIME_PLAYED_MSG")
quadro:RegisterEvent("PLAYER_LOGOUT")
quadro:RegisterEvent("TAXIMAP_OPENED")

quadro:SetScript("OnEvent", function(_, evento, a1)
  if evento == "TAXIMAP_OPENED" then
    voosAbertos = true
    seguro(registrar, evento)
    voosAbertos = false
  elseif evento == "TIME_PLAYED_MSG" then
    tempoJogado = a1
    registrarDepois(evento)
  elseif evento == "PLAYER_LOGOUT" then
    seguro(registrar, evento) -- na saída, registra na hora
  elseif evento == "PLAYER_LOGIN" then
    C_Timer.After(5, function() seguro(registrar, evento) end)
  else
    registrarDepois(evento)
  end
end)

-- ---------- /rafon ----------
local function dinheiroTexto(cobre)
  local o = math.floor(cobre / 10000)
  local p = math.floor((cobre % 10000) / 100)
  local c = cobre % 100
  return string.format("%do %dp %dc", o, p, c)
end

SLASH_RAFONCOMPANION1 = "/rafon"
SlashCmdList["RAFONCOMPANION"] = function(msg)
  local cor = "|cffe3bd5c"
  msg = (msg or ""):lower():gsub("^%s+", ""):gsub("%s+$", "")
  if msg == "dados" then
    local d = RafonCompanionDados
    if not d then
      print(cor .. "Rafon Companion|r: dados do app não carregados. Use \"Instalar addon\" no app e reabra o jogo.")
      return
    end
    local nq = 0
    for _ in pairs(d.quests or {}) do nq = nq + 1 end
    print(cor .. "Rafon Companion|r - dados do app (" .. (d.versao or "?") .. ")")
    print(string.format("%d quests, %d magias do treinador, %d passos de talento, %d estalagens, %d voos", nq, #(d.magias or {}), #(d.build or {}), #(d.estalagens or {}), #(d.voos or {})))
    return
  end
  local p = registrar("/rafon")
  print(cor .. "Rafon Companion|r v" .. VERSAO)
  print(string.format("Nível %d - %d/%d XP - descansado: %d", p.nivel, p.xp, p.xpMax, p.descansado))
  print(string.format("Quests concluídas: %d - no diário: %d - magias: %d", #p.concluidas, #p.diario, #p.magias))
  print("Pedra de Regresso: " .. (p.pedra or "?") .. " - Dinheiro: " .. dinheiroTexto(p.dinheiro or 0))
  print(cor .. "Digite /reload para o app receber os dados agora.|r")
end
