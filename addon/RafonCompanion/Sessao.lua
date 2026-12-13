-- Bússola de Azeroth: SESSÃO (XP/hora, quests e mortes da sessão; histórico de sessões)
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

-- 1.41: o /reload não zera mais a sessão. Na saída (que também acontece no /reload) a sessão
-- fica guardada; se o jogo voltar em até 2 min, ela continua de onde parou.
local VOLTA_RAPIDA = 120

RC.ouvir("PLAYER_LOGIN", function()
  ultimoXp, ultimoMax, ultimoNivel = UnitXP("player"), UnitXPMax("player"), UnitLevel("player")
  local ui = RafonCompanionDB.ui or {}
  local viva = ui.sessaoViva
  ui.sessaoViva = nil
  if type(viva) == "table" and viva.comecouEm and (time() - (viva.saida or 0)) <= VOLTA_RAPIDA then
    sessao.continuou = true
    sessao.inicio = agora() - (viva.dur or 0)
    sessao.comecouEm = viva.comecouEm
    sessao.xp, sessao.quests, sessao.mortes = viva.xp or 0, viva.quests or 0, viva.mortes or 0
    sessao.questsIds = viva.questsIds or {}
    sessao.nivelInicial = viva.nivelInicial or ultimoNivel
    sessao.ouroInicial = viva.ouroInicial
    sessao.mortesBase = viva.mortesBase
  else
    sessao.continuou = false
    sessao.xp, sessao.quests, sessao.mortes, sessao.questsIds = 0, 0, 0, {}
    sessao.ouroInicial, sessao.mortesBase = nil, nil
    sessao.inicio = agora()
    sessao.comecouEm = time()
    sessao.nivelInicial = ultimoNivel
  end
  if sessao.ouroInicial == nil then sessao.ouroInicial = GetMoney and GetMoney() or 0 end
end)

