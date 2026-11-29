-- Rafon Companion: PAINEL (Fase B)
-- Janela arrastável e redimensionável com o próximo passo, XP e o alerta do Coach.
-- Só MOSTRA. Nada de automatizar.
local _, RC = ...
if not RC then return end

local seguro = RC.seguro
local OURO = { 0.89, 0.74, 0.36 }
local FUNDO = { 0.04, 0.07, 0.13, 0.9 }

-- ---------- Formatação ----------
function RC.num(n)
  n = math.floor(n or 0)
  local s = tostring(math.abs(n))
  local r = s:reverse():gsub("(%d%d%d)", "%1."):reverse():gsub("^%.", "")
  return (n < 0 and "-" or "") .. r
end

local function coords(l)
  if not l or not l.x then return RC.VERMELHO .. "coordenadas não verificadas|r" end
  return string.format("%s %.1f, %.1f", l.zn or "", l.x, l.y)
end
RC.coordsTexto = coords

-- ---------- Roteiro: qual é o próximo passo ----------
local concluidasCache, cacheValido = {}, false
function RC.concluidas()
  if not cacheValido then
    concluidasCache = {}
    for _, id in ipairs(RC.questsConcluidas() or {}) do concluidasCache[id] = true end
    cacheValido = true
  end
  return concluidasCache
end
RC.ouvir("QUEST_TURNED_IN", function() cacheValido = false end)
RC.ouvir("QUEST_LOG_UPDATE", function() cacheValido = false end)

local function questDoRoteiro(id)
  return RafonCompanionDados and RafonCompanionDados.quests and RafonCompanionDados.quests[id]
end
RC.questDoRoteiro = questDoRoteiro

--- Quests do roteiro que estão no diário agora: { {id, q, diario}, ... }
function RC.roteiroNoDiario()
  local lista = {}
  for _, d in ipairs(RC.diarioDeQuests() or {}) do
    local q = questDoRoteiro(d.id)
    if q then lista[#lista + 1] = { id = d.id, q = q, diario = d } end
  end
  return lista
end

local function zonaAtualId()
  if not RafonCompanionDados or not C_Map or not C_Map.GetBestMapForUnit then return nil end
  return C_Map.GetBestMapForUnit("player")
end

--- A quest acontece na zona onde estou? (entregar: onde entrega; fazendo: objetivo marcado pelo jogo ou zona da quest)
local function naMinhaZona(e, mapa)
  if not mapa then return false end
  if e.diario.completa then return e.q.rc and e.q.rc.m == mapa end
  if RC.posicaoDoObjetivo and RC.posicaoDoObjetivo(e.id) then return true end
  return (e.q.da and e.q.da.m == mapa) or (e.q.rc and e.q.rc.m == mapa) or false
end

--- Próximo passo, com a mesma ideia do app:
--- 1) quests do diário: primeiro as da zona onde você está (pronta para entregar antes de fazendo)
--- 2) quests liberadas no nível certo, na ordem do roteiro
function RC.proximoPasso()
  if not RafonCompanionDados then return nil end
  local nivel = UnitLevel("player") or 1
  local mapa = zonaAtualId()
  local noDiario = RC.roteiroNoDiario()
  if #noDiario > 0 then
    for _, e in ipairs(noDiario) do e.aqui = naMinhaZona(e, mapa) and 0 or 1 end
    table.sort(noDiario, function(a, b)
      if a.aqui ~= b.aqui then return a.aqui < b.aqui end
      local ca, cb = a.diario.completa and 0 or 1, b.diario.completa and 0 or 1
      if ca ~= cb then return ca < cb end
      if (a.q.oz or 99) ~= (b.q.oz or 99) then return (a.q.oz or 99) < (b.q.oz or 99) end
      return (a.q.o or 0) < (b.q.o or 0)
    end)
    local e = noDiario[1]
    return { id = e.id, q = e.q, diario = e.diario, acao = e.diario.completa and "entregar" or "fazer" }
  end
  local feitas = RC.concluidas()
  local melhor, melhorPeso
  for id, q in pairs(RafonCompanionDados.quests) do
    if not feitas[id] and (q.min or 1) <= nivel and (q.nv or 1) > nivel - 6 then
      local liberada = true
      for _, pre in ipairs(q.pre or {}) do
        if questDoRoteiro(pre) and not feitas[pre] then liberada = false break end
      end
      if liberada then
        local faixa = ((q.nv or 1) >= nivel - 3) and 0 or 1
        local peso = faixa * 1e6 + (q.oz or 99) * 1e4 + (q.p and 0 or 1) * 1e3 + (q.o or 0)
        if not melhorPeso or peso < melhorPeso then melhor, melhorPeso = id, peso end
      end
    end
  end
  if melhor then return { id = melhor, q = RafonCompanionDados.quests[melhor], acao = "pegar" } end
  return nil
