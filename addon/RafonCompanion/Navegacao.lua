-- Bússola de Azeroth: NAVEGAÇÃO (Fase C)
-- Seta na tela apontando para o próximo alvo (com distância), marcadores no mapa-múndi
-- e no minimapa. Só MOSTRA: não anda nem vira o personagem.
-- Coordenadas vêm de RafonCompanionDados (conferidas no app). Sem coordenada = sem seta.
local _, RC = ...
if not RC then return end

local seguro = RC.seguro
local CHEGOU_JARDAS = 8

-- ---------- Geometria (coordenadas do mapa -> mundo, em jardas) ----------
local function vetor(x, y)
  if CreateVector2D then return CreateVector2D(x, y) end
  return { x = x, y = y, GetXY = function(self) return self.x, self.y end }
end

--- Posição no mundo (continente, x norte, y oeste) a partir de mapa + coordenada 0-100
function RC.mundoDe(mapa, x, y)
  if not (C_Map and C_Map.GetWorldPosFromMapPos and mapa and x and y) then return nil end
  local continente, pos = C_Map.GetWorldPosFromMapPos(mapa, vetor(x / 100, y / 100))
  if not pos then return nil end
  local wx, wy = pos:GetXY()
  return continente, wx, wy
end

function RC.mundoDoJogador()
  if not (C_Map and C_Map.GetBestMapForUnit and C_Map.GetPlayerMapPosition) then return nil end
  local mapa = C_Map.GetBestMapForUnit("player")
  if not mapa then return nil end
  local pos = C_Map.GetPlayerMapPosition(mapa, "player")
  if not pos then return nil end
  local x, y = pos:GetXY()
  if not x or (x == 0 and y == 0) then return nil end
  return RC.mundoDe(mapa, x * 100, y * 100)
end

--- Distância (jardas) e ângulo relativo à frente do personagem (radianos, anti-horário)
function RC.direcaoPara(l)
  if not l or not l.m or not l.x then return nil end
  local cj, jx, jy = RC.mundoDoJogador()
  local ca, ax, ay = RC.mundoDe(l.m, l.x, l.y)
  if not cj or not ca then return nil end
  if cj ~= ca then return nil, nil, "outro continente" end
  local dx, dy = ax - jx, ay - jy -- dx = norte, dy = oeste
  local dist = math.sqrt(dx * dx + dy * dy)
  local rumo = math.atan2 and math.atan2(dy, dx) or math.atan(dy, dx)
  local frente = GetPlayerFacing and GetPlayerFacing()
  if not frente then return dist, nil end
  return dist, rumo - frente, nil, dx, dy
end

-- ---------- Alvo ----------
local alvoManual -- { id, tipo }

