-- Rafon Companion: SESSÃO (XP/hora, quests e mortes da sessão; histórico de sessões)
-- Só ANOTA. Nada de automatizar.
local _, RC = ...
if not RC then return end

local sessao = { inicio = nil, xp = 0, quests = 0, mortes = 0, nivelInicial = nil }
RC.sessao = sessao

local ultimoXp, ultimoMax, ultimoNivel

local function agora() return (GetTime and GetTime()) or 0 end

function RC.xpPorHora()
  if not sessao.inicio then return 0 end
  local horas = (agora() - sessao.inicio) / 3600
  if horas < (5 / 60) then return 0 end -- menos de 5 min: a média ainda engana (uma quest vira "45 mil XP/h")
  return math.floor(sessao.xp / horas)
end

function RC.duracaoSessao()
  if not sessao.inicio then return 0 end
  return math.floor(agora() - sessao.inicio)
end

RC.ouvir("PLAYER_LOGIN", function()
  sessao.inicio = agora()
  sessao.comecouEm = time()
  ultimoXp, ultimoMax, ultimoNivel = UnitXP("player"), UnitXPMax("player"), UnitLevel("player")
  sessao.nivelInicial = ultimoNivel
end)

RC.ouvir("PLAYER_XP_UPDATE", function()
  local xp, max, nivel = UnitXP("player"), UnitXPMax("player"), UnitLevel("player")
  if ultimoXp then
    local ganho
    if nivel > (ultimoNivel or nivel) then
      ganho = (ultimoMax - ultimoXp) + xp -- passou de nível no meio
    else
      ganho = xp - ultimoXp
    end
    if ganho > 0 then sessao.xp = sessao.xp + ganho end
  end
  ultimoXp, ultimoMax, ultimoNivel = xp, max, nivel
end)

sessao.questsIds = {}
RC.ouvir("QUEST_TURNED_IN", function(_, id)
  sessao.quests = sessao.quests + 1
  if id then sessao.questsIds[#sessao.questsIds + 1] = id end
end)
RC.ouvir("PLAYER_DEAD", function() sessao.mortes = sessao.mortes + 1 end)

-- ---------- Fase F: mais anotações para o app ----------
local NOMES_SLOT = {
  [1] = "Cabeça", [2] = "Pescoço", [3] = "Ombros", [4] = "Camisa", [5] = "Peito", [6] = "Cintura", [7] = "Pernas",
  [8] = "Pés", [9] = "Pulsos", [10] = "Mãos", [11] = "Dedo 1", [12] = "Dedo 2", [13] = "Berloque 1", [14] = "Berloque 2",
  [15] = "Costas", [16] = "Mão principal", [17] = "Mão secundária", [18] = "Longo alcance", [19] = "Tabardo",
}

local function nomeDoItem(link)
  local f = (C_Item and C_Item.GetItemInfo) or GetItemInfo
  if not f or not link then return nil end
  local nome, _, qualidade, nivelItem, nivelReq = f(link)
  return nome, qualidade, nivelItem, nivelReq
end

RC.extras.equipamento = function()
  local lista = {}
  if not GetInventoryItemLink then return lista end
  for slot = 1, 19 do
    local link = GetInventoryItemLink("player", slot)
    if link then
      local nome, qualidade, nivelItem = nomeDoItem(link)
      local at = RC.atributosItem and RC.atributosItem(link) or {}
      lista[#lista + 1] = {
        slot = slot, local_ = NOMES_SLOT[slot], nome = nome or "?", qualidade = qualidade or 0, nivelItem = nivelItem or 0,
        int = at.ITEM_MOD_INTELLECT_SHORT or 0, esp = at.ITEM_MOD_SPIRIT_SHORT or 0,
        vig = at.ITEM_MOD_STAMINA_SHORT or 0, armadura = at.RESISTANCE0_NAME or 0,
      }
    end
  end
  return lista
end

local function quantidade(bolsa, slot)
  if C_Container and C_Container.GetContainerItemInfo then
    local i = C_Container.GetContainerItemInfo(bolsa, slot)
    return i and i.stackCount or 1
  end
  if GetContainerItemInfo then
    local _, qtd = GetContainerItemInfo(bolsa, slot)
    return qtd or 1
  end
  return 1
end

RC.extras.bolsas = function()
  local r = { livres = RC.espacoLivre and RC.espacoLivre() or 0, total = 0, missao = {} }
  if not RC.slotsDaBolsa then return r end
  local f = (C_Item and C_Item.GetItemInfo) or GetItemInfo
  local porId = {}
  for bolsa = 0, 4 do
    local n = RC.slotsDaBolsa(bolsa) or 0
    r.total = r.total + n
    for slot = 1, n do
      local id = RC.itemDaBolsa(bolsa, slot)
      if id and f then
        local nome, _, _, _, _, _, _, _, _, _, _, classe = f(id)
        if classe == 12 and nome then
          porId[id] = porId[id] or { id = id, nome = nome, qtd = 0 }
          porId[id].qtd = porId[id].qtd + quantidade(bolsa, slot)
        end
      end
    end
  end
  for _, v in pairs(porId) do r.missao[#r.missao + 1] = v end
  return r
end

RC.extras.reputacoes = function()
  local lista = {}
  if (not GetNumFactions or not GetFactionInfo) and C_Reputation and C_Reputation.GetNumFactions and C_Reputation.GetFactionDataByIndex then
    -- API moderna
    for i = 1, (C_Reputation.GetNumFactions() or 0) do
      local f = C_Reputation.GetFactionDataByIndex(i)
      if f and f.name and not f.isHeader then
        local minimo, maximo = f.currentReactionThreshold or 0, f.nextReactionThreshold or 0
        lista[#lista + 1] = { nome = f.name, nivel = f.reaction or 0, valor = (f.currentStanding or 0) - minimo, max = maximo - minimo }
      end
    end
    return lista
  end
  if not GetNumFactions or not GetFactionInfo then return lista end
  for i = 1, (GetNumFactions() or 0) do
    local nome, _, nivel, minimo, maximo, valor, _, _, ehCabecalho = GetFactionInfo(i)
    if nome and not ehCabecalho then
      lista[#lista + 1] = { nome = nome, nivel = nivel or 0, valor = (valor or 0) - (minimo or 0), max = (maximo or 0) - (minimo or 0) }
    end
  end
  return lista
end

--- Histórico de sessões (últimas 30), atualizado a cada anotação
RC.extras.sessoes = function(anteriores)
  local lista = {}
  for _, s in ipairs(anteriores or {}) do lista[#lista + 1] = s end
  if not sessao.comecouEm then return lista end
  local atual
  for _, s in ipairs(lista) do if s.inicio == sessao.comecouEm then atual = s end end
  if not atual then
    atual = { inicio = sessao.comecouEm }
    lista[#lista + 1] = atual
  end
  atual.fim = time()
  atual.xp = sessao.xp
  atual.quests = sessao.quests
  atual.questsIds = sessao.questsIds
  atual.mortes = sessao.mortes
  atual.nivelIni = sessao.nivelInicial
  atual.nivelFim = UnitLevel("player")
  atual.zona = GetRealZoneText and GetRealZoneText() or ""
  while #lista > 30 do table.remove(lista, 1) end
  return lista
end

RC.extras.mortesTotal = function(anterior)
  -- soma as mortes desta sessão ao total que já existia antes dela
  if sessao.mortesBase == nil then sessao.mortesBase = anterior or 0 end
  return sessao.mortesBase + sessao.mortes
end