end

-- ---------- Interface ----------
local db
local painel, nome, acao, objetivos, xpTexto, barra, alerta, rodape
local linhasDiario = {}
RC.painel = {}

local function salvarPosicao()
  if not painel or not db then return end
  local ponto, _, pontoRel, x, y = painel:GetPoint()
  db.ponto, db.pontoRel, db.x, db.y = ponto, pontoRel, x, y
  db.w, db.h = painel:GetWidth(), painel:GetHeight()
end

local function botaoTexto(pai, texto, largura, aoClicar, dica)
  local b = CreateFrame("Button", nil, pai)
  b:SetSize(largura, 16)
  local fs = b:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
  fs:SetPoint("CENTER")
  fs:SetText(texto)
  b.texto = fs
  b:SetScript("OnClick", function() seguro("botão " .. texto, aoClicar) end)
  if dica then
    b:SetScript("OnEnter", function(self)
      GameTooltip:SetOwner(self, "ANCHOR_TOP")
      GameTooltip:AddLine(dica, 1, 1, 1, true)
      GameTooltip:Show()
    end)
    b:SetScript("OnLeave", function() GameTooltip:Hide() end)
  end
  return b
end

local function aplicarLarguras()
  if not painel then return end
  local w = (painel:GetWidth() or 260) - 20
  for _, fs in ipairs({ nome, acao, objetivos, xpTexto, alerta, rodape }) do
    if fs then fs:SetWidth(w) end
  end
  for _, l in ipairs(linhasDiario) do l:SetWidth(w) end
end

local function aplicarMinimizado()
  if not painel then return end
  local corpo = not db.minimizado
  for _, fs in ipairs({ acao, objetivos, xpTexto, alerta, rodape }) do
    if fs then fs:SetShown(corpo) end
  end
  if barra then barra:SetShown(corpo) end
  for _, l in ipairs(linhasDiario) do l:SetShown(corpo and l.ativa) end
  if painel.grip then painel.grip:SetShown(corpo and not db.fixo) end
  painel:SetHeight(corpo and (db.h or 230) or 42)
  painel.botaoMin.texto:SetText(db.minimizado and "+" or "-")
end