RC.ouvir("PLAYER_LOGOUT", function()
  if not sessao.comecouEm then return end
  RafonCompanionDB.ui = RafonCompanionDB.ui or {}
  RafonCompanionDB.ui.sessaoViva = {
    comecouEm = sessao.comecouEm, saida = time(), dur = RC.duracaoSessao(),
    xp = sessao.xp, quests = sessao.quests, mortes = sessao.mortes, questsIds = sessao.questsIds,
    nivelInicial = sessao.nivelInicial, ouroInicial = sessao.ouroInicial, mortesBase = sessao.mortesBase,
  }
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
  local nome, _, qualidade, nivelItem, nivelReq, _, _, _, equip, _, _, classe, subclasse = f(link)
  return nome, qualidade, nivelItem, nivelReq, equip, classe, subclasse
end

--- Todos os atributos que o jogo dá para o item (só números), para o app analisar (1.44.0)
local function todosAtributos(link)
  local f = (C_Item and C_Item.GetItemStats) or GetItemStats
  local r = {}
  if not f or not link then return r end
  for chave, valor in pairs(f(link) or {}) do
    if type(chave) == "string" and type(valor) == "number" then r[chave] = valor end
  end
  return r
end

RC.extras.equipamento = function()
  local lista = {}
  if not GetInventoryItemLink then return lista end
  local nivel = UnitLevel and UnitLevel("player") or 1
  for slot = 1, 19 do
    local link = GetInventoryItemLink("player", slot)
    if link then
      local nome, qualidade, nivelItem, nivelReq, equip, classe, subclasse = nomeDoItem(link)
      local at = RC.atributosItem and RC.atributosItem(link) or {}
      local dur = RC.durabilidade and RC.durabilidade(slot) or nil
      lista[#lista + 1] = {
        slot = slot, local_ = NOMES_SLOT[slot], nome = nome or "?", qualidade = qualidade or 0, nivelItem = nivelItem or 0,
        int = at.ITEM_MOD_INTELLECT_SHORT or 0, esp = at.ITEM_MOD_SPIRIT_SHORT or 0,
        vig = at.ITEM_MOD_STAMINA_SHORT or 0, armadura = at.RESISTANCE0_NAME or 0,
        -- 1.44.0: para a tela Equipamento do app
        id = type(link) == "string" and tonumber(link:match("item:(%d+)")) or nil,
        nivelReq = nivelReq, equip = equip, classe = classe, subclasse = subclasse,
        atributos = todosAtributos(link),
        durAtual = dur and dur.atual or nil, durMax = dur and dur.max or nil,
        nota = RC.notaItem and RC.notaItem(link, nivel) or nil,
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

--- Item preso ao personagem (não dá para leiloar)? Só lê a informação do slot.
local function itemPreso(bolsa, slot, tipoVinculo)
  if C_Container and C_Container.GetContainerItemInfo then
    local i = C_Container.GetContainerItemInfo(bolsa, slot)
    if i and i.isBound ~= nil then return i.isBound == true end
  end
  return tipoVinculo == 1 -- vincula ao pegar
end

RC.extras.bolsas = function()
  local r = { livres = RC.espacoLivre and RC.espacoLivre() or 0, total = 0, missao = {}, itens = {} }
  if not RC.slotsDaBolsa then return r end
  local f = (C_Item and C_Item.GetItemInfo) or GetItemInfo
  local porId, todos = {}, {}
  for bolsa = 0, 4 do
    local n = RC.slotsDaBolsa(bolsa) or 0
    r.total = r.total + n
    for slot = 1, n do
      local id = RC.itemDaBolsa(bolsa, slot)
      if id and f then
        local nome, _, qualidade, _, _, _, _, _, _, _, venda, classe, _, vinculo = f(id)
        local qtd = quantidade(bolsa, slot)
        if classe == 12 and nome then
          porId[id] = porId[id] or { id = id, nome = nome, qtd = 0 }
          porId[id].qtd = porId[id].qtd + qtd
        end
        -- 1.34: todos os itens, com o preço de vendedor (para comparar com o leilão no app)
        local preso = itemPreso(bolsa, slot, vinculo) or classe == 12
        local chave = id .. (preso and ":p" or "")
        if not todos[chave] then
          todos[chave] = { id = id, nome = nome or "?", qtd = 0, venda = venda or 0, qualidade = qualidade or 0, preso = preso or nil }
        end
        todos[chave].qtd = todos[chave].qtd + qtd
      end
    end
  end
  for _, v in pairs(porId) do r.missao[#r.missao + 1] = v end
  for _, v in pairs(todos) do r.itens[#r.itens + 1] = v end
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
  atual.ouro = RC.ouroSessao and RC.ouroSessao() or nil
  local cont = RC.contasContador and RC.contasContador()
  if cont and cont.xpHora then atual.xpHoraCaca = cont.xpHora end -- 1.42: XP/h caçando (o do Contador de XP)
  atual.zona = GetRealZoneText and GetRealZoneText() or ""
  while #lista > 30 do table.remove(lista, 1) end
  return lista
end

RC.extras.mortesTotal = function(anterior)
  -- soma as mortes desta sessão ao total que já existia antes dela
  if sessao.mortesBase == nil then sessao.mortesBase = anterior or 0 end
  return sessao.mortesBase + sessao.mortes
end


-- ---------- 1.24.0: ficha do personagem e acontecimentos (para a Linha do Tempo do app) ----------
-- Só LÊ, com a API oficial. Valor "secreto" ou função que não existe = fica sem anotar (o app mostra ⚠️).
local function numero(v)
  if type(v) ~= "number" then return nil end
  if issecretvalue and issecretvalue(v) then return nil end
  return v
end

--- Atributos da ficha (o que aparece no "C" do jogo, já com equipamento e buffs)
RC.extras.ficha = function()
  local f = { lidoEm = time() }
  if UnitStat then
    local nomes = { "forca", "agilidade", "vigor", "intelecto", "espirito" }
    for i = 1, 5 do
      local _, total = UnitStat("player", i)
      f[nomes[i]] = numero(total)
    end
  end
  if UnitArmor then
    local _, total = UnitArmor("player")
    f.armadura = numero(total)
  end
  if UnitHealthMax then f.vida = numero(UnitHealthMax("player")) end
  if UnitPowerMax then f.mana = numero(UnitPowerMax("player", 0)) end
  if GetSpellBonusDamage then
    -- maior bônus entre as escolas de magia (2 = Sagrado ... 6 = Sombra)
    local maior
    for escola = 2, 7 do
      local v = numero(GetSpellBonusDamage(escola))
      if v and (not maior or v > maior) then maior = v end
    end
    f.danoMagico = maior
  end
  if GetSpellBonusHealing then f.cura = numero(GetSpellBonusHealing()) end
  if GetSpellCritChance then
    local c = numero(GetSpellCritChance(2))
    if c then f.critico = math.floor(c * 100 + 0.5) / 100 end
  end
  return f
end

-- Acontecimentos com horário (últimos 200), guardados no próprio personagem: RafonCompanionDB.personagens[nome].eventos
local eventos
local function listaEventos()
  if not eventos then
    local p = RafonCompanionDB.personagens and RafonCompanionDB.personagens[RC.chave()]
    eventos = (p and p.eventos) or {}
  end
  return eventos
end

--- RC.anotarEvento("nivel" | "quest" | "peca" | "morte" | "zona", { ...campos })
function RC.anotarEvento(tipo, dados)
  local lista = listaEventos()
  dados = dados or {}
  dados.t = tipo
  dados.em = time()
  dados.nv = UnitLevel("player")
  lista[#lista + 1] = dados
  while #lista > 200 do table.remove(lista, 1) end
  local p = RafonCompanionDB.personagens and RafonCompanionDB.personagens[RC.chave()]
  if p then p.eventos = lista end
end
RC.extras.eventos = function() return listaEventos() end

local function zonaAtual() return (GetRealZoneText and GetRealZoneText()) or "" end

RC.ouvir("PLAYER_LEVEL_UP", function(_, nivel) RC.anotarEvento("nivel", { v = nivel }) end)
RC.ouvir("QUEST_TURNED_IN", function(_, id, xp, dinheiro) RC.anotarEvento("quest", { id = id, xp = xp, din = dinheiro }) end)
RC.ouvir("PLAYER_DEAD", function() RC.anotarEvento("morte", { z = zonaAtual() }) end)

-- Zona nova: a primeira vez que pisa nela (na 1ª vez com o addon, só guarda onde já está, sem aviso)
local function conferirZona()
  local db = RafonCompanionDB
  local z = zonaAtual()
  if z == "" then return end
  db.zonasVisitadas = db.zonasVisitadas or {}
  local minhas = db.zonasVisitadas[RC.chave()]
  if not minhas then
    db.zonasVisitadas[RC.chave()] = { [z] = true }
    return
  end
  if not minhas[z] then
    minhas[z] = true
    RC.anotarEvento("zona", { z = z })
  end
end
RC.ouvir("ZONE_CHANGED_NEW_AREA", conferirZona)

-- Peça trocada: compara cada lugar com o que estava antes
local equipAntes
local function lerSlot(slot)
  local link = GetInventoryItemLink and GetInventoryItemLink("player", slot)
  if not link then return false end
  local nome, qualidade = nomeDoItem(link)
  nome = nome or (type(link) == "string" and link:match("%[(.-)%]")) or "?"
  if not qualidade and GetInventoryItemQuality then qualidade = GetInventoryItemQuality("player", slot) end
  return { nome = nome, q = qualidade or 0 }
end
RC.ouvir("PLAYER_ENTERING_WORLD", function()
  equipAntes = {}
  for slot = 1, 19 do equipAntes[slot] = lerSlot(slot) end
  conferirZona()
end)
RC.ouvir("PLAYER_EQUIPMENT_CHANGED", function(_, slot)
  if not equipAntes or type(slot) ~= "number" or slot < 1 or slot > 19 then return end
  local antes, depois = equipAntes[slot], lerSlot(slot)
  equipAntes[slot] = depois
  if slot == 4 or slot == 19 then return end -- camisa e tabardo não contam
  local de, para = antes and antes.nome or nil, depois and depois.nome or nil
  if de == para then return end
  RC.anotarEvento("peca", { s = slot, de = de, para = para, q = depois and depois.q or nil })
end)
