-- Bússola de Azeroth: PAINEL (Fase B)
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
        -- ordem: nível certo > na zona onde você está > rota principal (pelo passo) > ordem das zonas > ordem
        local faixa = ((q.nv or 1) >= nivel - 3) and 0 or 1
        local aqui = (mapa and q.da and q.da.m == mapa) and 0 or 1
        local ordem = (q.p and q.r) or ((q.oz or 99) * 1e3 + (q.o or 0))
        local peso = faixa * 1e8 + aqui * 1e7 + (q.p and 0 or 1) * 1e6 + ordem
        if not melhorPeso or peso < melhorPeso then melhor, melhorPeso = id, peso end
      end
    end
  end
  if melhor then return { id = melhor, q = RafonCompanionDados.quests[melhor], acao = "pegar" } end
  return nil
end

-- ---------- Interface (duas abas: Quest e Coach) ----------
local db
local painel, conteudoQuest, conteudoCoach, xpTexto, barra, rodape
local abas = {}
local linhasDiario = {}
RC.painel = {}

local TITULO = function(t) return RC.COR .. t .. "|r" end -- títulos de bloco (já em maiúsculas: o Lua não converte acentos)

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

-- 1.46.0: ícone redondo igual aos botões de addon no minimapa (aro dourado do jogo)
RC.ICONE_ADDON = "Interface\\Icons\\Spell_Holy_WordFortitude"
function RC.vestirIconeRedondo(f, tamanho)
  local k = tamanho / 31
  f:SetSize(tamanho, tamanho)
  local fundo = f:CreateTexture(nil, "BACKGROUND")
  fundo:SetTexture("Interface\\Minimap\\UI-Minimap-Background")
  fundo:SetSize(20 * k, 20 * k)
  fundo:SetPoint("TOPLEFT", 7 * k, -5 * k)
  local icone = f:CreateTexture(nil, "ARTWORK")
  icone:SetTexture(RC.ICONE_ADDON)
  icone:SetSize(17 * k, 17 * k)
  icone:SetPoint("TOPLEFT", 7 * k, -6 * k)
  icone:SetTexCoord(0.05, 0.95, 0.05, 0.95)
  local aro = f:CreateTexture(nil, "OVERLAY")
  aro:SetTexture("Interface\\Minimap\\MiniMap-TrackingBorder")
  aro:SetSize(53 * k, 53 * k)
  aro:SetPoint("TOPLEFT")
  f.icone = icone
  return f
end

local ORDEM_ABAS = { "quest", "rota", "coach", "termos", "opcoes" }
local TOPO_CONTEUDO = -60 -- onde começa o conteúdo das abas (abaixo do título e das abas)

local function criarAba(nome, rotulo, dica)
  local b = botaoTexto(painel, rotulo, 60, function() RC.trocarAba(nome) end, dica)
  b:SetHeight(22)
  b.texto:SetFontObject(GameFontNormal)
  local fundo = b:CreateTexture(nil, "BACKGROUND")
  fundo:SetAllPoints()
  fundo:SetColorTexture(1, 1, 1, 0.04)
  b.fundo = fundo
  local luz = b:CreateTexture(nil, "HIGHLIGHT")
  luz:SetAllPoints()
  luz:SetColorTexture(OURO[1], OURO[2], OURO[3], 0.10)
  local sub = b:CreateTexture(nil, "ARTWORK")
  sub:SetHeight(2)
  sub:SetPoint("BOTTOMLEFT")
  sub:SetPoint("BOTTOMRIGHT")
  sub:SetColorTexture(OURO[1], OURO[2], OURO[3], 1)
  b.sublinha = sub
  b.rotulo = rotulo
  return b
end

local rolagem = { atual = 0, altura = 0 } -- da aba Opções (fora do quadro: campo que não existe no quadro é nil)
-- Aba Opções: rolagem (rodinha do mouse) e posição das caixas (1 coluna; 2 quando o painel é largo)
local function rolarOpcoes(delta)
  local o = painel and painel.opcoes
  if not o then return end
  local visivel = o:GetHeight() or 0
  local max = math.max(0, rolagem.altura - visivel)
  rolagem.atual = math.min(max, math.max(0, rolagem.atual + (delta or 0)))
  o:SetVerticalScroll(rolagem.atual)
  local trilho = o.trilho
  if trilho then
    trilho.tem = max > 0
    if max > 0 then
      local alto = math.max(20, visivel * visivel / math.max(1, rolagem.altura))
      trilho.pegador:SetHeight(alto)
      trilho.pegador:ClearAllPoints()
      trilho.pegador:SetPoint("TOP", trilho, "TOP", 0, -((visivel - alto) * rolagem.atual / max))
    end
  end
end
RC.rolarOpcoes = rolarOpcoes