local function criarPainel()
  db = RafonCompanionDB
  db.ui = db.ui or {}
  db.ui.painel = db.ui.painel or { aberto = true }
  db = db.ui.painel

  painel = CreateFrame("Frame", "RafonPainel", UIParent, BackdropTemplateMixin and "BackdropTemplate" or nil)
  painel:SetSize(db.w or 280, db.h or 230)
  painel:SetPoint(db.ponto or "TOPRIGHT", UIParent, db.pontoRel or "TOPRIGHT", db.x or -220, db.y or -200)
  painel:SetFrameStrata("MEDIUM")
  painel:SetClampedToScreen(true)
  if painel.SetBackdrop then
    painel:SetBackdrop({ bgFile = "Interface\\Buttons\\WHITE8x8", edgeFile = "Interface\\Buttons\\WHITE8x8", edgeSize = 1 })
    painel:SetBackdropColor(FUNDO[1], FUNDO[2], FUNDO[3], FUNDO[4])
    painel:SetBackdropBorderColor(OURO[1], OURO[2], OURO[3], 0.75)
  end
  painel:SetMovable(true)
  painel:SetResizable(true)
  if painel.SetResizeBounds then painel:SetResizeBounds(220, 140, 520, 600)
  elseif painel.SetMinResize then painel:SetMinResize(220, 140) end
  painel:EnableMouse(true)
  painel:RegisterForDrag("LeftButton")
  painel:SetScript("OnDragStart", function(self) if not db.fixo then self:StartMoving() end end)
  painel:SetScript("OnDragStop", function(self) self:StopMovingOrSizing() salvarPosicao() end)
  painel:SetScript("OnSizeChanged", function() aplicarLarguras() end)

  -- Título
  local titulo = painel:CreateFontString(nil, "OVERLAY", "GameFontNormal")
  titulo:SetPoint("TOPLEFT", 10, -8)
  titulo:SetText(RC.COR .. "Rafon|r " .. RC.CINZA .. "Companion|r")

  painel.botaoFechar = botaoTexto(painel, "x", 16, function() RC.alternarPainel(false) end, "Fechar (/rafon abre de novo)")
  painel.botaoFechar:SetPoint("TOPRIGHT", -4, -5)
  painel.botaoMin = botaoTexto(painel, "-", 16, function()
    db.minimizado = not db.minimizado
    aplicarMinimizado()
  end, "Minimizar / expandir")
  painel.botaoMin:SetPoint("RIGHT", painel.botaoFechar, "LEFT", -2, 0)
  painel.botaoFixar = botaoTexto(painel, db.fixo and "Fixo" or "Solto", 34, function()
    db.fixo = not db.fixo
    painel.botaoFixar.texto:SetText(db.fixo and "Fixo" or "Solto")
    aplicarMinimizado()
  end, "Fixar no lugar (não arrasta nem muda de tamanho)")
  painel.botaoFixar:SetPoint("RIGHT", painel.botaoMin, "LEFT", -2, 0)

  -- Conteúdo
  nome = painel:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
  nome:SetPoint("TOPLEFT", 10, -28)
  nome:SetJustifyH("LEFT")
  acao = painel:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  acao:SetPoint("TOPLEFT", nome, "BOTTOMLEFT", 0, -3)
  acao:SetJustifyH("LEFT")
  objetivos = painel:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  objetivos:SetPoint("TOPLEFT", acao, "BOTTOMLEFT", 0, -3)
  objetivos:SetJustifyH("LEFT")

  barra = CreateFrame("StatusBar", nil, painel)
  barra:SetPoint("TOPLEFT", objetivos, "BOTTOMLEFT", 0, -8)
  barra:SetSize(200, 6)
  barra:SetStatusBarTexture("Interface\\TargetingFrame\\UI-StatusBar")
  barra:SetStatusBarColor(0.63, 0.48, 0.88)
  barra:SetMinMaxValues(0, 1)
  local fundoBarra = barra:CreateTexture(nil, "BACKGROUND")
  fundoBarra:SetAllPoints()
  fundoBarra:SetColorTexture(0.1, 0.15, 0.29, 1)
  xpTexto = painel:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  xpTexto:SetPoint("TOPLEFT", barra, "BOTTOMLEFT", 0, -3)
  xpTexto:SetJustifyH("LEFT")
  alerta = painel:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  alerta:SetPoint("TOPLEFT", xpTexto, "BOTTOMLEFT", 0, -6)
  alerta:SetJustifyH("LEFT")

  -- Lista do diário (clicar muda o alvo da seta)
  local anterior = alerta
  for i = 1, 6 do
    local l = CreateFrame("Button", nil, painel)
    l:SetHeight(14)
    l:SetPoint("TOPLEFT", anterior, "BOTTOMLEFT", 0, i == 1 and -6 or -1)
    local fs = l:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
    fs:SetAllPoints()
    fs:SetJustifyH("LEFT")
    l.texto = fs
    l:SetScript("OnClick", function(self)
      if self.questId and RC.definirAlvo then seguro("alvo", RC.definirAlvo, self.questId) end
    end)
    l:SetScript("OnEnter", function(self) fs:SetTextColor(1, 0.82, 0.3) end)
    l:SetScript("OnLeave", function(self) fs:SetTextColor(1, 1, 1) end)
    linhasDiario[i] = l
    anterior = l
  end

  rodape = painel:CreateFontString(nil, "OVERLAY", "GameFontDisableSmall")
  rodape:SetPoint("BOTTOMLEFT", 10, 6)
  rodape:SetJustifyH("LEFT")

  -- Alça de tamanho
  local grip = CreateFrame("Button", nil, painel)
  grip:SetSize(14, 14)
  grip:SetPoint("BOTTOMRIGHT", -2, 2)
  grip:SetNormalTexture("Interface\\ChatFrame\\UI-ChatIM-SizeGrabber-Up")
  grip:SetHighlightTexture("Interface\\ChatFrame\\UI-ChatIM-SizeGrabber-Highlight")
  grip:SetScript("OnMouseDown", function() if not db.fixo then painel:StartSizing("BOTTOMRIGHT") end end)
  grip:SetScript("OnMouseUp", function()
    painel:StopMovingOrSizing()
    if not db.minimizado then db.h = painel:GetHeight() end
    salvarPosicao()
  end)
  painel.grip = grip

  RC.painel = { quadro = painel, nome = nome, acao = acao, objetivos = objetivos, xp = xpTexto, alerta = alerta, linhas = linhasDiario }
  aplicarLarguras()
  aplicarMinimizado()
  painel:SetShown(db.aberto ~= false)
end