--- Onde fica o objetivo de uma quest do diário, segundo o PRÓPRIO JOGO
--- (pontos de quest do mapa / próximo ponto do caminho / entrada da masmorra). nil se o jogo não informar.
--- 1.36: procura também no mapa DA QUEST (não só no mapa onde você está).
function RC.posicaoDoObjetivo(id, zona)
  if not (C_QuestLog and C_Map and C_Map.GetBestMapForUnit) then return nil end
  local mapa = C_Map.GetBestMapForUnit("player")
  local mq = RC.mapaDaQuest and RC.mapaDaQuest(id, zona)
  local mapas = { mapa }
  if mq and mq.m and mq.m ~= mapa then mapas[#mapas + 1] = mq.m end
  if C_QuestLog.GetQuestsOnMap then
    for _, m in ipairs(mapas) do
      for _, poi in ipairs(seguro("GetQuestsOnMap", C_QuestLog.GetQuestsOnMap, m) or {}) do
        if poi.questID == id and poi.x and poi.y then
          return { m = m, x = poi.x * 100, y = poi.y * 100, n = "objetivo", zn = (RC.infoDoMapa(m) or {}).nome }
        end
      end
    end
  end
  if C_QuestLog.GetNextWaypoint then
    local m, x, y = seguro("GetNextWaypoint", C_QuestLog.GetNextWaypoint, id)
    if m and x and y then
      return { m = m, x = x * 100, y = y * 100, n = "próximo ponto", zn = (RC.infoDoMapa(m) or {}).nome }
    end
  end
  if mq and mq.entrada then return mq.entrada end
  return nil
end

-- ---------- 1.36: em qual MAPA fica a quest ----------
-- Ordem: o jogo diz (GetQuestUiMapID) -> roteiro do app -> nome da zona da lista de missões
-- procurado nos mapas do jogo. Masmorra: mostra o mapa da zona de fora e a entrada (se o jogo informar).
local TIPO_MUNDO, TIPO_CONTINENTE, TIPO_ZONA, TIPO_MASMORRA = 1, 2, 3, 4
if Enum and Enum.UIMapType then
  TIPO_MUNDO = Enum.UIMapType.World or TIPO_MUNDO
  TIPO_CONTINENTE = Enum.UIMapType.Continent or TIPO_CONTINENTE
  TIPO_ZONA = Enum.UIMapType.Zone or TIPO_ZONA
  TIPO_MASMORRA = Enum.UIMapType.Dungeon or TIPO_MASMORRA
end
local AZEROTH = 947 -- mapa do mundo inteiro (só é usado se o jogo confirmar que é o mapa "Mundo")

local cacheInfoMapa = {}
--- { id, nome, tipo, pai, continente } de um mapa do jogo (com cache)
function RC.infoDoMapa(m)
  if not (m and C_Map and C_Map.GetMapInfo) then return nil end
  if cacheInfoMapa[m] ~= nil then return cacheInfoMapa[m] or nil end
  local i = seguro("GetMapInfo", C_Map.GetMapInfo, m)
  if type(i) ~= "table" or not i.name then
    cacheInfoMapa[m] = false
    return nil
  end
  local r = { id = m, nome = i.name, tipo = i.mapType, pai = i.parentMapID }
  local p, n = i, 0
  while p and n < 8 do
    if p.mapType == TIPO_CONTINENTE then r.continente = p.name break end
    if not p.parentMapID or p.parentMapID == 0 then break end
    p = seguro("GetMapInfo", C_Map.GetMapInfo, p.parentMapID)
    n = n + 1
  end
  cacheInfoMapa[m] = r
  return r
end

--- "Vale Gris (Kalimdor)"; sem continente (ou igual ao nome) fica só o nome
function RC.nomeComContinente(nome, continente)
  if continente and continente ~= nome then return nome .. " (" .. continente .. ")" end
  return nome
end

local function normalizar(s)
  if type(s) ~= "string" then return nil end
  return string.lower((s:gsub("^%s+", ""):gsub("%s+$", "")))
end

-- Índice nome -> mapa (montado uma vez, a partir do topo do mundo)
local indiceMapas, zonasDoIndice
local PRIORIDADE = { [TIPO_ZONA] = 1, [TIPO_MASMORRA] = 2, [TIPO_CONTINENTE] = 3 }
local function montarIndice()
  indiceMapas, zonasDoIndice = {}, {}
  if not (C_Map and C_Map.GetMapChildrenInfo and C_Map.GetMapInfo and C_Map.GetBestMapForUnit) then return end
  local raiz, n = C_Map.GetBestMapForUnit("player"), 0
  while raiz and n < 10 do
    local i = seguro("GetMapInfo", C_Map.GetMapInfo, raiz)
    if not i or not i.parentMapID or i.parentMapID == 0 then break end
    raiz, n = i.parentMapID, n + 1
  end
  local raizes = { raiz }
  local ri = raiz and seguro("GetMapInfo", C_Map.GetMapInfo, raiz)
  if not (ri and ri.mapType == TIPO_MUNDO) then
    local az = seguro("GetMapInfo", C_Map.GetMapInfo, AZEROTH)
    if az and az.mapType == TIPO_MUNDO then raizes[#raizes + 1] = AZEROTH end
  end
  for _, r in ipairs(raizes) do
    for _, f in ipairs(seguro("GetMapChildrenInfo", C_Map.GetMapChildrenInfo, r, nil, true) or {}) do
      local k = normalizar(f.name)
      if k and f.mapID then
        local atual = indiceMapas[k]
        if not atual or (PRIORIDADE[f.mapType] or 9) < (PRIORIDADE[atual.mapType] or 9) then indiceMapas[k] = f end
        if f.mapType == TIPO_ZONA then zonasDoIndice[#zonasDoIndice + 1] = f.mapID end
      end
    end
  end
end
local function mapaPeloNome(nome)
  if not indiceMapas or (next(indiceMapas) == nil) then montarIndice() end
  return indiceMapas[normalizar(nome) or ""]
end

-- Entrada da masmorra (o jogo marca no mapa da zona de fora)
local function entradaDaMasmorra(nome, pai)
  if not (C_EncounterJournal and C_EncounterJournal.GetDungeonEntrancesForMap) then return nil end
  local alvo = normalizar(nome)
  if not alvo then return nil end
  local function procurar(m)
    for _, e in ipairs(seguro("GetDungeonEntrancesForMap", C_EncounterJournal.GetDungeonEntrancesForMap, m) or {}) do
      if normalizar(e.name) == alvo and e.position then
        local x, y
        if e.position.GetXY then x, y = e.position:GetXY() else x, y = e.position.x, e.position.y end
        if x and y then return { m = m, x = x * 100, y = y * 100, n = "Entrada: " .. e.name, zn = (RC.infoDoMapa(m) or {}).nome } end
      end
    end
  end
  if pai and pai ~= 0 then
    local e = procurar(pai)
    if e then return e end
  end
  if not zonasDoIndice then montarIndice() end
  for _, m in ipairs(zonasDoIndice or {}) do
    if m ~= pai then
      local e = procurar(m)
      if e then return e end
    end
  end
  return nil
end

local cacheMapaQuest = {}
function RC.esquecerMapas()
  cacheMapaQuest, cacheInfoMapa, indiceMapas, zonasDoIndice = {}, {}, nil, nil
end

--- Mapa da quest: { m, nome, continente, origem = "jogo"|"roteiro"|"nome"|"entrada", masmorra?, entrada? } ou nil
function RC.mapaDaQuest(id, zona)
  if not id then return nil end
  if cacheMapaQuest[id] ~= nil then return cacheMapaQuest[id] or nil end
  if not zona then
    for _, d in ipairs(RC.diarioDeQuests() or {}) do
      if d.id == id then zona = d.zona break end
    end
  end
  local r
  local jogo = GetQuestUiMapID and seguro("GetQuestUiMapID", GetQuestUiMapID, id)
  if type(jogo) == "number" and jogo > 0 then r = { m = jogo, origem = "jogo" } end
  if not r then
    local q = RC.questDoRoteiro(id)
    local l = q and ((q.rc and q.rc.m and q.rc) or (q.da and q.da.m and q.da))
    if l then r = { m = l.m, origem = "roteiro" } end
  end
  if not r and zona then
    local f = mapaPeloNome(zona)
    if f then r = { m = f.mapID, origem = "nome" } end
  end
  if r then
    local i = RC.infoDoMapa(r.m)
    if i and i.tipo == TIPO_MASMORRA then
      r.masmorra = i.nome
      r.entrada = entradaDaMasmorra(i.nome, i.pai)
      if r.entrada then r.m = r.entrada.m elseif i.pai and i.pai ~= 0 then r.m = i.pai end
    end
  elseif zona then
    -- masmorra sem mapa próprio: procura a entrada pelo nome nas zonas do jogo
    local e = entradaDaMasmorra(zona, nil)
    if e then r = { m = e.m, origem = "entrada", masmorra = zona, entrada = e } end
  end
  if r then
    local i = RC.infoDoMapa(r.m)
    r.nome = (i and i.nome) or zona
    r.continente = i and i.continente
  end
  cacheMapaQuest[id] = r or false
  RC.ultimaBuscaQuest = {
    id = id, zona = zona, origem = r and r.origem, mapa = r and r.m, nome = r and r.nome,
    continente = r and r.continente, masmorra = r and r.masmorra, entrada = r and r.entrada ~= nil,
  }
  return r
end
for _, ev in ipairs({ "ZONE_CHANGED_NEW_AREA", "QUEST_ACCEPTED" }) do
  RC.ouvir(ev, function() cacheMapaQuest = {} end)
end

local function localDoAlvo(id, tipo)
  local q = RC.questDoRoteiro(id)
  if not q then return nil end
  if tipo == "objetivo" then return RC.posicaoDoObjetivo(id) end
  return tipo == "rc" and q.rc or q.da
end

--- Alvo automático: segue o próximo passo
local function alvoAutomatico()
  local daRota = RC.alvoDaRota and RC.alvoDaRota()
  if daRota then return daRota end
  local passo = RC.proximoPasso and RC.proximoPasso()
  if not passo then return nil end
  if passo.acao == "pegar" then return { id = passo.id, tipo = "da" } end
  if passo.acao == "entregar" then return { id = passo.id, tipo = "rc" } end
  return { id = passo.id, tipo = "objetivo" } -- fazendo: vai até o objetivo (se o jogo informar)
end

function RC.alvoInfo()
  local a = alvoManual or alvoAutomatico()
  if not a then return nil end
  if a.tipo == "servico" then
    -- 1.32: alvo é um serviço da cidade (/rafon ir leilao, ou clique no pino do mapa)
    local s = a.servico
    return { id = "servico:" .. (s.t or "?") .. ":" .. (s.x or 0), tipo = "servico", q = { n = s.t or "Serviço" }, l = s, manual = true, icone = a.icone, servico = s }
  end
  local q = RC.questDoRoteiro(a.id)
  if not q and a.fora then
    -- 1.35: quest do diário que não está no roteiro do app: só o que o PRÓPRIO JOGO informa
    return {
      id = a.id, tipo = a.tipo, q = { n = a.titulo or "Quest" }, l = RC.posicaoDoObjetivo(a.id, a.zona), manual = true,
      fora = true, zona = a.zona, etiqueta = a.etiqueta, doJogo = a.doJogo, mapa = RC.mapaDaQuest(a.id, a.zona),
    }
  end
  if not q then return nil end
  return {
    id = a.id, tipo = a.tipo, q = q, l = localDoAlvo(a.id, a.tipo), manual = alvoManual ~= nil, parada = a.parada, total = a.total, doJogo = a.doJogo,
    mapa = a.doJogo and RC.mapaDaQuest(a.id, a.zona) or nil,
  }
end

function RC.alvoAtual()
  local a = alvoManual or alvoAutomatico()
  return a and a.id
end

--- Clicar numa quest do painel: no diário e pronta = entregar; no diário = objetivo; fora = pegar
function RC.definirAlvo(id)
  local tipo = "da"
  for _, d in ipairs(RC.diarioDeQuests() or {}) do
    if d.id == id then tipo = d.completa and "rc" or "objetivo" break end
  end
  if alvoManual and alvoManual.id == id then
    alvoManual = nil -- clicar de novo volta ao automático
  else
    alvoManual = { id = id, tipo = tipo }
  end
  if RC.atualizarPainel then RC.atualizarPainel() end
  if RC.mostrarSeta then RC.mostrarSeta(true) end
end
--- 1.32: a seta aponta para um serviço da cidade (s = entrada de RafonCompanionDados.servicos); nil volta ao automático
function RC.definirAlvoServico(s, icone)
  if s == nil or (alvoManual and alvoManual.servico == s) then
    alvoManual = nil
  else
    alvoManual = { id = "servico", tipo = "servico", servico = s, icone = icone }
  end
  if RC.atualizarPainel then RC.atualizarPainel() end
  if RC.mostrarSeta then RC.mostrarSeta(true) end
  return alvoManual ~= nil
end
function RC.alvoServico() return alvoManual and alvoManual.servico or nil end

--- Alvo fixo vindo da aba Rota (clique numa parada). Clicar de novo na mesma volta ao automático
function RC.definirAlvoDireto(id, tipo)
  if alvoManual and alvoManual.id == id and alvoManual.tipo == tipo then
    alvoManual = nil
  else
    alvoManual = { id = id, tipo = tipo }
  end
  if RC.atualizarPainel then RC.atualizarPainel() end
  if RC.mostrarSeta then RC.mostrarSeta(true) end
end
-- ---------- 1.35: clique na quest da lista de missões do JOGO ----------
-- O jogo marca a quest clicada como "acompanhada" (super-tracking) e avisa com SUPER_TRACKING_CHANGED.
-- O addon só lê qual quest é e aponta a seta para ela. Não mexe na lista do jogo.
local aceitouEm, entrouEm = -100, -100

local function etiquetaDaQuest(id)
  if not (C_QuestLog and C_QuestLog.GetQuestTagInfo) then return nil end
  local info = seguro("GetQuestTagInfo", C_QuestLog.GetQuestTagInfo, id)
  return type(info) == "table" and info.tagName or nil
end

--- Aponta a seta para a quest acompanhada no jogo (id 0/nil = o jogo parou de acompanhar: volta ao automático)
function RC.seguirQuestDoJogo(id)
  if not id or id == 0 then
    if alvoManual and alvoManual.doJogo then
      alvoManual = nil
      if RC.atualizarPainel then RC.atualizarPainel() end
      if RC.atualizarSeta then RC.atualizarSeta() end
    end
    return false
  end
  local d
  for _, x in ipairs(RC.diarioDeQuests() or {}) do
    if x.id == id then d = x break end
  end
  local noRoteiro = RC.questDoRoteiro(id) ~= nil
  if not d and not noRoteiro then return false end
  local tipo = d and (d.completa and "rc" or "objetivo") or "da"
  alvoManual = {
    id = id, tipo = tipo, doJogo = true, fora = not noRoteiro or nil,
    titulo = d and d.titulo, zona = d and d.zona, etiqueta = etiquetaDaQuest(id),
  }
  if RC.atualizarPainel then RC.atualizarPainel() end
  if RC.mostrarSeta then RC.mostrarSeta(true) end
  return true
end

local function agoraNav() return (GetTime and GetTime()) or 0 end
RC.ouvir("SUPER_TRACKING_CHANGED", function()
  -- Ao entrar no jogo e logo depois de aceitar uma quest, o próprio jogo troca a quest acompanhada
  -- sozinho: aí a rota automática continua valendo. Só segue o que veio de um clique seu.
  if agoraNav() - entrouEm < 5 or agoraNav() - aceitouEm < 2 then return end
  local id = C_SuperTrack and C_SuperTrack.GetSuperTrackedQuestID and seguro("GetSuperTrackedQuestID", C_SuperTrack.GetSuperTrackedQuestID)
  RC.seguirQuestDoJogo(id)
end)
RC.ouvir("PLAYER_ENTERING_WORLD", function() entrouEm = agoraNav() end)

-- ---------- 1.36: quest SELECIONADA no "Mapa e Registro de Missões" ----------
-- Clicar numa quest da lista do mapa: a seta vai para ela e o mapa troca para o mapa da quest,
-- com um pino dourado no lugar. O addon só LÊ qual quest está selecionada e mostra o mapa.
local selecionadaAntes -- nil = mapa fechado; ao abrir, só anota a que já estava selecionada

--- Troca o mapa-múndi aberto para o mapa da quest (só a tela do mapa; não mexe em nada do jogo)
function RC.mostrarQuestNoMapa(id)
  if not (WorldMapFrame and WorldMapFrame.SetMapID and WorldMapFrame:IsShown()) then return false end
  local info = RC.alvoInfo()
  if not info or info.id ~= id then return false end
  local m = (info.l and info.l.m) or (info.mapa and info.mapa.m)
  if not m then return false end
  local atual = WorldMapFrame.GetMapID and WorldMapFrame:GetMapID()
  if atual ~= m then seguro("trocar mapa", WorldMapFrame.SetMapID, WorldMapFrame, m) end
  seguro("mapa", RC.atualizarMapaMundi)
  return true
end

local function aoSelecionarQuest(id)
  if type(id) ~= "number" or id <= 0 then return end
  selecionadaAntes = id
  if RC.seguirQuestDoJogo(id) then RC.mostrarQuestNoMapa(id) end
end

function RC.conferirQuestSelecionada()
  if not (WorldMapFrame and WorldMapFrame:IsShown()) then selecionadaAntes = nil return end
  if not (C_QuestLog and C_QuestLog.GetSelectedQuest) then return end
  local id = seguro("GetSelectedQuest", C_QuestLog.GetSelectedQuest)
  if type(id) ~= "number" or id <= 0 then id = 0 end
  if selecionadaAntes == nil then selecionadaAntes = id return end
  if id ~= 0 and id ~= selecionadaAntes then aoSelecionarQuest(id) end
end

RC.ouvir("PLAYER_LOGIN", function()
  if C_Timer and C_Timer.NewTicker then
    C_Timer.NewTicker(0.25, function() seguro("quest selecionada", RC.conferirQuestSelecionada) end)
  end
  -- Clique direto na quest da lista (pega até clicar de novo na mesma)
  if hooksecurefunc and QuestMapFrame_ShowQuestDetails then
    hooksecurefunc("QuestMapFrame_ShowQuestDetails", function(id) seguro("quest clicada no mapa", aoSelecionarQuest, id) end)
  end
end)

RC.ouvir("QUEST_TURNED_IN", function() alvoManual = nil end)
RC.ouvir("QUEST_ACCEPTED", function() alvoManual = nil aceitouEm = agoraNav() end)

-- ---------- Seta ----------
local seta, setaTex, setaTexto, setaNome, setaInfo, setaIcone, setaPlaca, setaBrilho
local dbSeta
local PERTO_JARDAS = 30 -- a seta fica verde quando falta pouco
local ICONE_SETA = {
  da = "Interface\\GossipFrame\\AvailableQuestIcon",
  rc = "Interface\\GossipFrame\\ActiveQuestIcon",
  objetivo = "Interface\\CURSOR\\Attack",
}

local function aplicarEscalaSeta()
  if seta and dbSeta then seta:SetScale(dbSeta.escala or 1.4) end
end

local function criarSeta()
  RafonCompanionDB.ui = RafonCompanionDB.ui or {}
  RafonCompanionDB.ui.seta = RafonCompanionDB.ui.seta or { ativa = true }
  dbSeta = RafonCompanionDB.ui.seta
  if (dbSeta.posVersao or 0) < 2 then
    dbSeta.ponto, dbSeta.pontoRel, dbSeta.x, dbSeta.y = nil, nil, nil, nil
    dbSeta.posVersao = 2
  end

  seta = CreateFrame("Frame", "RafonSeta", UIParent)
  seta:SetSize(220, 120)
  seta:SetPoint(dbSeta.ponto or "TOP", UIParent, dbSeta.pontoRel or "TOP", dbSeta.x or 0, dbSeta.y or -10)
  seta:SetMovable(true)
  seta:EnableMouse(true)
  seta:RegisterForDrag("LeftButton")
  seta:SetClampedToScreen(true)
  seta:SetScript("OnDragStart", function(self) self:StartMoving() end)
  seta:SetScript("OnDragStop", function(self)
    self:StopMovingOrSizing()
    local p, _, pr, x, y = self:GetPoint()
    dbSeta.ponto, dbSeta.pontoRel, dbSeta.x, dbSeta.y = p, pr, x, y
  end)

  -- brilho rápido ao chegar
  setaBrilho = seta:CreateTexture(nil, "BACKGROUND")
  setaBrilho:SetSize(90, 90)
  setaBrilho:SetPoint("TOP", 0, 8)
  setaBrilho:SetTexture("Interface\\Buttons\\UI-ActionButton-Border")
  if setaBrilho.SetBlendMode then setaBrilho:SetBlendMode("ADD") end
  setaBrilho:SetVertexColor(0.31, 0.85, 0.53)
  setaBrilho:Hide()

  setaTex = seta:CreateTexture(nil, "ARTWORK")
  setaTex:SetSize(64, 64)
  setaTex:SetPoint("TOP")
  setaTex:SetTexture("Interface\\Minimap\\MinimapArrow")
  setaTex:SetVertexColor(0.95, 0.8, 0.35)

  -- plaquinha escura atrás dos textos (lê bem em cenário claro)
  setaPlaca = seta:CreateTexture(nil, "BACKGROUND")
  setaPlaca:SetColorTexture(0.02, 0.04, 0.09, 0.6)

  setaTexto = seta:CreateFontString(nil, "OVERLAY", "GameFontNormalLarge")
  setaTexto:SetPoint("TOP", setaTex, "BOTTOM", 0, -2)
  setaIcone = seta:CreateTexture(nil, "OVERLAY")
  setaIcone:SetSize(16, 16)
  setaIcone:SetPoint("RIGHT", setaTexto, "LEFT", -4, 0)
  setaNome = seta:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
  setaNome:SetPoint("TOP", setaTexto, "BOTTOM", 0, -2)
  setaNome:SetWidth(240)
  setaInfo = seta:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  setaInfo:SetPoint("TOP", setaNome, "BOTTOM", 0, -2)
  setaInfo:SetWidth(240)
  setaPlaca:SetPoint("TOPLEFT", setaNome, "TOPLEFT", -6, 26)
  setaPlaca:SetPoint("BOTTOMRIGHT", setaInfo, "BOTTOMRIGHT", 6, -4)
  aplicarEscalaSeta()

  seta:SetScript("OnEnter", function(self)
    local info = RC.alvoInfo()
    if not info then return end
    GameTooltip:SetOwner(self, "ANCHOR_BOTTOM")
    GameTooltip:AddLine(info.q.n, 0.89, 0.74, 0.36)
    if info.tipo == "servico" then
      GameTooltip:AddLine(info.l.n or "?", 1, 1, 1, true)
      if info.l.d then GameTooltip:AddLine(info.l.d, 0.66, 0.69, 0.78, true) end
      GameTooltip:AddLine("Digite /rafon ir para a seta voltar à rota.", 0.66, 0.69, 0.78, true)
    elseif info.tipo == "objetivo" then
      GameTooltip:AddLine(info.l and "Área do objetivo (marcada pelo jogo no mapa)" or "O jogo não marcou a área deste objetivo no mapa", 1, 1, 1)
    elseif info.l then
      GameTooltip:AddLine((info.tipo == "rc" and "Entregar para " or "Pegar com ") .. (info.l.n or "?"), 1, 1, 1)
    end
    GameTooltip:AddLine("Arraste para mover. Clique numa quest do painel ou da lista de missões do mapa do jogo para trocar o alvo.", 0.66, 0.69, 0.78, true)
    GameTooltip:Show()
  end)
  seta:SetScript("OnLeave", function() GameTooltip:Hide() end)

  local acumulado = 0
  seta:SetScript("OnUpdate", function(_, dt)
    acumulado = acumulado + (dt or 0)
    if acumulado < 0.05 then return end
    acumulado = 0
    seguro("seta", RC.atualizarSeta)
  end)
  RC.seta = { quadro = seta, textura = setaTex, texto = setaTexto, nome = setaNome, info = setaInfo, icone = setaIcone, brilho = setaBrilho }
end

-- Extras da seta (ícone da ação, tempo andando, progresso do objetivo), recalculados a cada meio segundo
local extrasEm, extrasTexto, chegouAlvo, brilhoAte = -10, "", nil, 0
local function agoraSeta() return (GetTime and GetTime()) or 0 end
local function tempoAndando(dist)
  -- 1.36: neste cliente a velocidade pode vir como "valor secreto" (não dá para comparar): usa a média a pé
  local v = 7 -- correndo a pé: ~7 jardas por segundo
  if GetUnitSpeed then
    local ok, vel = pcall(GetUnitSpeed, "player")
    if ok and type(vel) == "number" and not (issecretvalue and issecretvalue(vel)) and vel >= 1 then v = vel end
  end
  local seg = dist / v
  if seg < 60 then return "~" .. math.max(5, math.floor(seg / 5 + 0.5) * 5) .. " s andando" end
  return "~" .. math.floor(seg / 60 + 0.5) .. " min andando"
end
local function progressoDoAlvo(id)
  for _, e in ipairs(RC.roteiroNoDiario() or {}) do
    if e.id == id then return RC.progressoTexto(e.diario) end
  end
  return nil
end
function RC.extrasDaSeta(info, dist)
  local partes = {}
  if dist and dist > CHEGOU_JARDAS then partes[#partes + 1] = tempoAndando(dist) end
  if info.tipo == "objetivo" then
    local prog = progressoDoAlvo(info.id)
    if prog and prog ~= "" then partes[#partes + 1] = prog end
  end
  return table.concat(partes, "  -  ")
end

function RC.atualizarSeta()
  if not seta then return end
  if not dbSeta.ativa then seta:Hide() return end
  local info = RC.alvoInfo()
  if not info then seta:Hide() return end
  setaIcone:SetTexture(info.icone or ICONE_SETA[info.tipo] or ICONE_SETA.da)
  setaBrilho:SetShown(agoraSeta() < brilhoAte)
  if not info.l and (info.fora or info.mapa) then
    -- 1.35/1.36: o jogo não informa o lugar exato. Mostra pelo menos EM QUAL MAPA fica.
    setaTex:Hide()
    setaNome:SetText(info.q.n)
    if info.mapa and info.mapa.nome then
      setaTexto:SetText(RC.CINZA .. "Mapa: " .. RC.nomeComContinente(info.mapa.nome, info.mapa.continente) .. "|r")
      local nota = info.mapa.masmorra and ("Masmorra " .. info.mapa.masmorra .. ": o jogo não marcou a entrada") or "O jogo não marcou o lugar exato"
      setaInfo:SetText(RC.CINZA .. nota .. "|r")
    else
      local onde = info.zona or "outra região"
      if info.etiqueta then onde = onde .. " (" .. string.lower(info.etiqueta) .. ")" end
      setaTexto:SetText(RC.CINZA .. "Fica em: " .. onde .. "|r")
      setaInfo:SetText(RC.CINZA .. "O jogo não informa o caminho|r")
    end
    seta:Show()
    return
  end
  if not info.l then
    -- Fazendo a quest: não temos coordenada do objetivo
    setaTex:Hide()
    setaTexto:SetText(RC.CINZA .. "Faça o objetivo|r")
    setaInfo:SetText(RC.CINZA .. (RC.extrasDaSeta(info, nil) or "") .. "|r")
    setaNome:SetText(info.q.n)
    seta:Show()
    return
  end
  local dist, angulo, motivo = RC.direcaoPara(info.l)
  local prefixo = info.total and (RC.CINZA .. "Parada " .. info.parada .. " de " .. info.total .. "|r\n") or ""
  if info.tipo == "servico" then
    setaNome:SetText(info.q.n .. ": " .. (info.l.n or ""))
  elseif info.tipo == "objetivo" then
    setaNome:SetText(prefixo .. "Objetivo: " .. info.q.n)
  elseif info.fora then
    setaNome:SetText((info.tipo == "rc" and "Entregar: " or "Pegar: ") .. info.q.n)
  else
    setaNome:SetText(prefixo .. (info.tipo == "rc" and "Entregar: " or "Pegar: ") .. (info.l.n or info.q.n))
  end
  local mapaAlvo = RC.infoDoMapa(info.l.m)
  if motivo == "outro continente" then
    -- 1.36: 1ª etapa: chegar no mapa certo
    setaTex:Hide()
    local zona = info.l.zn or (mapaAlvo and mapaAlvo.nome)
    if zona then
      setaTexto:SetText(RC.CINZA .. "Mapa: " .. RC.nomeComContinente(zona, mapaAlvo and mapaAlvo.continente) .. "|r")
      setaInfo:SetText(RC.CINZA .. "Fica em outro continente|r")
    else
      setaTexto:SetText(RC.CINZA .. "Em outra região|r")
      setaInfo:SetText("")
    end
    seta:Show()
    return
  end
  if not dist then seta:Hide() return end
  if agoraSeta() - extrasEm >= 0.5 then
    extrasTexto = RC.extrasDaSeta(info, dist)
    -- 1.36: alvo em outro mapa do mesmo continente: avisa qual é (a seta já aponta para lá)
    local meu = C_Map and C_Map.GetBestMapForUnit and C_Map.GetBestMapForUnit("player")
    local zona = info.l.zn or (mapaAlvo and mapaAlvo.nome)
    if meu and info.l.m ~= meu and zona and not (RC.infoDoMapa(meu) and RC.infoDoMapa(meu).nome == zona) then
      extrasTexto = "Mapa: " .. zona .. (extrasTexto ~= "" and ("  -  " .. extrasTexto) or "")
    end
    extrasEm = agoraSeta()
  end
  setaInfo:SetText(RC.CINZA .. extrasTexto .. "|r")
  local chave = info.id .. info.tipo
  if dist <= CHEGOU_JARDAS then
    setaTex:Hide()
    setaTexto:SetText(RC.VERDE .. "Chegou!|r")
    if chegouAlvo ~= chave then
      chegouAlvo = chave
      brilhoAte = agoraSeta() + 1.5
      setaBrilho:Show()
      local cfg = RafonCompanionDB.ui and RafonCompanionDB.ui.coach
      if PlaySound and not (cfg and cfg.som == false) then seguro("som chegou", PlaySound, (SOUNDKIT and SOUNDKIT.MAP_PING) or 3175) end
    end
    seta:Show()
    return
  end
  if chegouAlvo == chave and dist > CHEGOU_JARDAS * 3 then chegouAlvo = nil end -- saiu de perto: pode avisar de novo
  setaTex:Show()
  if angulo and setaTex.SetRotation then setaTex:SetRotation(angulo) end
  -- dourada longe, verde perto
  if dist <= PERTO_JARDAS then setaTex:SetVertexColor(0.31, 0.85, 0.53) else setaTex:SetVertexColor(0.95, 0.8, 0.35) end
  setaTexto:SetText(string.format("%s%d jardas|r", dist <= PERTO_JARDAS and RC.VERDE or RC.COR, math.floor(dist)))
  seta:Show()
end

function RC.mostrarSeta(ligar)
  if not dbSeta then return end
  dbSeta.ativa = ligar
  RC.atualizarSeta()
  if RC.atualizarPainel then RC.atualizarPainel() end
end
function RC.setaAtiva()
  return dbSeta ~= nil and dbSeta.ativa ~= false
end
function RC.alternarSeta()
  if not dbSeta then return end
  RC.mostrarSeta(not dbSeta.ativa)
  print(RC.COR .. "Bússola de Azeroth|r: seta " .. (dbSeta.ativa and "ligada" or "desligada") .. ".")
end
RC.comandos.seta = function(resto)
  if resto == "maior" or resto == "menor" then
    if not dbSeta then return end
    local e = (dbSeta.escala or 1.4) + (resto == "maior" and 0.2 or -0.2)
    dbSeta.escala = math.floor(math.max(0.8, math.min(2.6, e)) * 10 + 0.5) / 10
    aplicarEscalaSeta()
    print(RC.COR .. "Bússola de Azeroth|r: tamanho da seta " .. math.floor(dbSeta.escala * 100) .. "%. (/rafon seta maior | menor)")
    return
  end
  RC.alternarSeta()
end

-- ---------- Marcadores (mapa-múndi e minimapa) ----------
local ICONES = {
  pegar = "Interface\\GossipFrame\\AvailableQuestIcon",
  entregar = "Interface\\GossipFrame\\ActiveQuestIcon",
  estalagem = "Interface\\Minimap\\Tracking\\Innkeeper",
  voo = "Interface\\Minimap\\Tracking\\FlightMaster",
  treinador = "Interface\\Minimap\\Tracking\\Class",
  fazer = "Interface\\CURSOR\\Attack",
}

--- Lista de marcadores do roteiro: { tipo, l (local), titulo, sub }
function RC.marcadores(comServicos)
  local lista = {}
  local d = RafonCompanionDados
  if not d then return lista end
  local nivel = UnitLevel("player") or 1
  local feitas = RC.concluidas()
  local noDiario = {}
  for _, e in ipairs(RC.roteiroNoDiario()) do noDiario[e.id] = e end
  -- Rota ligada: cada parada vira um pino com o número dela; as quests da rota não repetem como pino solto
  local naRota = {}
  if RC.opcao("rota") and RC.rota then
    for i, p in ipairs(RC.rota().paradas) do
      local a = p.acoes[1]
      local nomes = {}
      for _, x in ipairs(p.acoes) do
        naRota[x.id] = true
        nomes[#nomes + 1] = RC.textoAcaoRota(x)
      end
      local temEntrega = false
      for _, x in ipairs(p.acoes) do if x.tipo == "entregar" then temEntrega = true end end
      lista[#lista + 1] = { tipo = a.tipo, l = p.l, titulo = "Parada " .. i .. ": " .. (p.nome or "?"), sub = table.concat(nomes, "\n"), numero = i, aoLado = temEntrega }
    end
  end
  for id, q in pairs(d.quests or {}) do
    if naRota[id] then
      -- já está numa parada da rota
    elseif noDiario[id] then
      if q.rc and q.rc.x then lista[#lista + 1] = { tipo = "entregar", l = q.rc, titulo = q.n, sub = "Entregar para " .. (q.rc.n or "?") } end
    elseif not feitas[id] and (q.min or 1) <= nivel + 1 and (q.nv or 1) > nivel - 6 then
      local liberada = true
      for _, pre in ipairs(q.pre or {}) do
        if RC.questDoRoteiro(pre) and not feitas[pre] then liberada = false break end
      end
      if liberada and q.da and q.da.x then lista[#lista + 1] = { tipo = "pegar", l = q.da, titulo = q.n, sub = "Pegar com " .. (q.da.n or "?") } end
    end
  end
  for _, e in ipairs(d.estalagens or {}) do
    if e.npc and e.npc.x then lista[#lista + 1] = { tipo = "estalagem", l = e.npc, titulo = e.n, sub = e.npc.n } end
  end
  for _, v in ipairs(d.voos or {}) do
    if v.npc and v.npc.x then lista[#lista + 1] = { tipo = "voo", l = v.npc, titulo = v.n, sub = v.npc.n } end
  end
  for _, t in ipairs(d.treinadores or {}) do
    if t.x then lista[#lista + 1] = { tipo = "treinador", l = t, titulo = "Treinador de Sacerdote", sub = t.n } end
  end
  -- 1.32: serviços das cidades (Servicos.lua), só no mapa-múndi
  if comServicos and RC.marcadoresServicos then seguro("serviços no mapa", RC.marcadoresServicos, lista) end
  return lista
end

local MASCARA_REDONDA = "Interface\\CharacterFrame\\TempPortraitAlphaMask"

--- Círculo de uma cor (com máscara redonda quando o cliente deixa; senão fica quadradinho)
local function circulo(pai, camada, tamanho, r, g, b, a)
  local t = pai:CreateTexture(nil, camada)
  t:SetSize(tamanho, tamanho)
  t:SetPoint("CENTER")
  t:SetColorTexture(r, g, b, a)
  if pai.CreateMaskTexture then
    local m = pai:CreateMaskTexture()
    m:SetTexture(MASCARA_REDONDA)
    m:SetAllPoints(t)
    if t.AddMaskTexture then t:AddMaskTexture(m) end
  end
  return t
end

local function novoPino(pai, tamanho)
  local b = CreateFrame("Frame", nil, pai)
  b:SetSize(tamanho, tamanho)
  local t = b:CreateTexture(nil, "OVERLAY")
  t:SetAllPoints()
  b.icone = t
  -- medalha numerada (paradas da rota): anel dourado, miolo escuro e o número no meio
  b.brilho = b:CreateTexture(nil, "BACKGROUND")
  b.brilho:SetSize(tamanho * 2.6, tamanho * 2.6)
  b.brilho:SetPoint("CENTER")
  b.brilho:SetTexture("Interface\\Buttons\\UI-ActionButton-Border")
  if b.brilho.SetBlendMode then b.brilho:SetBlendMode("ADD") end
  b.brilho:SetVertexColor(1, 0.85, 0.35)
  b.anel = circulo(b, "ARTWORK", tamanho * 1.3, 0.89, 0.74, 0.36, 1)
  b.miolo = circulo(b, "ARTWORK", tamanho * 1.05, 0.04, 0.07, 0.13, 0.95)
  if b.miolo.SetDrawLayer then b.miolo:SetDrawLayer("ARTWORK", 2) end
  local n = b:CreateFontString(nil, "OVERLAY", "GameFontNormal")
  n:SetPoint("CENTER", 0, 0)
  b.numero = n
  b:EnableMouse(true)
  b:SetScript("OnEnter", function(self)
    if not self.dados then return end
    GameTooltip:SetOwner(self, "ANCHOR_RIGHT")
    GameTooltip:AddLine(self.dados.titulo, 0.89, 0.74, 0.36)
    GameTooltip:AddLine(self.dados.sub, 1, 1, 1, self.dados.servico ~= nil)
    if self.dados.desc then GameTooltip:AddLine(self.dados.desc, 0.66, 0.69, 0.78, true) end
    GameTooltip:AddLine(RC.coordsTexto(self.dados.l), 0.66, 0.69, 0.78)
    if self.dados.servico then GameTooltip:AddLine("Clique: a seta aponta para cá.", 0.31, 0.75, 0.53) end
    GameTooltip:Show()
  end)
  b:SetScript("OnMouseUp", function(self)
    if self.dados and self.dados.servico and RC.definirAlvoServico then
      local ligou = RC.definirAlvoServico(self.dados.servico, self.dados.icone)
      print(RC.COR .. "Bússola de Azeroth|r: " .. (ligou and ("seta apontando para " .. self.dados.titulo .. " (" .. (self.dados.servico.n or "") .. ").") or "seta voltou para a rota."))
    end
  end)
  b:SetScript("OnLeave", function() GameTooltip:Hide() end)
  return b
end

--- Pino comum (ícone) ou medalha numerada (parada da rota). A parada 1 ganha o brilho que pisca.
local function mostrarPino(p, m)
  p.dados = m
  local medalha = m.numero ~= nil
  p.icone:SetShown(not medalha)
  p.anel:SetShown(medalha)
  p.miolo:SetShown(medalha)
  p.brilho:SetShown(m.numero == 1)
  p.piscar = m.numero == 1
  if medalha then
    p.numero:SetText(RC.COR .. m.numero .. "|r")
  else
    p.icone:SetTexture(m.icone or ICONES[m.tipo])
    p.numero:SetText("")
  end
end

-- A próxima parada pisca de leve (no mapa e no minimapa)
local pinosMapa, pinosMini, pinoAlvo = {}, {}, {}
local pisca = CreateFrame("Frame")
pisca:SetScript("OnUpdate", function()
  local a = 0.45 + 0.45 * math.abs(math.sin(((GetTime and GetTime()) or 0) * 3))
  for _, lista in ipairs({ pinosMapa, pinosMini, pinoAlvo }) do
    for _, p in ipairs(lista) do
      if p.piscar and p:IsShown() then p.brilho:SetAlpha(a) end
    end
  end
end)

-- Mapa-múndi: pinos filhos da tela do mapa, posicionados pela coordenada
function RC.atualizarMapaMundi()
  if not WorldMapFrame or not WorldMapFrame.ScrollContainer or not WorldMapFrame.ScrollContainer.Child then return end
  local tela = WorldMapFrame.ScrollContainer.Child
  local mapa = WorldMapFrame.GetMapID and WorldMapFrame:GetMapID()
  for _, p in ipairs(pinosMapa) do p:Hide() end
  if not mapa then return end
  local w, h = tela:GetWidth() or 0, tela:GetHeight() or 0
  if w == 0 or h == 0 then return end
  local n = 0
  for _, m in ipairs(RC.marcadores(true)) do
    if m.l.m == mapa then
      n = n + 1
      local p = pinosMapa[n] or novoPino(tela, 18)
      pinosMapa[n] = p
      mostrarPino(p, m)
      p:SetSize(m.servico and 16 or 18, m.servico and 16 or 18)
      p:ClearAllPoints()
      local dx = m.aoLado and 18 or 0 -- ao lado do "?" do jogo, para os dois aparecerem
      p:SetPoint("CENTER", tela, "TOPLEFT", w * m.l.x / 100 + dx, -h * m.l.y / 100 + dx)
      p:SetFrameLevel((tela:GetFrameLevel() or 1) + (m.numero and 30 or m.servico and 12 or 20))
      p:Show()
    end
  end
  RC.pinosMapaVisiveis = n
  seguro("pino do alvo", RC.mostrarPinoAlvo, tela, mapa, w, h)
  seguro("linha da rota", RC.desenharLinhaRota, tela, mapa, w, h)
  seguro("quadro da rota", RC.atualizarQuadroRota)
end

-- 1.36: pino dourado (piscando) onde a seta aponta, quando você escolheu o alvo
-- (quest selecionada no mapa do jogo, clique no painel ou na rota)
function RC.mostrarPinoAlvo(tela, mapa, w, h)
  local p = pinoAlvo[1]
  if p then p:Hide() end
  RC.pinoAlvoVisivel = false
  local info = RC.alvoInfo()
  if not (info and info.manual and info.l and info.l.m == mapa and info.l.x) then return end
  if not p then
    p = novoPino(tela, 22)
    pinoAlvo[1] = p
  end
  local sub = info.l.n and info.l.n ~= "objetivo" and info.l.n or "Área do objetivo"
  if info.tipo == "rc" then sub = "Entregar para " .. (info.l.n or "?") elseif info.tipo == "da" then sub = "Pegar com " .. (info.l.n or "?") end
  mostrarPino(p, { tipo = "fazer", l = info.l, titulo = info.q.n, sub = sub, icone = info.icone or ICONE_SETA[info.tipo] or ICONE_SETA.da })
  p.anel:Show()
  p.brilho:Show()
  p.piscar = true
  p:SetSize(22, 22)
  p:ClearAllPoints()
  p:SetPoint("CENTER", tela, "TOPLEFT", w * info.l.x / 100, -h * info.l.y / 100)
  p:SetFrameLevel((tela:GetFrameLevel() or 1) + 40)
  p:Show()
  RC.pinoAlvoVisivel = true
end

-- Linhas no mapa-múndi (só se o cliente tiver CreateLine):
-- dourada ligando as paradas 1 -> 2 -> 3 e tracejada de você até a parada 1
local linhasMapa, tracos = {}, {}
local function linha(lista, i, tela, grossura, r, g, b, a)
  local l = lista[i]
  if not l then
    l = tela:CreateLine(nil, "OVERLAY")
    lista[i] = l
  end
  l:SetThickness(grossura)
  l:SetColorTexture(r, g, b, a)
  return l
end
function RC.desenharLinhaRota(tela, mapa, w, h)
  for _, l in ipairs(linhasMapa) do l:Hide() end
  for _, l in ipairs(tracos) do l:Hide() end
  RC.linhasRotaVisiveis, RC.tracosVisiveis = 0, 0
  if not (tela.CreateLine and RC.opcao("rota") and RC.rota) then return end
  local paradas = RC.rota().paradas
  local n = 0
  for i = 2, #paradas do
    local a, b = paradas[i - 1].l, paradas[i].l
    if a.m == mapa and b.m == mapa then
      n = n + 1
      local l = linha(linhasMapa, n, tela, 3, 0.89, 0.74, 0.36, 0.75)
      l:SetStartPoint("TOPLEFT", tela, w * a.x / 100, -h * a.y / 100)
      l:SetEndPoint("TOPLEFT", tela, w * b.x / 100, -h * b.y / 100)
      l:Show()
    end
  end
  RC.linhasRotaVisiveis = n
  -- tracejado: você -> parada 1
  local p1 = paradas[1]
  if not (p1 and p1.l.m == mapa and C_Map and C_Map.GetPlayerMapPosition) then return end
  local pos = C_Map.GetPlayerMapPosition(mapa, "player")
  if not pos then return end
  local px, py = pos:GetXY()
  if not px or (px == 0 and py == 0) then return end
  px, py = px * 100, py * 100
  local dx, dy = p1.l.x - px, p1.l.y - py
  local total = math.sqrt(dx * dx + dy * dy)
  if total < 0.5 then return end
  local TRACO, VAO = 1.6, 1.2 -- em % do mapa
  local k, d = 0, 0
  while d < total and k < 60 do
    local fim = math.min(total, d + TRACO)
    k = k + 1
    local l = linha(tracos, k, tela, 2, 1, 1, 1, 0.8)
    l:SetStartPoint("TOPLEFT", tela, w * (px + dx * d / total) / 100, -h * (py + dy * d / total) / 100)
    l:SetEndPoint("TOPLEFT", tela, w * (px + dx * fim / total) / 100, -h * (py + dy * fim / total) / 100)
    l:Show()
    d = fim + VAO
  end
  RC.tracosVisiveis = k
end

-- Quadro da rota no canto do mapa: resumo + paradas clicáveis (clique = a seta vai para ela)
local quadroRota
local MAX_LINHAS_QUADRO = 6
local function criarQuadroRota()
  local pai = WorldMapFrame.ScrollContainer
  quadroRota = CreateFrame("Frame", "RafonQuadroRota", pai, BackdropTemplateMixin and "BackdropTemplate" or nil)
  quadroRota:SetSize(250, 40)
  quadroRota:SetPoint("TOPLEFT", pai, "TOPLEFT", 8, -8)
  quadroRota:SetFrameLevel((pai:GetFrameLevel() or 1) + 50)
  if quadroRota.SetBackdrop then
    quadroRota:SetBackdrop({ bgFile = "Interface\\Buttons\\WHITE8x8", edgeFile = "Interface\\Buttons\\WHITE8x8", edgeSize = 1 })
    quadroRota:SetBackdropColor(0.04, 0.07, 0.13, 0.88)
    quadroRota:SetBackdropBorderColor(0.89, 0.74, 0.36, 0.8)
  end
  quadroRota.titulo = quadroRota:CreateFontString(nil, "OVERLAY", "GameFontNormal")
  quadroRota.titulo:SetPoint("TOPLEFT", 8, -6)
  quadroRota.resumo = quadroRota:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  quadroRota.resumo:SetPoint("TOPLEFT", quadroRota.titulo, "BOTTOMLEFT", 0, -2)
  quadroRota.linhas = {}
  for i = 1, MAX_LINHAS_QUADRO do
    local b = CreateFrame("Button", nil, quadroRota)
    b:SetSize(236, 15)
    b:SetPoint("TOPLEFT", quadroRota.resumo, "BOTTOMLEFT", 0, -3 - (i - 1) * 16)
    b.texto = b:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
    b.texto:SetAllPoints()
    b.texto:SetJustifyH("LEFT")
    b.indice = i
    b:SetScript("OnClick", function(self) seguro("parada do mapa", RC.irParaParada, self.indice) end)
    b:SetScript("OnEnter", function(self) self.texto:SetTextColor(1, 0.82, 0.3) end)
    b:SetScript("OnLeave", function(self) self.texto:SetTextColor(1, 1, 1) end)
    quadroRota.linhas[i] = b
  end
  RC.quadroRota = quadroRota
end

function RC.atualizarQuadroRota()
  if not (WorldMapFrame and WorldMapFrame.ScrollContainer) then return end
  if not quadroRota then criarQuadroRota() end
  if not (RC.opcao("rota") and RC.rota) then quadroRota:Hide() return end
  local r = RC.rota()
  if #r.paradas == 0 then quadroRota:Hide() return end
  quadroRota.titulo:SetText("Rota do dia")
  local partes = { #r.paradas .. (#r.paradas == 1 and " parada" or " paradas"), "+" .. RC.num(r.xp) .. " XP" }
  local ritmo = RC.ritmoXp and RC.ritmoXp()
  if ritmo and ritmo.xph > 0 and r.xp > 0 then partes[#partes + 1] = "~" .. math.max(5, math.floor(r.xp / ritmo.xph * 60 / 5 + 0.5) * 5) .. " min" end
  quadroRota.resumo:SetText(RC.CINZA .. table.concat(partes, "  -  ") .. "|r")
  local mostradas = 0
  for i, b in ipairs(quadroRota.linhas) do
    local p = r.paradas[i]
    if p then
      local a = p.acoes[1]
      local mais = #p.acoes > 1 and (RC.CINZA .. " +" .. (#p.acoes - 1) .. "|r") or ""
      b.texto:SetText(RC.COR .. i .. ".|r " .. RC.textoAcaoRota(a) .. mais)
      b:Show()
      mostradas = i
    else
      b:Hide()
    end
  end
  quadroRota:SetHeight(42 + mostradas * 16)
  quadroRota:Show()
end

-- Minimapa: só o que está por perto
local RAIO_MINI = { [0] = 233, 200, 167, 133, 100, 67 } -- jardas por zoom (ao ar livre)
function RC.atualizarMinimapa()
  if not Minimap then return end
  for _, p in ipairs(pinosMini) do p:Hide() end
  local cj, jx, jy = RC.mundoDoJogador()
  if not cj then return end
  local raio = RAIO_MINI[(Minimap.GetZoom and Minimap:GetZoom()) or 0] or 233
  local meio = (Minimap:GetWidth() or 140) / 2
  local girar = GetCVar and GetCVar("rotateMinimap") == "1"
  local frente = girar and GetPlayerFacing and GetPlayerFacing() or 0
  local n = 0
  for _, m in ipairs(RC.marcadores()) do
    local c, ax, ay = RC.mundoDe(m.l.m, m.l.x, m.l.y)
    if c == cj then
      local dn, dw = ax - jx, ay - jy -- norte, oeste
      local dist = math.sqrt(dn * dn + dw * dw)
      if dist < raio * 0.95 and n < 15 then
        local sx, sy = -dw, dn -- tela: direita = leste, cima = norte
        if girar and frente ~= 0 then
          local c2, s2 = math.cos(-frente), math.sin(-frente)
          sx, sy = sx * c2 - sy * s2, sx * s2 + sy * c2
        end
        n = n + 1
        local p = pinosMini[n] or novoPino(Minimap, 14)
        pinosMini[n] = p
        mostrarPino(p, m)
        p:ClearAllPoints()
        local dx = m.aoLado and 10 or 0
        p:SetPoint("CENTER", Minimap, "CENTER", sx / raio * meio + dx, sy / raio * meio + dx)
        p:Show()
      end
    end
  end
  RC.pinosMiniVisiveis = n
end

-- Com o mapa aberto, atualiza a cada meio segundo (a linha tracejada acompanha você)
RC.ouvir("PLAYER_LOGIN", function()
  if C_Timer and C_Timer.NewTicker then
    C_Timer.NewTicker(0.5, function()
      if WorldMapFrame and WorldMapFrame:IsShown() then seguro("mapa", RC.atualizarMapaMundi) end
    end)
  end
end)

-- ---------- Ligações ----------
RC.ouvir("PLAYER_LOGIN", function()
  seguro("criar seta", criarSeta)
  if WorldMapFrame then
    if WorldMapFrame.HookScript then WorldMapFrame:HookScript("OnShow", function() seguro("mapa", RC.atualizarMapaMundi) end) end
    if hooksecurefunc and WorldMapFrame.OnMapChanged then
      hooksecurefunc(WorldMapFrame, "OnMapChanged", function() seguro("mapa", RC.atualizarMapaMundi) end)
    end
  end
  if C_Timer and C_Timer.NewTicker then
    C_Timer.NewTicker(0.25, function() seguro("minimapa", RC.atualizarMinimapa) end)
  end
end)
RC.ouvir("QUEST_LOG_UPDATE", function()
  if WorldMapFrame and WorldMapFrame:IsShown() then RC.atualizarMapaMundi() end
end)
RC.ajudaExtra = (RC.ajudaExtra or "") .. ", /rafon seta"

-- ---------- 1.26.0: ROTA DO DIA ----------
-- Junta tudo o que dá para fazer agora em PARADAS (um lugar = várias ações) e põe na ordem:
-- sempre a parada mais perto de onde você está, respeitando pegar -> fazer -> entregar.
-- Entra: quests do diário (entregar as prontas; fazer as outras, na área que o PRÓPRIO JOGO marca)
-- e as liberadas no seu nível na zona onde você está. Só MOSTRA: quem anda é você.
local PERTO_MESMO_LUGAR = 1.5 -- % do mapa: ações a essa distância viram a mesma parada
local PERTO_OBJETIVO = 4      -- áreas de objetivo bem juntas também
local DIFICIL_ACIMA = 3       -- quests 3+ níveis acima ficam de fora: "para depois" (mesma regra do "Vale a pena?")
local POUCO_XP_ABAIXO = 5     -- quests 5+ níveis abaixo rendem pouco XP: vão para o bloco "vale pouco XP"
local PESO_XP = 1500          -- ordem: distância ÷ (1 + XP da parada ÷ 1500) = perto E vale XP vem antes

local function chaveLocal(l) return string.format("%d:%.1f:%.1f", l.m or 0, l.x or 0, l.y or 0) end

local function distanciaMapa(a, b)
  if not (a and b and a.m == b.m and a.x and b.x) then return nil end
  return math.sqrt((a.x - b.x) ^ 2 + (a.y - b.y) ^ 2)
end

local function liberadaComRota(q, feitas, entregando)
  local depois
  for _, pre in ipairs(q.pre or {}) do
    if RC.questDoRoteiro(pre) and not feitas[pre] then
      if entregando[pre] then depois = pre else return false end
    end
  end
  return true, depois
end

--- Monta a rota (sem cache): { paradas = { {l, nome, acoes = { {tipo, id, q, depois} }, dist} }, semLocal, xp, xpDesconhecido, dificeis }
function RC.montarRota()
  local r = { paradas = {}, semLocal = {}, poucoXp = {}, paraDepois = {}, xp = 0, xpDesconhecido = 0, dificeis = 0 }
  local dados = RafonCompanionDados
  if not dados or not dados.quests then return r end
  local nivel = UnitLevel("player") or 1
  local mapa = C_Map and C_Map.GetBestMapForUnit and C_Map.GetBestMapForUnit("player")
  local feitas = RC.concluidas()
  local acoes, noDiario, entregando = {}, {}, {}

  for _, e in ipairs(RC.roteiroNoDiario()) do
    noDiario[e.id] = true
    if e.diario.completa then
      entregando[e.id] = true
      acoes[#acoes + 1] = { tipo = "entregar", id = e.id, q = e.q, l = e.q.rc, diario = e.diario }
    else
      acoes[#acoes + 1] = { tipo = "fazer", id = e.id, q = e.q, l = RC.posicaoDoObjetivo and RC.posicaoDoObjetivo(e.id), diario = e.diario }
    end
  end
  if mapa then
    for id, q in pairs(dados.quests) do
      if not feitas[id] and not noDiario[id] and q.da and q.da.m == mapa and (q.min or 1) <= nivel and (q.nv or 1) > nivel - 6 then
        local ok, depois = liberadaComRota(q, feitas, entregando)
        if ok then
          if (q.nv or nivel) >= nivel + DIFICIL_ACIMA then
            r.dificeis = r.dificeis + 1
            r.paraDepois[#r.paraDepois + 1] = { tipo = "pegar", id = id, q = q, l = q.da }
          elseif (q.nv or nivel) <= nivel - POUCO_XP_ABAIXO then
            r.poucoXp[#r.poucoXp + 1] = { tipo = "pegar", id = id, q = q, l = q.da, depois = depois }
          else
            acoes[#acoes + 1] = { tipo = "pegar", id = id, q = q, l = q.da, depois = depois }
          end
        end
      end
    end
  end

  -- XP: cada quest da rota conta uma vez (ao entregar)
  local contadas = {}
  for _, a in ipairs(acoes) do
    if not contadas[a.id] then
      contadas[a.id] = true
      if a.q.xp then r.xp = r.xp + a.q.xp else r.xpDesconhecido = r.xpDesconhecido + 1 end
    end
  end

  -- Agrupa em paradas (objetivos ficam separados dos NPCs)
  local paradas = {}
  for _, a in ipairs(acoes) do
    if not (a.l and a.l.m and a.l.x) then
      r.semLocal[#r.semLocal + 1] = a
    else
      local alvo
      local ehObjetivo = a.tipo == "fazer"
      for _, p in ipairs(paradas) do
        local d = distanciaMapa(p.l, a.l)
        local limite = ehObjetivo and PERTO_OBJETIVO or PERTO_MESMO_LUGAR
        if d and d <= limite and ehObjetivo == p.objetivo then alvo = p break end
      end
      if not alvo then
        alvo = { l = a.l, nome = a.l.n, acoes = {}, objetivo = ehObjetivo }
        paradas[#paradas + 1] = alvo
      end
      alvo.acoes[#alvo.acoes + 1] = a
    end
  end
  local ORDEM_ACAO = { entregar = 1, fazer = 2, pegar = 3 }
  for _, p in ipairs(paradas) do
    table.sort(p.acoes, function(a, b)
      if ORDEM_ACAO[a.tipo] ~= ORDEM_ACAO[b.tipo] then return ORDEM_ACAO[a.tipo] < ORDEM_ACAO[b.tipo] end
      return (a.q.o or 0) < (b.q.o or 0)
    end)
    p.chave = chaveLocal(p.l)
    if p.objetivo then p.nome = "Área do objetivo" end
    p.xp = 0
    for _, a in ipairs(p.acoes) do p.xp = p.xp + (a.q.xp or 0) end
  end

  -- Ordem: a mais perto primeiro (no mundo, em jardas), respeitando "pegar depois de entregar"
  local cj, jx, jy = RC.mundoDoJogador()
  for _, p in ipairs(paradas) do p.cont, p.wx, p.wy = RC.mundoDe(p.l.m, p.l.x, p.l.y) end
  local function dist(cont, x, y, p)
    if cont and p.cont == cont and x then return math.sqrt((p.wx - x) ^ 2 + (p.wy - y) ^ 2) end
    return nil
  end
  local entregaEm = {}
  for _, p in ipairs(paradas) do
    for _, a in ipairs(p.acoes) do if a.tipo == "entregar" then entregaEm[a.id] = p end end
  end
  local jaNaRota, restantes = {}, {}
  for _, p in ipairs(paradas) do restantes[#restantes + 1] = p end
  local cc, cx, cy = cj, jx, jy
  while #restantes > 0 do
    local melhor, melhorD, melhorI
    for i, p in ipairs(restantes) do
      local pronta = true
      for _, a in ipairs(p.acoes) do
        local antes = a.depois and entregaEm[a.depois]
        if antes and antes ~= p and not jaNaRota[antes] then pronta = false end
      end
      if pronta then
        local d = (dist(cc, cx, cy, p) or 1e9) / (1 + p.xp / PESO_XP)
        if not melhorD or d < melhorD then melhor, melhorD, melhorI = p, d, i end
      end
    end
    if not melhor then melhor, melhorI = restantes[1], 1 end -- segurança: nunca trava
    table.remove(restantes, melhorI)
    jaNaRota[melhor] = true
    r.paradas[#r.paradas + 1] = melhor
    if melhor.cont then cc, cx, cy = melhor.cont, melhor.wx, melhor.wy end
  end
  for _, p in ipairs(r.paradas) do p.dist = dist(cj, jx, jy, p) end
  return r
end

--- XP por hora para estimar o tempo da rota: { xph, fonte = "sessao" | "media" } ou nil
function RC.ritmoXp()
  local agoraXph = RC.xpPorHora and RC.xpPorHora() or 0
  if agoraXph > 0 then return { xph = agoraXph, fonte = "sessao" } end
  local p = RafonCompanionDB.personagens and RafonCompanionDB.personagens[RC.chave()]
  local xp, seg = 0, 0
  for _, s in ipairs((p and p.sessoes) or {}) do
    local dur = (s.fim or 0) - (s.inicio or 0)
    if dur >= 600 and (s.xp or 0) > 0 then
      xp, seg = xp + s.xp, seg + dur
    end
  end
  if seg >= 1800 then return { xph = math.floor(xp / (seg / 3600)), fonte = "media" } end
  return nil
end

-- Cache curto: a seta pergunta a rota 20 vezes por segundo
local rotaCache, rotaEm = nil, -100
local function agoraRota() return (GetTime and GetTime()) or 0 end
function RC.rota(forcar)
  if forcar or not rotaCache or agoraRota() - rotaEm >= 1 then
    rotaCache = RC.montarRota()
    rotaEm = agoraRota()
  end
  return rotaCache
end
function RC.rotaVelha() rotaEm = -100 end
for _, ev in ipairs({ "QUEST_LOG_UPDATE", "QUEST_TURNED_IN", "QUEST_ACCEPTED", "PLAYER_LEVEL_UP", "ZONE_CHANGED_NEW_AREA" }) do
  RC.ouvir(ev, function() RC.rotaVelha() end)
end

local TIPO_ALVO = { entregar = "rc", pegar = "da", fazer = "objetivo" }
--- Alvo da seta quando ela segue a rota: a 1ª ação da 1ª parada
function RC.alvoDaRota()
  if not (RC.opcao("rota") and RC.opcao("rotaSeta")) then return nil end
  local r = RC.rota()
  local p = r.paradas[1]
  if not p then return nil end
  local a = p.acoes[1]
  return { id = a.id, tipo = TIPO_ALVO[a.tipo], parada = 1, total = #r.paradas }
end

--- Clicar numa parada do painel: a seta vai para ela
function RC.irParaParada(i)
  local p = RC.rota().paradas[i]
  if not p then return end
  local a = p.acoes[1]
  RC.definirAlvoDireto(a.id, TIPO_ALVO[a.tipo])
end

-- ---------- Avisos da rota: parada feita, próxima e fim ----------
local primeiraAntes, tinhaRota = nil, false
local rotaInicio, rotaQuests, rotaXp = nil, 0, 0
function RC.textoAcaoRota(a)
  if a.tipo == "entregar" then return "entregar " .. a.q.n end
  if a.tipo == "pegar" then return "pegar " .. a.q.n end
  return "fazer " .. a.q.n
end
function RC.conferirRota()
  if not RC.opcao("rota") then return end
  local r = RC.rota(true)
  local primeira = r.paradas[1]
  if (#r.paradas > 0 or #r.semLocal > 0) and not rotaInicio then rotaInicio, rotaQuests, rotaXp = agoraRota(), 0, 0 end
  if primeiraAntes and primeira and primeira.chave ~= primeiraAntes then
    local aindaExiste = false
    for _, p in ipairs(r.paradas) do if p.chave == primeiraAntes then aindaExiste = true end end
    if not aindaExiste then
      local d = primeira.dist and (" (" .. math.floor(primeira.dist) .. " jardas)") or ""
      RC.avisar("rotaParada" .. primeiraAntes, "Parada feita! Próxima: " .. RC.textoAcaoRota(primeira.acoes[1]) .. d, "Interface\\GossipFrame\\ActiveQuestIcon", 1e9)
    end
  end
  if tinhaRota and #r.paradas == 0 and #r.semLocal == 0 and rotaInicio then
    local min = math.floor((agoraRota() - rotaInicio) / 60)
    RC.avisar("rotaFim" .. math.floor(rotaInicio), "Rota feita! " .. rotaQuests .. " quests entregues, +" .. RC.num(rotaXp) .. " XP em " .. min .. " min. Dica: saia do jogo numa estalagem (XP descansado).", "Interface\\Minimap\\Tracking\\Innkeeper", 1e9)
    rotaInicio = nil
  end
  primeiraAntes = primeira and primeira.chave or nil
  tinhaRota = #r.paradas > 0 or #r.semLocal > 0
end
RC.ouvir("QUEST_TURNED_IN", function(_, _, xp)
  if rotaInicio then
    rotaQuests = rotaQuests + 1
    rotaXp = rotaXp + (tonumber(xp) or 0)
  end
end)
for _, ev in ipairs({ "QUEST_TURNED_IN", "QUEST_ACCEPTED" }) do
  RC.ouvir(ev, function() RC.depois(1, "rota", RC.conferirRota) end)
end
local conferenciaPendente = false
RC.ouvir("QUEST_LOG_UPDATE", function()
  if conferenciaPendente then return end
  conferenciaPendente = true
  RC.depois(2, "rota", function()
    conferenciaPendente = false
    RC.conferirRota()
  end)
end)
RC.ouvir("PLAYER_LOGIN", function() RC.depois(4, "rota", RC.conferirRota) end)

RC.comandos.rota = function()
  if RC.alternarPainel then RC.alternarPainel(true) end
  if RC.trocarAba then RC.trocarAba("rota") end
end
RC.ajudaExtra = (RC.ajudaExtra or "") .. ", /rafon rota"