local function organizarOpcoes()
  local o = painel and painel.opcoes
  if not o then return end
  local largura = math.max(300, math.floor((painel:GetWidth() or 360) - 34))
  o.lista:SetWidth(largura)
  local colunas = largura >= 470 and 2 or 1
  local larguraCol = math.floor((largura - 16) / colunas)
  local y = 0
  local function cabeca(g, linhas, alturaLinha, extra)
    g.titulo:ClearAllPoints()
    g.titulo:SetPoint("TOPLEFT", o.lista, "TOPLEFT", 4, -y)
    y = y + 17
    g.caixa:ClearAllPoints()
    g.caixa:SetPoint("TOPLEFT", o.lista, "TOPLEFT", 0, -y)
    g.caixa:SetSize(largura, linhas * alturaLinha + 12 + (extra or 0))
    y = y + linhas * alturaLinha + 12 + (extra or 0) + 12
  end
  for _, g in ipairs(o.grupos) do
    local y0 = y + 17
    cabeca(g, math.ceil(#g.itens / colunas), 34)
    for k, c in ipairs(g.itens) do
      local col, lin = (k - 1) % colunas, math.floor((k - 1) / colunas)
      c:ClearAllPoints()
      c:SetPoint("TOPLEFT", o.lista, "TOPLEFT", 8 + col * larguraCol, -(y0 + 6 + lin * 34))
      c.rotulo:SetWidth(larguraCol - 34)
      c.dica:SetWidth(larguraCol - 34)
      if c.SetHitRectInsets then c:SetHitRectInsets(0, -(larguraCol - 34), 0, -10) end -- clicar no nome também marca
    end
  end
  local a = o.atalhos
  local y0 = y + 17
  cabeca(a, math.ceil(#a.botoes / 2), 28, 14)
  local lb = math.floor((largura - 24) / 2)
  for k, b in ipairs(a.botoes) do
    local col, lin = (k - 1) % 2, math.floor((k - 1) / 2)
    b:SetSize(lb, 22)
    b:ClearAllPoints()
    b:SetPoint("TOPLEFT", o.lista, "TOPLEFT", 8 + col * (lb + 8), -(y0 + 8 + lin * 28))
  end
  a.nota:ClearAllPoints()
  a.nota:SetPoint("BOTTOMLEFT", a.caixa, "BOTTOMLEFT", 10, 7)
  rolagem.altura = y
  o.lista:SetHeight(math.max(y, 10))
  rolarOpcoes(0)
end

local conteudoTermos
local cabecaRota, rodapeRota
local botoesRota = {}
local MAX_PARADAS = 8
local function aplicarLarguras()
  if not painel then return end
  local w = (painel:GetWidth() or 260) - 20
  for _, fs in ipairs({ conteudoQuest, conteudoCoach, conteudoTermos, xpTexto, rodape, cabecaRota, rodapeRota }) do
    if fs then fs:SetWidth(w) end
  end
  for _, b in ipairs(botoesRota) do
    b:SetWidth(w)
    b.texto:SetWidth(w)
    for _, l in ipairs(b.linhas or {}) do l:SetWidth(w - 8) end
  end
  if barra then barra:SetWidth(w) end
  for _, l in ipairs(linhasDiario) do l:SetWidth(w) end
  local la = math.floor(((painel:GetWidth() or 360) - 16 - 2 * (#ORDEM_ABAS - 1)) / #ORDEM_ABAS)
  for _, nome in ipairs(ORDEM_ABAS) do if abas[nome] then abas[nome]:SetWidth(la) end end
  organizarOpcoes()
end

local function abaAtual() return (db and db.aba) or "quest" end

local function aplicarVisibilidade()
  if not painel then return end
  local corpo = not db.minimizado
  local quest = abaAtual() == "quest"
  local termos = abaAtual() == "termos"
  conteudoQuest:SetShown(corpo and quest)
  conteudoCoach:SetShown(corpo and abaAtual() == "coach")
  conteudoTermos:SetShown(corpo and termos)
  if painel.opcoes then
    painel.opcoes:SetShown(corpo and abaAtual() == "opcoes")
    painel.opcoes.trilho:SetShown(corpo and abaAtual() == "opcoes" and painel.opcoes.trilho.tem and true or false)
  end
  local rota = abaAtual() == "rota"
  cabecaRota:SetShown(corpo and rota)
  rodapeRota:SetShown(corpo and rota)
  for _, b in ipairs(botoesRota) do b:SetShown(corpo and rota and b.ativa) end
  painel.paginaAnt:SetShown(corpo and termos)
  painel.paginaProx:SetShown(corpo and termos)
  for _, l in ipairs(linhasDiario) do l:SetShown(corpo and quest and l.ativa) end
  for _, fs in ipairs({ xpTexto, rodape }) do fs:SetShown(corpo) end
  barra:SetShown(corpo)
  for nomeAba, b in pairs(abas) do
    local aberta = nomeAba == abaAtual()
    b.texto:SetText((aberta and RC.COR or RC.CINZA) .. b.rotulo .. "|r")
    b.fundo:SetColorTexture(aberta and OURO[1] or 1, aberta and OURO[2] or 1, aberta and OURO[3] or 1, aberta and 0.16 or 0.04)
    b.sublinha:SetShown(aberta)
    b:SetShown(corpo)
  end
  if painel.linhaAbas then painel.linhaAbas:SetShown(corpo) end
  if painel.grip then painel.grip:SetShown(corpo and not db.fixo) end
  painel:SetHeight(corpo and (db.h or 340) or 32)
  painel.botaoMin.texto:SetText(db.minimizado and "+" or "-")
end

function RC.trocarAba(nomeAba)
  if not db then return end
  db.aba = nomeAba
  db.minimizado = false
  aplicarVisibilidade()
  RC.atualizarPainel()
end

local function criarPainel()
  db = RafonCompanionDB
  db.ui = db.ui or {}
  db.ui.painel = db.ui.painel or { aberto = true }
  db = db.ui.painel
  if (db.h or 0) < 300 then db.h = 340 end -- 1.46.0: título + abas em cima pedem um pouco mais de altura
  if (db.w or 0) < 360 then db.w = 360 end -- 5 abas + Seta + botões cabem a partir de 360

  painel = CreateFrame("Frame", "RafonPainel", UIParent, BackdropTemplateMixin and "BackdropTemplate" or nil)
  painel:SetSize(db.w or 300, db.h or 300)
  painel:SetPoint(db.ponto or "TOPRIGHT", UIParent, db.pontoRel or "TOPRIGHT", db.x or -220, db.y or -200)
  painel:SetFrameStrata("MEDIUM")
  painel:SetClampedToScreen(true)
  if painel.SetBackdrop then
    -- 1.46.0: borda dourada no estilo das janelas do jogo
    painel:SetBackdrop({ bgFile = "Interface\\Buttons\\WHITE8x8", edgeFile = "Interface\\Tooltips\\UI-Tooltip-Border", edgeSize = 14, insets = { left = 3, right = 3, top = 3, bottom = 3 } })
    painel:SetBackdropColor(FUNDO[1], FUNDO[2], FUNDO[3], 0.94)
    painel:SetBackdropBorderColor(OURO[1], OURO[2], OURO[3], 1)
  end
  painel:SetMovable(true)
  painel:SetResizable(true)
  if painel.SetResizeBounds then painel:SetResizeBounds(360, 160, 700, 900)
  elseif painel.SetMinResize then painel:SetMinResize(360, 160) end
  painel:EnableMouse(true)
  painel:RegisterForDrag("LeftButton")
  painel:SetScript("OnDragStart", function(self) if not db.fixo then self:StartMoving() end end)
  painel:SetScript("OnDragStop", function(self) self:StopMovingOrSizing() salvarPosicao() end)
  painel:SetScript("OnSizeChanged", function() aplicarLarguras() end)

  -- Cabeçalho (1.46.0): faixa com ícone redondo no canto, título e versão; botões à direita
  local faixa = painel:CreateTexture(nil, "BORDER")
  faixa:SetPoint("TOPLEFT", 4, -4)
  faixa:SetPoint("TOPRIGHT", -4, -4)
  faixa:SetHeight(24)
  faixa:SetColorTexture(0.10, 0.14, 0.25, 0.95)
  local icone = RC.vestirIconeRedondo(CreateFrame("Frame", nil, painel), 40)
  icone:SetPoint("TOPLEFT", -13, 13)
  if icone.SetFrameLevel and painel.GetFrameLevel then icone:SetFrameLevel((painel:GetFrameLevel() or 1) + 5) end
  painel.icone = icone
  local titulo = painel:CreateFontString(nil, "OVERLAY", "GameFontNormal")
  titulo:SetPoint("TOPLEFT", 32, -10)
  titulo:SetText("Bússola de Azeroth")
  painel.titulo = titulo
  local versao = painel:CreateFontString(nil, "OVERLAY", "GameFontDisableSmall")
  versao:SetPoint("LEFT", titulo, "RIGHT", 6, -1)
  versao:SetText("v" .. (RC.VERSAO or ""))

  local fechar = CreateFrame("Button", nil, painel, "UIPanelCloseButton")
  fechar:SetSize(26, 26)
  fechar:SetPoint("TOPRIGHT", 1, 1)
  fechar:SetScript("OnClick", function() seguro("fechar painel", RC.alternarPainel, false) end)
  fechar:SetScript("OnEnter", function(self)
    GameTooltip:SetOwner(self, "ANCHOR_TOP")
    GameTooltip:AddLine("Fechar (/rafon ou o botão do minimapa abre de novo)", 1, 1, 1, true)
    GameTooltip:Show()
  end)
  fechar:SetScript("OnLeave", function() GameTooltip:Hide() end)
  painel.botaoFechar = fechar
  painel.botaoMin = botaoTexto(painel, "-", 18, function()
    db.minimizado = not db.minimizado
    aplicarVisibilidade()
  end, "Minimizar / expandir")
  painel.botaoMin:SetPoint("RIGHT", fechar, "LEFT", 0, 0)
  painel.botaoFixar = botaoTexto(painel, db.fixo and "Fixo" or "Solto", 34, function()
    db.fixo = not db.fixo
    painel.botaoFixar.texto:SetText(db.fixo and "Fixo" or "Solto")
    aplicarVisibilidade()
  end, "Fixar no lugar (não arrasta nem muda de tamanho)")
  painel.botaoFixar:SetPoint("RIGHT", painel.botaoMin, "LEFT", -2, 0)

  -- Caixinha: liga/desliga a seta que guia até o alvo
  local caixa = CreateFrame("CheckButton", nil, painel, "UICheckButtonTemplate")
  caixa:SetSize(20, 20)
  local rotuloCaixa = caixa:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
  rotuloCaixa:SetPoint("RIGHT", painel.botaoFixar, "LEFT", -4, 0)
  rotuloCaixa:SetText("Seta")
  caixa:SetPoint("RIGHT", rotuloCaixa, "LEFT", 0, -1)
  caixa:SetScript("OnClick", function(self)
    if RC.mostrarSeta then seguro("caixa seta", RC.mostrarSeta, self:GetChecked() and true or false) end
  end)
  caixa:SetScript("OnEnter", function(self)
    GameTooltip:SetOwner(self, "ANCHOR_TOP")
    GameTooltip:AddLine("Mostrar a seta que guia até a quest, com a distância", 1, 1, 1, true)
    GameTooltip:Show()
  end)
  caixa:SetScript("OnLeave", function() GameTooltip:Hide() end)
  painel.caixaSeta = caixa

  -- Abas: largura igual, a aberta fica dourada com um traço embaixo
  abas.quest = criarAba("quest", "Quest", "A quest do momento: o que fazer e como")
  abas.rota = criarAba("rota", "Rota", "Rota do dia: paradas na ordem certa (pegar, fazer, entregar) para andar menos")
  abas.coach = criarAba("coach", "Coach", "O que fazer agora para evoluir melhor")
  abas.termos = criarAba("termos", "Termos", "O que significa Vigor, Intelecto, Espírito, crítico, aggro...")
  abas.opcoes = criarAba("opcoes", "Opções", "Ligar e desligar cada ajuda do addon, e atalhos")
  for i, nome in ipairs(ORDEM_ABAS) do
    if i == 1 then abas[nome]:SetPoint("TOPLEFT", 8, -31)
    else abas[nome]:SetPoint("LEFT", abas[ORDEM_ABAS[i - 1]], "RIGHT", 2, 0) end
  end

  local linha = painel:CreateTexture(nil, "ARTWORK")
  linha:SetColorTexture(OURO[1], OURO[2], OURO[3], 0.35)
  linha:SetHeight(1)
  linha:SetPoint("TOPLEFT", 6, -54)
  linha:SetPoint("TOPRIGHT", -6, -54)
  painel.linhaAbas = linha

  -- Rodapé fixo (as duas abas): XP + sessão
  rodape = painel:CreateFontString(nil, "OVERLAY", "GameFontDisableSmall")
  rodape:SetPoint("BOTTOMLEFT", 10, 6)
  rodape:SetJustifyH("LEFT")
  xpTexto = painel:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  xpTexto:SetPoint("BOTTOMLEFT", rodape, "TOPLEFT", 0, 3)
  xpTexto:SetJustifyH("LEFT")
  barra = CreateFrame("StatusBar", nil, painel)
  barra:SetPoint("BOTTOMLEFT", xpTexto, "TOPLEFT", 0, 3)
  barra:SetSize(200, 6)
  barra:SetStatusBarTexture("Interface\\TargetingFrame\\UI-StatusBar")
  barra:SetStatusBarColor(0.63, 0.48, 0.88)
  barra:SetMinMaxValues(0, 1)
  local linhaRodape = painel:CreateTexture(nil, "ARTWORK")
  linhaRodape:SetColorTexture(OURO[1], OURO[2], OURO[3], 0.25)
  linhaRodape:SetHeight(1)
  linhaRodape:SetPoint("BOTTOMLEFT", barra, "TOPLEFT", -4, 5)
  linhaRodape:SetPoint("BOTTOMRIGHT", painel, "BOTTOMRIGHT", -6, 0)
  local fundoBarra = barra:CreateTexture(nil, "BACKGROUND")
  fundoBarra:SetAllPoints()
  fundoBarra:SetColorTexture(0.1, 0.15, 0.29, 1)

  -- Aba Quest: um bloco de texto com seções + lista clicável do diário
  conteudoQuest = painel:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  conteudoQuest:SetPoint("TOPLEFT", 10, TOPO_CONTEUDO)
  conteudoQuest:SetJustifyH("LEFT")
  conteudoQuest:SetJustifyV("TOP")
  if conteudoQuest.SetSpacing then conteudoQuest:SetSpacing(2) end

  local anterior = conteudoQuest
  for i = 1, 6 do
    local l = CreateFrame("Button", nil, painel)
    l:SetHeight(14)
    l:SetPoint("TOPLEFT", anterior, "BOTTOMLEFT", 0, i == 1 and -4 or -1)
    local fs = l:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
    fs:SetAllPoints()
    fs:SetJustifyH("LEFT")
    l.texto = fs
    l:SetScript("OnClick", function(self)
      if self.questId and RC.definirAlvo then seguro("alvo", RC.definirAlvo, self.questId) end
    end)
    l:SetScript("OnEnter", function() fs:SetTextColor(1, 0.82, 0.3) end)
    l:SetScript("OnLeave", function() fs:SetTextColor(1, 1, 1) end)
    linhasDiario[i] = l
    anterior = l
  end

  -- Aba Coach: lista "Agora faça"
  conteudoCoach = painel:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  conteudoCoach:SetPoint("TOPLEFT", 10, TOPO_CONTEUDO)
  conteudoCoach:SetJustifyH("LEFT")
  conteudoCoach:SetJustifyV("TOP")
  if conteudoCoach.SetSpacing then conteudoCoach:SetSpacing(2) end

  -- Aba Termos: glossário em páginas (< > ou rodinha do mouse)
  conteudoTermos = painel:CreateFontString(nil, "OVERLAY", "GameFontHighlight") -- letra maior que as outras abas
  conteudoTermos:SetPoint("TOPLEFT", 10, TOPO_CONTEUDO)
  conteudoTermos:SetJustifyH("LEFT")
  conteudoTermos:SetJustifyV("TOP")
  if conteudoTermos.SetSpacing then conteudoTermos:SetSpacing(3) end
  painel.paginaProx = botaoTexto(painel, ">", 16, function() RC.paginaTermos(1) end, "Próxima página")
  painel.paginaProx:SetPoint("TOPRIGHT", -8, TOPO_CONTEUDO + 3)
  painel.paginaAnt = botaoTexto(painel, "<", 16, function() RC.paginaTermos(-1) end, "Página anterior")
  painel.paginaAnt:SetPoint("RIGHT", painel.paginaProx, "LEFT", -2, 0)
  -- Aba Rota: resumo + paradas clicáveis (clique = a seta vai para ela) + o que não tem marca no mapa
  cabecaRota = painel:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  cabecaRota:SetPoint("TOPLEFT", 10, TOPO_CONTEUDO)
  cabecaRota:SetJustifyH("LEFT")
  cabecaRota:SetJustifyV("TOP")
  if cabecaRota.SetSpacing then cabecaRota:SetSpacing(2) end
  local antes = cabecaRota
  for i = 1, MAX_PARADAS do
    local b = CreateFrame("Button", nil, painel)
    b:SetHeight(28)
    b:SetPoint("TOPLEFT", antes, "BOTTOMLEFT", 0, i == 1 and -9 or -8)
    local fs = b:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
    fs:SetPoint("TOPLEFT", 4, 0)
    fs:SetJustifyH("LEFT")
    fs:SetJustifyV("TOP")
    if fs.SetSpacing then fs:SetSpacing(1) end
    fs:Hide() -- guarda o texto inteiro; na tela vão as linhas (uma por ação), cada uma cortada com "..."
    b.texto = fs
    b.linhas = {}
    local cartao = b:CreateTexture(nil, "BACKGROUND")
    cartao:SetPoint("TOPLEFT", -4, 3)
    cartao:SetPoint("BOTTOMRIGHT", 2, -3)
    cartao:SetColorTexture(0.09, 0.14, 0.27, 0.85)
    b.cartao = cartao
    local faixa = b:CreateTexture(nil, "BORDER")
    faixa:SetPoint("TOPLEFT", cartao, "TOPLEFT")
    faixa:SetPoint("BOTTOMLEFT", cartao, "BOTTOMLEFT")
    faixa:SetWidth(2)
    faixa:SetColorTexture(OURO[1], OURO[2], OURO[3], 0.9)
    b.faixa = faixa
    local luz = b:CreateTexture(nil, "BORDER")
    luz:SetAllPoints(cartao)
    luz:SetColorTexture(OURO[1], OURO[2], OURO[3], 0.12)
    luz:Hide()
    b.luz = luz
    b.indice = i
    b:SetScript("OnClick", function(self) if RC.irParaParada then seguro("parada", RC.irParaParada, self.indice) end end)
    b:SetScript("OnEnter", function(self)
      self.luz:Show()
      GameTooltip:SetOwner(self, "ANCHOR_LEFT")
      for _, linha in ipairs(self.completo or {}) do GameTooltip:AddLine(linha, 1, 1, 1, true) end
      GameTooltip:AddLine("Clique: a seta vai para esta parada", 0.66, 0.69, 0.78)
      GameTooltip:Show()
    end)
    b:SetScript("OnLeave", function(self) self.luz:Hide() GameTooltip:Hide() end)
    botoesRota[i] = b
    antes = b
  end
  rodapeRota = painel:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  rodapeRota:SetPoint("TOPLEFT", antes, "BOTTOMLEFT", 0, -10)
  rodapeRota:SetJustifyH("LEFT")
  rodapeRota:SetJustifyV("TOP")
  if rodapeRota.SetSpacing then rodapeRota:SetSpacing(2) end

  -- Aba Opções (1.46.0): caixas por assunto, cada opção com uma linha explicando; rola com a rodinha.
  -- opcoes.caixas[i] é a caixinha de RC.OPCOES[i].
  local opcoes = CreateFrame("ScrollFrame", nil, painel)
  opcoes:SetPoint("TOPLEFT", 10, TOPO_CONTEUDO + 2)
  opcoes:SetPoint("BOTTOMRIGHT", -16, 50)
  if opcoes.SetClipsChildren then opcoes:SetClipsChildren(true) end
  local lista = CreateFrame("Frame", nil, opcoes)
  lista:SetSize(320, 10)
  opcoes:SetScrollChild(lista)
  opcoes.lista = lista
  if opcoes.EnableMouseWheel then opcoes:EnableMouseWheel(true) end
  opcoes:SetScript("OnMouseWheel", function(_, delta) rolarOpcoes(delta > 0 and -48 or 48) end)
  local function caixaDeGrupo(textoTitulo)
    local tit = lista:CreateFontString(nil, "OVERLAY", "GameFontNormal")
    tit:SetText(textoTitulo)
    local cx = CreateFrame("Frame", nil, lista, BackdropTemplateMixin and "BackdropTemplate" or nil)
    if cx.SetBackdrop then
      cx:SetBackdrop({ bgFile = "Interface\\Buttons\\WHITE8x8", edgeFile = "Interface\\Tooltips\\UI-Tooltip-Border", edgeSize = 12, insets = { left = 3, right = 3, top = 3, bottom = 3 } })
      cx:SetBackdropColor(0.08, 0.12, 0.22, 0.85)
      cx:SetBackdropBorderColor(OURO[1], OURO[2], OURO[3], 0.45)
    end
    return tit, cx
  end
  opcoes.caixas, opcoes.grupos = {}, {}
  local porId = {}
  for _, g in ipairs(RC.GRUPOS_OPCOES or {}) do
    local tit, cx = caixaDeGrupo(g.titulo)
    local grupo = { id = g.id, titulo = tit, caixa = cx, itens = {} }
    opcoes.grupos[#opcoes.grupos + 1] = grupo
    porId[g.id] = grupo
  end
  for i, o in ipairs(RC.OPCOES) do
    local grupo = porId[o.grupo or ""]
    if not grupo then -- opção sem grupo: vai para "Outras"
      if not porId.outras then
        local tit, cx = caixaDeGrupo("Outras")
        porId.outras = { id = "outras", titulo = tit, caixa = cx, itens = {} }
        opcoes.grupos[#opcoes.grupos + 1] = porId.outras
      end
      grupo = porId.outras
    end
    local c = CreateFrame("CheckButton", nil, lista, "UICheckButtonTemplate")
    c:SetSize(22, 22)
    if c.SetFrameLevel and grupo.caixa.GetFrameLevel then c:SetFrameLevel((grupo.caixa:GetFrameLevel() or 1) + 2) end
    local rot = c:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
    rot:SetPoint("TOPLEFT", c, "TOPRIGHT", 2, -2)
    rot:SetJustifyH("LEFT")
    if rot.SetWordWrap then rot:SetWordWrap(false) end
    rot:SetText(o.rotulo)
    local d = c:CreateFontString(nil, "OVERLAY", "GameFontDisableSmall")
    d:SetPoint("TOPLEFT", rot, "BOTTOMLEFT", 0, -2)
    d:SetJustifyH("LEFT")
    if d.SetWordWrap then d:SetWordWrap(false) end
    d:SetText(o.dica or "")
    c.rotulo, c.dica, c.chave, c.textoDica = rot, d, o.chave, o.dica
    c:SetScript("OnClick", function(self) RC.definirOpcao(self.chave, self:GetChecked() and true or false) RC.atualizarPainel() end)
    c:SetScript("OnEnter", function(self)
      if not self.textoDica then return end
      GameTooltip:SetOwner(self, "ANCHOR_RIGHT")
      GameTooltip:AddLine(o.rotulo, OURO[1], OURO[2], OURO[3])
      GameTooltip:AddLine(self.textoDica, 1, 1, 1, true)
      GameTooltip:Show()
    end)
    c:SetScript("OnLeave", function() GameTooltip:Hide() end)
    opcoes.caixas[i] = c
    grupo.itens[#grupo.itens + 1] = c
  end
  -- Atalhos: o mesmo que digitar o comando (clique faz; botão direito desfaz)
  local titA, cxA = caixaDeGrupo("Atalhos")
  local atalhos = { titulo = titA, caixa = cxA, botoes = {} }
  for _, a in ipairs({
    { "Arrumar barra", "barra", "Organiza as 3 barras de baixo (/rafon barra)" },
    { "Criar macros", "macros", "Cria os macros e põe nas barras 4, 5, 7 e 8 (/rafon macros)" },
    { "Consumíveis", "consumiveis", "Poções, elixires, pergaminhos e bandagem na barra 6 (/rafon consumiveis)" },
    { "Visual pro", "visual", "Mostra o layout da tela para importar no Modo de Edição (/rafon visual)", true },
  }) do
    local b = CreateFrame("Button", nil, lista, "UIPanelButtonTemplate")
    if b.SetFrameLevel and cxA.GetFrameLevel then b:SetFrameLevel((cxA:GetFrameLevel() or 1) + 2) end
    b:SetText(a[1])
    b.comando, b.semDesfazer = a[2], a[4] or false
    if b.RegisterForClicks then b:RegisterForClicks("LeftButtonUp", "RightButtonUp") end
    b:SetScript("OnClick", function(self, botao)
      local cmd = self.comando
      if botao == "RightButton" then
        if self.semDesfazer then return end
        cmd = cmd .. " desfazer"
      end
      SlashCmdList.RAFONCOMPANION(cmd)
    end)
    b:SetScript("OnEnter", function(self)
      GameTooltip:SetOwner(self, "ANCHOR_TOP")
      GameTooltip:AddLine(a[1], OURO[1], OURO[2], OURO[3])
      GameTooltip:AddLine(a[3], 1, 1, 1, true)
      GameTooltip:AddLine(self.semDesfazer and "Clique: mostra o texto" or "Clique: faz. Botão direito: desfaz.", 0.66, 0.69, 0.78)
      GameTooltip:Show()
    end)
    b:SetScript("OnLeave", function() GameTooltip:Hide() end)
    atalhos.botoes[#atalhos.botoes + 1] = b
  end
  atalhos.nota = lista:CreateFontString(nil, "OVERLAY", "GameFontDisableSmall")
  atalhos.nota:SetText("Clique: faz. Botão direito: desfaz. Fora de combate.")
  opcoes.atalhos = atalhos
  -- trilho da rolagem (aparece quando a lista não cabe)
  local trilho = CreateFrame("Frame", nil, painel)
  trilho:SetPoint("TOPLEFT", opcoes, "TOPRIGHT", 4, 0)
  trilho:SetPoint("BOTTOMLEFT", opcoes, "BOTTOMRIGHT", 4, 0)
  trilho:SetWidth(4)
  local fundoTrilho = trilho:CreateTexture(nil, "BACKGROUND")
  fundoTrilho:SetAllPoints()
  fundoTrilho:SetColorTexture(1, 1, 1, 0.06)
  local pegador = trilho:CreateTexture(nil, "ARTWORK")
  pegador:SetWidth(4)
  pegador:SetColorTexture(OURO[1], OURO[2], OURO[3], 0.7)
  pegador:SetPoint("TOP")
  trilho.pegador = pegador
  opcoes.trilho = trilho
  painel.opcoes = opcoes

  if painel.EnableMouseWheel then painel:EnableMouseWheel(true) end
  painel:SetScript("OnMouseWheel", function(_, delta)
    if abaAtual() == "termos" then seguro("rodinha termos", RC.paginaTermos, delta > 0 and -1 or 1) end
    if abaAtual() == "opcoes" then rolarOpcoes(delta > 0 and -48 or 48) end
  end)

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

  RC.painel = { quadro = painel, quest = conteudoQuest, coach = conteudoCoach, termos = conteudoTermos, xp = xpTexto, rodape = rodape, linhas = linhasDiario, rotaCabeca = cabecaRota, rotaParadas = botoesRota, rotaRodape = rodapeRota }
  aplicarLarguras()
  aplicarVisibilidade()
  painel:SetShown(db.aberto ~= false)
end

-- Dificuldade de 1 a 10 para o seu nível (mesma conta do app, src/logica/quests.ts):
-- mesmo nível = 5; cada nível acima +1, abaixo -1; masmorra +2.
function RC.dificuldade(q)
  local nivel = UnitLevel("player") or 1
  local d = math.floor(5 + ((q.nv or nivel) - nivel) + (q.t == "masmorra" and 2 or 0) + 0.5)
  if d < 1 then d = 1 elseif d > 10 then d = 10 end
  if d <= 2 then return d, "muito fácil", "|cff5fd07a" end
  if d <= 4 then return d, "fácil", "|cffb5d86a" end
  if d <= 6 then return d, "média", "|cfff2d04b" end
  if d <= 8 then return d, "difícil", "|cfff39a4a" end
  return d, "muito difícil", "|cffef6b6b"
end

-- ---------- Conteúdo da aba Quest ----------
--- " - 230 jardas" até um lugar (vazio se não der para calcular)
local function distanciaTexto(l)
  if not l or not RC.direcaoPara then return "" end
  local dist, _, motivo = RC.direcaoPara(l)
  if motivo == "outro continente" then return RC.CINZA .. " - em outro continente|r" end
  if not dist then return "" end
  if dist <= 8 then return RC.VERDE .. " - você chegou!|r" end
  return RC.COR .. " - " .. RC.num(dist) .. " jardas|r"
end

local function textoQuest(passo)
  if not RafonCompanionDados then
    return RC.VERMELHO .. "Dados do app não carregados|r\nNo app: Config > Instalar addon. Depois reabra o jogo."
  end
  if not passo then
    return RC.VERDE .. "Trecho do roteiro concluído!|r\nPeça ao app para montar o próximo trecho."
  end
  local q = passo.q
  local b = {}
  b[#b + 1] = string.format("%s%s|r %s[%d]|r%s", "|cfff8e7b0", q.n, RC.CINZA, q.nv or 0, q.v == false and (" " .. RC.VERMELHO .. "(!)|r") or "")
  b[#b + 1] = q.p and (RC.COR .. "* ROTA PRINCIPAL" .. (q.r and (" - passo " .. q.r) or "") .. "|r") or (RC.CINZA .. "secundária (opcional)|r")
  local dif, nomeDif, corDif = RC.dificuldade(q)
  b[#b + 1] = corDif .. "Dificuldade " .. dif .. "/10 (" .. nomeDif .. ")|r"
  if passo.acao == "entregar" then
    b[#b + 1] = RC.VERDE .. "PRONTA|r - entregar para " .. (q.rc and q.rc.n or "?") .. RC.CINZA .. " (" .. coords(q.rc) .. ")|r" .. distanciaTexto(q.rc)
  elseif passo.acao == "pegar" then
    b[#b + 1] = RC.AZUL .. "PEGAR|r com " .. (q.da and q.da.n or "?") .. RC.CINZA .. " (" .. coords(q.da) .. ")|r" .. distanciaTexto(q.da)
  else
    local obj = RC.posicaoDoObjetivo and RC.posicaoDoObjetivo(passo.id)
    b[#b + 1] = RC.COR .. "FAZENDO|r" .. (obj and (RC.CINZA .. " - área do objetivo|r" .. distanciaTexto(obj)) or "")
  end

  if passo.diario and #(passo.diario.objetivos or {}) > 0 then
    b[#b + 1] = " "
    b[#b + 1] = TITULO("OBJETIVOS")
    for _, o in ipairs(passo.diario.objetivos) do
      local a, t = RC.contagemObjetivo(o)
      local texto = o.texto:gsub("^%s*%d+%s*/%s*%d+%s*", ""):gsub(":%s*%d+%s*/%s*%d+%s*$", "")
      if o.feito then
        b[#b + 1] = RC.VERDE .. "[ok] " .. texto .. "|r"
      else
        b[#b + 1] = (a and t and string.format("[%d/%d] ", a, t) or "- ") .. texto
      end
    end
  end

  if q.qf then
    b[#b + 1] = " "
    b[#b + 1] = TITULO("COMO FAZER")
    b[#b + 1] = q.qf
  end
  if q.cu then
    b[#b + 1] = " "
    b[#b + 1] = RC.VERMELHO .. "CUIDADO|r - " .. q.cu
  end
  -- O que a quest dá ao concluir
  local ganhos = {}
  if q.xp then ganhos[#ganhos + 1] = "|cffc9a6ff+" .. RC.num(q.xp) .. " XP|r" end
  if q.din then ganhos[#ganhos + 1] = "|cfff0d48a" .. q.din .. "|r" end
  if #ganhos > 0 or #(q.rw or {}) > 0 then
    b[#b + 1] = " "
    b[#b + 1] = TITULO("RECOMPENSA") .. (#ganhos > 0 and ("  " .. table.concat(ganhos, "  ")) or "")
    if #(q.rw or {}) > 0 then
      if q.esc and #q.rw > 1 then b[#b + 1] = RC.CINZA .. "Escolha 1:|r" end
      for _, it in ipairs(q.rw) do
        local boa = it.b and not RC.outraClasse -- "boa p/ você" foi avaliado para Sacerdote
        b[#b + 1] = (boa and (RC.VERDE .. "+ ") or "- ") .. it.n .. "|r" .. RC.CINZA .. " (" .. (it.t or "?") .. ")|r" .. (boa and (RC.VERDE .. "  boa p/ você|r") or "")
      end
    end
  end
  -- 7. Quests juntas: outras quests liberadas pertinho, para fazer na mesma viagem
  if RC.opcao("juntas") then
    local perto = RC.questsPerto(passo)
    if #perto > 0 then
      b[#b + 1] = " "
      b[#b + 1] = TITULO("JUNTO NA ÁREA") .. RC.CINZA .. "  (aproveite a viagem)|r"
      for _, p in ipairs(perto) do
        b[#b + 1] = "- " .. p.q.n .. RC.CINZA .. " [" .. (p.q.nv or "?") .. "] " .. p.acao .. "|r"
      end
    end
  end
  -- 12. Dupla: quests em comum com quem está no grupo e usa o addon
  local dupla = RC.textoDupla and RC.textoDupla()
  if dupla then
    b[#b + 1] = " "
    b[#b + 1] = TITULO("DUPLA")
    for _, l in ipairs(dupla) do b[#b + 1] = l end
  end
  b[#b + 1] = " "
  b[#b + 1] = TITULO("NO DIÁRIO") .. RC.CINZA .. "  (clique = seta)|r"
  return table.concat(b, "\n")
end

--- Até 2 quests do roteiro perto do passo atual (mesmo mapa, até ~12% do mapa de distância)
function RC.questsPerto(passo)
  local r = {}
  if not (passo and RafonCompanionDados) then return r end
  local q = passo.q
  local ref = (passo.acao == "entregar" and q.rc) or (passo.acao == "fazer" and RC.posicaoDoObjetivo and RC.posicaoDoObjetivo(passo.id)) or q.da
  if not (ref and ref.m and ref.x and ref.y) then return r end
  local nivel = UnitLevel("player") or 1
  local feitas = RC.concluidas()
  local noDiario = {}
  for _, e in ipairs(RC.roteiroNoDiario()) do noDiario[e.id] = e end
  local lista = {}
  for id, outra in pairs(RafonCompanionDados.quests) do
    if id ~= passo.id and not feitas[id] and (outra.min or 1) <= nivel and (outra.nv or 1) > nivel - 6 then
      local liberada = true
      for _, pre in ipairs(outra.pre or {}) do
        if questDoRoteiro(pre) and not feitas[pre] then liberada = false break end
      end
      local e = noDiario[id]
      local l = e and (e.diario.completa and outra.rc or outra.da) or outra.da
      if liberada and l and l.m == ref.m and l.x and l.y then
        local d = math.sqrt((l.x - ref.x) ^ 2 + (l.y - ref.y) ^ 2)
        if d <= 12 then
          lista[#lista + 1] = { id = id, q = outra, d = d, acao = e and (e.diario.completa and "entregar" or "no diário") or "pegar" }
        end
      end
    end
  end
  table.sort(lista, function(a, b) return a.d < b.d end)
  for i = 1, math.min(2, #lista) do r[i] = lista[i] end
  return r
end

-- ---------- Conteúdo da aba Coach ----------
local function textoCoach()
  local acoes = RC.acoesAgora and RC.acoesAgora() or {}
  local b = { TITULO("AGORA FAÇA") }
  if #acoes == 0 then
    b[#b + 1] = RC.VERDE .. "Tudo em dia! Siga a aba Quest.|r"
  else
    for i, a in ipairs(acoes) do
      if i > 7 then break end
      b[#b + 1] = string.format("%s%d.|r %s", RC.COR, i, a.texto)
      if a.quando then b[#b + 1] = "    " .. RC.CINZA .. a.quando .. "|r" end
    end
  end
  return table.concat(b, "\n")
end

-- ---------- Conteúdo da aba Termos (glossário) ----------
-- Explicações gerais do jogo, em PT-BR simples. Uma página por assunto.
-- Entrada: { nome, texto } ou, com ícone do jogo (o WoW não mostra emoji), { nome, texto, icone = "...", nota = 0..3 }.
-- nota = estrelas para Sacerdote, na mesma ordem da nota das peças (Tooltips.lua: Int = Esp > Vig > Armadura).
-- { secao = "TÍTULO" } abre um bloco dentro da página.
local TERMOS = {
  { "ATRIBUTOS PARA SACERDOTE", {
    { "Intelecto (Int)", "mais mana e mais crítico nas magias.", icone = "Spell_Holy_MagicalSentry", nota = 3 },
    { "Espírito (Esp)", "recupera mana e vida mais rápido. A mana, só depois de 5 s sem lançar magia.", icone = "Spell_Holy_DivineSpirit", nota = 3 },
    { "Vigor (Vig)", "mais vida. Ajuda muito jogando sozinho.", icone = "Spell_Holy_WordFortitude", nota = 2 },
    { "Armadura", "menos dano físico recebido. Já vem na peça.", icone = "Spell_Holy_DevotionAura", nota = 1 },
    { "Agilidade (Agi)", "crítico físico e esquiva. Quase não serve.", icone = "Spell_Holy_BlessingOfAgility", nota = 0 },
    { "Força (For)", "dano corpo a corpo.", icone = "Spell_Nature_Strength", nota = 0 },
    { secao = "BÔNUS NAS PEÇAS" },
    { "Dano e cura com magias", "soma no dano e na cura de todas as magias.", icone = "Spell_Holy_HolyBolt", nota = 3 },
    { "Mana a cada 5 s", "recupera mana até lançando magia.", icone = "INV_Drink_07", nota = 2 },
    { "Crítico com magias", "mais chance de a magia sair 50% mais forte.", icone = "Spell_Holy_SearingLight", nota = 2 },
  }, "Prioridade: Int = Esp > Vig > Armadura.\nNúmero verde ao comparar peças = o que você ganha trocando." },
  { "COMBATE E DEFESA", {
    { "Crítico", "golpe ou magia com efeito maior (magia: +50%)." },
    { "Aceleração", "lança magias e ataca mais rápido." },
    { "Dano mágico / Cura", "somam no dano e na cura das magias." },
    { "Poder de ataque", "dano físico. Ignore." },
    { "Longo alcance", "dano de cada tiro da varinha." },
    { "Armadura", "menos dano físico recebido." },
    { "Defesa / Esquiva", "menos golpes acertam você. Sobe sozinha." },
    { "Resistências", "menos dano de magia daquele tipo. Só importa no 60." },
  } },
  { "ITENS", {
    { "Cor do nome", "cinza = lixo (venda), branco = comum, verde = bom, azul = raro, roxo = épico." },
    { "Pano", "a armadura do Sacerdote e do Bruxo." },
    { "Cajado", "arma de 2 mãos (a mão secundária fica vazia)." },
    { "Mão secundária", "orbe ou livro 'segurado'. Só dá atributos. Use com arma de 1 mão." },
    { "Varinha", "ataque de longe sem gastar mana." },
    { "Item de missão", "nunca venda: a quest trava." },
    { "Vinculado", "fica preso a você: não dá para vender a outro jogador." },
  } },
  { "GÍRIAS DE LUTA", {
    { "Mob", "inimigo comum." },
    { "Aggro", "quem o mob está atacando." },
    { "Pull", "puxar o mob para lutar (de preferência um por vez)." },
    { "DoT", "dano que cai aos poucos (ex.: Palavra Sombria: Dor)." },
    { "HoT", "cura que cai aos poucos (ex.: Renovar)." },
    { "Buff / Debuff", "efeito bom / efeito ruim em alguém." },
    { "CC", "controlar o inimigo (ex.: Grito Psíquico)." },
  } },
  { "GRUPO E XP", {
    { "Tank / Healer / DPS", "quem apanha / quem cura / quem causa dano." },
    { "Descansado", "XP em dobro nos mobs. Enche quando você sai do jogo numa estalagem ou cidade." },
    { "Respawn", "o mob volta a aparecer depois de um tempo." },
    { "Quest / mob cinza", "bem abaixo do seu nível: quase não dá XP." },
    { "Pedra de Regresso", "leva você para a estalagem onde 'vinculou'." },
  } },
}

local function paginaAtual()
  local p = (db and db.paginaTermos) or 1
  if p < 1 or p > #TERMOS then p = 1 end
  return p
end

function RC.paginaTermos(passo)
  if not db then return end
  db.paginaTermos = (paginaAtual() - 1 + passo) % #TERMOS + 1
  if conteudoTermos then conteudoTermos:SetText(RC.textoTermos()) end
end

-- Estrelinha amarela de marcar alvo (ícone do jogo). Nota 0 = "não serve" em cinza.
local function estrelas(n)
  if not n then return "" end
  if n <= 0 then return "  " .. RC.CINZA .. "- não serve|r" end
  return "  " .. string.rep("|TInterface\\TargetingFrame\\UI-RaidTargetingIcon_1:14:14|t", n)
end

function RC.textoTermos()
  local p = paginaAtual()
  local pg = TERMOS[p]
  local b = { TITULO(pg[1]) .. "  " .. RC.CINZA .. "(" .. p .. "/" .. #TERMOS .. ")|r" }
  for _, t in ipairs(pg[2]) do
    b[#b + 1] = "" -- linha em branco entre os termos
    if t.secao then
      b[#b + 1] = TITULO(t.secao)
    elseif t.icone then
      b[#b + 1] = "|TInterface\\Icons\\" .. t.icone .. ":16:16|t |cfff8e7b0" .. t[1] .. "|r" .. estrelas(t.nota)
      b[#b + 1] = "      " .. t[2]
    else
      b[#b + 1] = "|cfff8e7b0" .. t[1] .. ":|r " .. t[2]
    end
  end
  if pg[3] then
    b[#b + 1] = ""
    b[#b + 1] = RC.VERDE .. pg[3] .. "|r"
  end
  return table.concat(b, "\n")
end

-- ---------- Conteúdo da aba Rota ----------
local ICONE_ACAO = {
  pegar = "|TInterface\\GossipFrame\\AvailableQuestIcon:12:12|t",
  entregar = "|TInterface\\GossipFrame\\ActiveQuestIcon:12:12|t",
  fazer = "|TInterface\\CURSOR\\Attack:12:12|t",
}
local VERBO = { pegar = "Pegar", entregar = "Entregar", fazer = "Fazer" }

local XP_COR = "|cffc9a6ff"
local function curto(t, max)
  t = t or ""
  if #t <= max then return t end
  local corte = t:sub(1, max):match("^(.*)%s") or t:sub(1, max)
  return corte .. "..."
end

-- Etiqueta grande do "Vale a pena?" (ícone de 16 px + palavra em maiúsculas, colorida)
local PALAVRA_SELO = { vale = "VALE", depois = "DEPOIS", pular = "PULAR" }
local ICONE_PULAR = "|TInterface\\RaidFrame\\ReadyCheck-NotReady:16:16:0:0:64:64:0:64:0:64:168:176:198|t"
function RC.etiquetaSelo(id)
  local v = RC.opcao("valeAPena") and RC.valeAPena and RC.valeAPena(id)
  local s = v and v.selo and RC.SELOS[v.selo]
  if not s then return "", nil end
  local icone = s.icone and ("|T" .. s.icone .. ":16:16|t") or ICONE_PULAR
  return icone .. " " .. s.cor .. PALAVRA_SELO[v.selo] .. "|r  ", v.selo
end

--- Uma ação da rota com o plano completo: o que fazer, onde entregar e quanto XP rende
local function linhaAcao(a)
  local xp = a.q.xp and (XP_COR .. "  +" .. RC.num(a.q.xp) .. " XP|r") or ""
  local linhas = {}
  if a.tipo == "pegar" then
    local depois = a.depois and (RC.CINZA .. " (após entregar)|r") or ""
    local selo = RC.etiquetaSelo(a.id)
    linhas[1] = "   " .. selo .. ICONE_ACAO.pegar .. " Pegar: " .. a.q.n .. RC.CINZA .. " [" .. (a.q.nv or "?") .. "]|r" .. xp .. depois
    if a.q.ob and a.q.ob ~= "" then linhas[#linhas + 1] = "        " .. RC.CINZA .. "Faça: " .. curto(a.q.ob, 120) .. "|r" end
    if a.q.rc and a.q.rc.n and a.q.rc.n ~= (a.q.da and a.q.da.n) then
      linhas[#linhas + 1] = "        " .. RC.CINZA .. "Entregue: " .. a.q.rc.n .. (a.q.rc.zn and a.q.rc.zn ~= "" and (" (" .. a.q.rc.zn .. ")") or "") .. "|r"
    elseif a.q.rc and a.q.rc.n then
      linhas[#linhas + 1] = "        " .. RC.CINZA .. "Entregue aqui mesmo, no mesmo NPC|r"
    end
  elseif a.tipo == "fazer" then
    local prog = a.diario and (RC.CINZA .. "  " .. RC.progressoTexto(a.diario) .. "|r") or ""
    linhas[1] = "   " .. ICONE_ACAO.fazer .. " Fazer: " .. a.q.n .. prog
    if a.q.qf and a.q.qf ~= "" then linhas[#linhas + 1] = "        " .. RC.CINZA .. curto(a.q.qf, 120) .. "|r" end
    if a.q.rc and a.q.rc.n then linhas[#linhas + 1] = "        " .. RC.CINZA .. "Depois entregue para " .. a.q.rc.n .. "|r" .. xp end
  else
    linhas[1] = "   " .. ICONE_ACAO.entregar .. " Entregar: " .. a.q.n .. xp
  end
  return table.concat(linhas, "\n")
end

--- Textos da aba Rota: cabeçalho, uma string por parada e o rodapé
function RC.textosRota()
  local r = RC.rota and RC.rota() or { paradas = {}, semLocal = {}, xp = 0, xpDesconhecido = 0, dificeis = 0 }
  local cab = { TITULO("ROTA DO DIA") .. RC.CINZA .. "  (" .. #r.paradas .. (#r.paradas == 1 and " parada)" or " paradas)") .. "|r" }
  if not RC.opcao("rota") then
    cab[#cab + 1] = RC.CINZA .. "A rota está desligada. Ligue na aba Opções (Rota do dia).|r"
    return table.concat(cab, "\n"), {}, ""
  end
  if #r.paradas == 0 and #r.semLocal == 0 then
    cab[#cab + 1] = "Nenhuma quest do mapa do app por aqui agora."
    cab[#cab + 1] = RC.CINZA .. "Zona nova? Mande prints das quests de lá para o app aprender (ex.: Pantanal).|r"
    return table.concat(cab, "\n"), {}, ""
  end
  local falta = (UnitXPMax("player") or 0) - (UnitXP("player") or 0)
  local nivel = UnitLevel("player") or 1
  local xpLinha = "Se fizer tudo: " .. RC.COR .. "+" .. RC.num(r.xp) .. " XP|r"
  if r.xpDesconhecido > 0 then xpLinha = xpLinha .. RC.CINZA .. " (+" .. r.xpDesconhecido .. " sem XP conhecido)|r" end
  local ritmo = RC.ritmoXp and RC.ritmoXp()
  if ritmo and ritmo.xph > 0 and r.xp > 0 then
    local min = math.max(5, math.floor(r.xp / ritmo.xph * 60 / 5 + 0.5) * 5)
    xpLinha = xpLinha .. RC.CINZA .. "  -  rota de ~" .. (min >= 60 and (math.floor(min / 60) .. " h " .. (min % 60 > 0 and (min % 60 .. " min") or "")) or (min .. " min")) .. (ritmo.fonte == "sessao" and " no seu ritmo de hoje" or " no seu ritmo médio") .. "|r"
  end
  cab[#cab + 1] = xpLinha
  if falta > 0 then
    cab[#cab + 1] = r.xp >= falta and (RC.VERDE .. "Dá para subir para o nível " .. (nivel + 1) .. "!|r")
      or (RC.CINZA .. "Depois disso ainda faltam " .. RC.num(falta - r.xp) .. " XP para o nível " .. (nivel + 1) .. ".|r")
  end
  local paradas, completos, selos = {}, {}, {}
  local alvo = RC.alvoAtual and RC.alvoAtual()
  for i, p in ipairs(r.paradas) do
    if i > MAX_PARADAS then break end
    local dist = p.dist and (RC.COR .. "  " .. math.floor(p.dist) .. " jardas|r") or (p.l.zn and (RC.CINZA .. "  " .. p.l.zn .. "|r") or "")
    local marca = ""
    for _, a in ipairs(p.acoes) do if a.id == alvo then marca = RC.COR .. "> |r" end end
    local linhas = { marca .. RC.COR .. i .. ".|r " .. (p.nome or "?") .. dist }
    local balao = { RC.COR .. i .. ". " .. (p.nome or "?") .. "|r" }
    for _, a in ipairs(p.acoes) do
      linhas[#linhas + 1] = linhaAcao(a)
      balao[#balao + 1] = VERBO[a.tipo] .. ": " .. a.q.n .. (a.q.xp and ("  (+" .. RC.num(a.q.xp) .. " XP)") or "")
      local como = (a.tipo == "fazer" and a.q.qf) or a.q.ob
      if como and como ~= "" then balao[#balao + 1] = RC.CINZA .. "   " .. como .. "|r" end
    end
    paradas[i] = table.concat(linhas, "\n")
    completos[i] = balao
    local melhor
    for _, a in ipairs(p.acoes) do
      if a.tipo == "pegar" then
        local _, selo = RC.etiquetaSelo(a.id)
        if selo == "vale" then melhor = "vale" elseif selo == "depois" and melhor ~= "vale" then melhor = "depois" end
      end
    end
    selos[i] = melhor
  end
  local rod = {}
  if #r.semLocal > 0 then
    rod[#rod + 1] = TITULO("SEM MARCA NO MAPA") .. RC.CINZA .. "  (o jogo marca quando você chega perto)|r"
    for _, a in ipairs(r.semLocal) do rod[#rod + 1] = linhaAcao(a) end
  end
  if #(r.poucoXp or {}) > 0 then
    local nomes = {}
    for i, a in ipairs(r.poucoXp) do
      if i > 4 then nomes[#nomes + 1] = "+" .. (#r.poucoXp - 4) break end
      nomes[#nomes + 1] = a.q.n .. " [" .. (a.q.nv or "?") .. "]"
    end
    rod[#rod + 1] = ICONE_PULAR .. " " .. RC.SELOS.pular.cor .. "PODE PULAR|r" .. RC.CINZA .. "  (rende pouco XP): " .. table.concat(nomes, ", ") .. "|r"
  end
  if #(r.paraDepois or {}) > 0 then
    local nomes = {}
    local nivel = UnitLevel("player") or 1
    for i, a in ipairs(r.paraDepois) do
      if i > 4 then nomes[#nomes + 1] = "+" .. (#r.paraDepois - 4) break end
      nomes[#nomes + 1] = a.q.n .. " (volte no " .. math.max(nivel + 1, (a.q.nv or nivel) - 2) .. ")"
    end
    rod[#rod + 1] = "|T" .. RC.SELOS.depois.icone .. ":16:16|t " .. RC.SELOS.depois.cor .. "PARA DEPOIS|r" .. RC.CINZA .. "  (difíceis agora): " .. table.concat(nomes, ", ") .. "|r"
  end
  return table.concat(cab, "\n"), paradas, table.concat(rod, "\n"), #r.paradas, completos, selos
end

-- ---------- Atualização ----------
function RC.atualizarPainel()
  if not painel or not painel:IsShown() then return end
  local passo = RC.proximoPasso()
  conteudoQuest:SetText(textoQuest(passo))
  conteudoCoach:SetText(textoCoach())
  conteudoTermos:SetText(RC.textoTermos())
  if abaAtual() == "rota" then
    local cab, paradas, rod, total, completos, selos = RC.textosRota()
    cabecaRota:SetText(cab)
    -- só os cartões que cabem no painel (o resto vira "+ N paradas")
    local _, linhasCab = cab:gsub("\n", "")
    local sobra = (painel:GetHeight() or 300) - 32 - (linhasCab + 1) * 14 - 80
    local ultimo = cabecaRota
    local mostradas = 0
    for i, b in ipairs(botoesRota) do
      b.ativa = false
      if paradas[i] and not db.minimizado then
        b.texto:SetText(paradas[i])
        -- uma FontString por linha, sem quebrar: a linha comprida termina em "..." (o balão mostra tudo)
        local n = 0
        for texto in (paradas[i] .. "\n"):gmatch("(.-)\n") do
          n = n + 1
          local l = b.linhas[n]
          if not l then
            l = b:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
            l:SetPoint("TOPLEFT", 4, -(n - 1) * 15)
            l:SetJustifyH("LEFT")
            l:SetHeight(15)
            if l.SetWordWrap then l:SetWordWrap(false) end
            l:SetWidth((painel:GetWidth() or 360) - 28)
            b.linhas[n] = l
          end
          l:SetText(texto)
          l:Show()
        end
        for k = n + 1, #b.linhas do b.linhas[k]:Hide() end
        b.completo = completos and completos[i]
        -- faixa da esquerda com a cor do melhor selo da parada (verde = vale, amarela = só "depois")
        local s = selos and selos[i] and RC.SELOS[selos[i]]
        if s then b.faixa:SetColorTexture(s.r, s.g, s.b, 1) else b.faixa:SetColorTexture(OURO[1], OURO[2], OURO[3], 0.9) end
        b.selo = selos and selos[i]
        local altura = n * 15 + 2
        if i == 1 or sobra - (altura + 8) >= 0 then
          b:SetHeight(altura)
          sobra = sobra - (altura + 8)
          b.ativa = true
          ultimo = b
          mostradas = i
        end
      end
    end
    rodapeRota:ClearAllPoints()
    rodapeRota:SetPoint("TOPLEFT", ultimo, "BOTTOMLEFT", 0, -10)
    local mais = (total or 0) - mostradas
    if mais > 0 then rod = RC.CINZA .. "+ " .. mais .. (mais == 1 and " parada depois dessa" or " paradas depois dessas") .. " (aumente o painel para ver)|r" .. (rod ~= "" and ("\n" .. rod) or "") end
    rodapeRota:SetText(rod)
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

  local noDiario = RC.roteiroNoDiario()
  for i, l in ipairs(linhasDiario) do
    local e = noDiario[i]
    l.ativa = e ~= nil and not db.minimizado
    l.questId = e and e.id
    if e then
      local alvo = (RC.alvoAtual and RC.alvoAtual() == e.id) and (RC.COR .. "> |r") or "   "
      l.texto:SetText(alvo .. e.q.n .. "  " .. RC.CINZA .. RC.progressoTexto(e.diario) .. "|r")
    end
  end
  aplicarVisibilidade()
  if painel.caixaSeta and RC.setaAtiva then painel.caixaSeta:SetChecked(RC.setaAtiva()) end
  local rod = string.format("Sessão: %d min - %d quests", math.floor((RC.duracaoSessao and RC.duracaoSessao() or 0) / 60), RC.sessao and RC.sessao.quests or 0)
  -- 11. Ouro da sessão e por hora
  if RC.opcao("ouro") and RC.ouroSessao then
    local ganho, porHora = RC.ouroSessao(), RC.ouroPorHora()
    rod = rod .. " - " .. (ganho >= 0 and "+" or "-") .. RC.dinheiroCurto(math.abs(ganho)) .. (porHora > 0 and (" (" .. RC.dinheiroCurto(porHora) .. "/h)") or "")
  end
  rodape:SetText(rod)
  -- caixinhas da aba Opções acompanham o que está salvo
  if painel.opcoes then
    for _, c in ipairs(painel.opcoes.caixas) do c:SetChecked(RC.opcao(c.chave)) end
  end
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
for _, ev in ipairs({ "QUEST_LOG_UPDATE", "PLAYER_XP_UPDATE", "QUEST_TURNED_IN", "PLAYER_LEVEL_UP", "ZONE_CHANGED_NEW_AREA", "BAG_UPDATE" }) do
  RC.ouvir(ev, function() RC.atualizarPainel() end)
end

-- ---------- Botão no minimapa (1.46.0) ----------
-- Clique: abre/fecha o painel. Botão direito: aba Opções. Arrastar: anda pela borda do minimapa.
local botaoMini
function RC.posicionarBotaoMinimapa()
  if not botaoMini or not Minimap then return end
  local ui = RafonCompanionDB.ui or {}
  local ang = math.rad(ui.botaoMinimapaAngulo or 225)
  local x, y = math.cos(ang), math.sin(ang)
  if GetMinimapShape and GetMinimapShape() == "SQUARE" then
    local m = math.max(math.abs(x), math.abs(y)) -- vai até a borda do quadrado
    x, y = x / m, y / m
  end
  local raio = ((Minimap:GetWidth() or 140) / 2) + 5
  botaoMini:ClearAllPoints()
  botaoMini:SetPoint("CENTER", Minimap, "CENTER", x * raio, y * raio)
end

local function criarBotaoMinimapa()
  if botaoMini or not Minimap then return end
  RafonCompanionDB.ui = RafonCompanionDB.ui or {}
  botaoMini = RC.vestirIconeRedondo(CreateFrame("Button", "RafonBotaoMinimapa", Minimap), 31)
  botaoMini:SetFrameStrata("MEDIUM")
  if botaoMini.SetFrameLevel then botaoMini:SetFrameLevel(8) end
  botaoMini:SetHighlightTexture("Interface\\Minimap\\UI-Minimap-ZoomButton-Highlight")
  botaoMini:RegisterForClicks("LeftButtonUp", "RightButtonUp")
  botaoMini:RegisterForDrag("LeftButton")
  botaoMini:SetScript("OnClick", function(_, botao)
    if botao == "RightButton" then
      seguro("minimapa opções", function() RC.alternarPainel(true) RC.trocarAba("opcoes") end)
    else
      seguro("minimapa painel", RC.alternarPainel)
    end
  end)
  botaoMini:SetScript("OnDragStart", function(self)
    GameTooltip:Hide()
    self:SetScript("OnUpdate", function()
      local mx, my = Minimap:GetCenter()
      local px, py = GetCursorPosition()
      local s = Minimap:GetEffectiveScale() or 1
      if not (mx and px) then return end
      local ang = math.deg((math.atan2 or math.atan)(py / s - my, px / s - mx))
      RafonCompanionDB.ui.botaoMinimapaAngulo = ang % 360
      RC.posicionarBotaoMinimapa()
    end)
  end)
  botaoMini:SetScript("OnDragStop", function(self) self:SetScript("OnUpdate", nil) end)
  botaoMini:SetScript("OnEnter", function(self)
    GameTooltip:SetOwner(self, "ANCHOR_LEFT")
    GameTooltip:AddLine("Bússola de Azeroth", OURO[1], OURO[2], OURO[3])
    GameTooltip:AddLine("Clique: abre e fecha o painel", 1, 1, 1)
    GameTooltip:AddLine("Botão direito: Opções", 1, 1, 1)
    GameTooltip:AddLine("Arraste: muda de lugar", 0.66, 0.69, 0.78)
    GameTooltip:Show()
  end)
  botaoMini:SetScript("OnLeave", function() GameTooltip:Hide() end)
  RC.posicionarBotaoMinimapa()
  botaoMini:SetShown(RC.opcao("botaoMinimapa"))
end
RC.aoMudarOpcao.botaoMinimapa = function(v) if botaoMini then botaoMini:SetShown(v) end end
RC.ouvir("PLAYER_LOGIN", function()
  seguro("botão minimapa", criarBotaoMinimapa)
  RC.depois(2, "botão minimapa", RC.posicionarBotaoMinimapa) -- depois do minimapa quadrado
end)

RC.comandos.painel = function() RC.alternarPainel() end
RC.comandos.coach = function() RC.alternarPainel(true) RC.trocarAba("coach") end
RC.comandos.quest = function() RC.alternarPainel(true) RC.trocarAba("quest") end
RC.comandos.termos = function() RC.alternarPainel(true) RC.trocarAba("termos") end
RC.comandos.opcoes = function() RC.alternarPainel(true) RC.trocarAba("opcoes") end
-- a aba Rota acompanha a posição (a parada mais perto muda enquanto você anda)
RC.ouvir("PLAYER_LOGIN", function()
  if C_Timer and C_Timer.NewTicker then
    C_Timer.NewTicker(1, function() if db and db.aba == "rota" and painel and painel:IsShown() then seguro("painel rota", RC.atualizarPainel) end end)
  end
end)
RC.comandos.reset = function()
  if not painel then return end
  painel:ClearAllPoints()
  painel:SetPoint("TOPRIGHT", UIParent, "TOPRIGHT", -220, -200)
  painel:SetSize(380, 360)
  db.minimizado, db.fixo, db.h = false, false, 360
  aplicarVisibilidade()
  salvarPosicao()
  print(RC.COR .. "Bússola de Azeroth|r: painel voltou para a posição inicial.")
end
RC.ajudaExtra = (RC.ajudaExtra or "") .. ", /rafon coach, /rafon quest, /rafon termos, /rafon opcoes, /rafon reset"