-- ---------- Atualização ----------
function RC.atualizarPainel()
  if not painel or not painel:IsShown() then return end
  local passo = RC.proximoPasso()
  if not RafonCompanionDados then
    nome:SetText(RC.VERMELHO .. "Dados do app não carregados|r")
    acao:SetText("No app: Config > Instalar addon. Depois reabra o jogo.")
    objetivos:SetText("")
  elseif not passo then
    nome:SetText(RC.VERDE .. "Trecho do roteiro concluído!|r")
    acao:SetText("Peça ao app para montar o próximo trecho.")
    objetivos:SetText("")
  else
    local q = passo.q
    nome:SetText(string.format("%s%s|r %s[%d]|r%s", RC.COR, q.n, RC.CINZA, q.nv or 0, q.v == false and (" " .. RC.VERMELHO .. "(!)|r") or ""))
    if passo.acao == "entregar" then
      acao:SetText(RC.VERDE .. "Pronta! Entregar para " .. (q.rc and q.rc.n or "?") .. "|r - " .. coords(q.rc))
    elseif passo.acao == "pegar" then
      acao:SetText("Pegar com " .. (q.da and q.da.n or "?") .. " - " .. coords(q.da))
    else
      acao:SetText(RC.COR .. "Como fazer:|r " .. (q.qf or q.ob or ""))
    end
    local linhas = {}
    if passo.diario then
      for _, o in ipairs(passo.diario.objetivos or {}) do
        local a, t = RC.contagemObjetivo(o)
        local marca = o.feito and (RC.VERDE .. "[ok] ") or (a and t and string.format("|cffffffff[%d/%d] ", a, t)) or "|cffffffff- "
        linhas[#linhas + 1] = marca .. o.texto:gsub("^%s*%d+%s*/%s*%d+%s*", ""):gsub(":%s*%d+%s*/%s*%d+%s*$", "") .. "|r"
      end
    end
    if passo.acao ~= "fazer" and q.qf then linhas[#linhas + 1] = RC.CINZA .. "Como fazer: " .. q.qf .. "|r" end
    if q.cu then linhas[#linhas + 1] = RC.VERMELHO .. "Cuidado: |r" .. q.cu end
    if q.item then linhas[#linhas + 1] = RC.AZUL .. "Recompensa boa: " .. q.item .. "|r" end
    objetivos:SetText(table.concat(linhas, "\n"))
  end

  local xp, max = UnitXP("player") or 0, UnitXPMax("player") or 1
  barra:SetValue(max > 0 and xp / max or 0)
  local porHora = RC.xpPorHora and RC.xpPorHora() or 0
  local falta = max - xp
  local txt = string.format("Faltam %s XP para o nível %d", RC.num(falta), (UnitLevel("player") or 0) + 1)
  if porHora > 0 then
    txt = txt .. string.format(" - %s XP/h (~%d min)", RC.num(porHora), math.floor(falta / porHora * 60))
  end
  xpTexto:SetText(txt)

  local a = RC.alertaPrincipal and RC.alertaPrincipal()
  alerta:SetText(a and a.texto or "")

  local noDiario = RC.roteiroNoDiario()
  for i, l in ipairs(linhasDiario) do
    local e = noDiario[i]
    l.ativa = e ~= nil and not db.minimizado
    l.questId = e and e.id
    if e then
      local estado = RC.progressoTexto(e.diario)
      local alvo = (RC.alvoAtual and RC.alvoAtual() == e.id) and (RC.COR .. "> |r") or ""
      l.texto:SetText(alvo .. e.q.n .. "  " .. RC.CINZA .. estado .. "|r")
    end
    l:SetShown(l.ativa)
  end
  rodape:SetText(string.format("Sessão: %d min - %d quests", math.floor((RC.duracaoSessao and RC.duracaoSessao() or 0) / 60), RC.sessao and RC.sessao.quests or 0))
end

function RC.alternarPainel(mostrar)
  if not painel then return end
  if mostrar == nil then mostrar = not painel:IsShown() end
  painel:SetShown(mostrar)
  db.aberto = mostrar
  if mostrar then RC.atualizarPainel() end
end

-- Some um pouco durante o combate para não atrapalhar
RC.ouvir("PLAYER_REGEN_DISABLED", function() if painel then painel:SetAlpha(0.35) end end)
RC.ouvir("PLAYER_REGEN_ENABLED", function() if painel then painel:SetAlpha(1) end end)

RC.ouvir("PLAYER_LOGIN", function()
  seguro("criar painel", criarPainel)
  RC.depois(3, "painel", RC.atualizarPainel)
  if C_Timer and C_Timer.NewTicker then C_Timer.NewTicker(5, function() seguro("painel", RC.atualizarPainel) end) end
end)
for _, ev in ipairs({ "QUEST_LOG_UPDATE", "PLAYER_XP_UPDATE", "QUEST_TURNED_IN", "PLAYER_LEVEL_UP", "ZONE_CHANGED_NEW_AREA" }) do
  RC.ouvir(ev, function() RC.atualizarPainel() end)
end

RC.comandos.painel = function() RC.alternarPainel() end
RC.comandos.reset = function()
  if not painel then return end
  painel:ClearAllPoints()
  painel:SetPoint("TOPRIGHT", UIParent, "TOPRIGHT", -220, -200)
  painel:SetSize(280, 230)
  db.minimizado, db.fixo = false, false
  aplicarMinimizado()
  salvarPosicao()
  print(RC.COR .. "Rafon Companion|r: painel voltou para a posição inicial.")
end
RC.ajudaExtra = (RC.ajudaExtra or "") .. ", /rafon reset (posição do painel)"
