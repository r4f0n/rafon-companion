-- Bússola de Azeroth: /rafon visual (versão 1.33)
-- Pedido do Rafa (03/12/2026): "organiza e redimensiona tudo como pro player".
-- O addon NÃO move nada da tela sozinho. Ele LÊ o layout atual do Modo de Edição do jogo,
-- monta uma cópia arrumada chamada "Rafon Pro" e mostra o texto dela numa caixinha.
-- Quem aplica é o Rafa, no próprio jogo: Esc → Modo de Edição → Importar → colar.
-- Para voltar, basta escolher o layout antigo na mesma lista do Modo de Edição.
local _, RC = ...
if not RC then return end

local NOME_LAYOUT = "Rafon Pro"

local function copiar(t)
  if type(t) ~= "table" then return t end
  local r = {}
  for k, v in pairs(t) do r[k] = copiar(v) end
  return r
end

--- Layout em uso no Modo de Edição (só leitura)
local function layoutAtual()
  local m = EditModeManagerFrame
  if m and m.GetActiveLayoutInfo then
    local ok, l = pcall(m.GetActiveLayoutInfo, m)
    if ok and type(l) == "table" and type(l.systems) == "table" then return l end
  end
  if C_EditMode and C_EditMode.GetLayouts then
    local ok, info = pcall(C_EditMode.GetLayouts)
    if ok and type(info) == "table" and type(info.layouts) == "table" then
      -- activeLayout conta primeiro os layouts prontos do jogo, depois os salvos
      local prontos = 2
      local p = EditModePresetLayoutManager
      if p and p.GetCopyOfPresetLayouts then
        local okP, lista = pcall(p.GetCopyOfPresetLayouts, p)
        if okP and type(lista) == "table" then prontos = #lista end
      end
      local l = info.layouts[(info.activeLayout or 0) - prontos] or info.layouts[1]
      if l and type(l.systems) == "table" then return l end
    end
  end
end

local function sistema(l, sys, idx)
  if sys == nil or idx == nil then return nil end -- nome que o cliente não tem: não chuta
  for _, s in ipairs(l.systems) do
    if s.system == sys and s.systemIndex == idx then return s end
  end
end

local function lerAjuste(s, ajuste)
  if not (s and ajuste ~= nil) then return nil end
  for _, a in ipairs(s.settings or {}) do
    if a.setting == ajuste then return a.value end
  end
end

--- Só muda ajuste que já existe no layout (não inventa campo novo)
local function mudarAjuste(s, ajuste, valor)
  if not (s and ajuste ~= nil and valor ~= nil) then return false end
  for _, a in ipairs(s.settings or {}) do
    if a.setting == ajuste then a.value = valor return true end
  end
  return false
end

local ESPELHO = {
  TOPLEFT = "TOPRIGHT", TOPRIGHT = "TOPLEFT", LEFT = "RIGHT", RIGHT = "LEFT",
  BOTTOMLEFT = "BOTTOMRIGHT", BOTTOMRIGHT = "BOTTOMLEFT", TOP = "TOP", BOTTOM = "BOTTOM", CENTER = "CENTER",
}

--- Monta o layout "Rafon Pro" a partir do atual. Devolve layout e lista do que mudou, ou nil + motivo.
function RC.montarLayoutPro()
  local E = Enum
  local SIS = E and E.EditModeSystem
  local BARRAS = E and E.EditModeActionBarSystemIndices
  local AJ = E and E.EditModeActionBarSetting
  local UNI = E and E.EditModeUnitFrameSystemIndices
  if not (SIS and BARRAS and AJ) then return nil, "este cliente não mostra os nomes do Modo de Edição para addons." end
  local atual = layoutAtual()
  if not atual then return nil, "não consegui ler o layout do Modo de Edição." end

  local l = copiar(atual)
  local mudou = {}

  -- 1. As 3 barras de baixo: centralizadas, alinhadas e do mesmo tamanho; sem a arte de fundo
  local principal = sistema(l, SIS.ActionBar, BARRAS.MainBar)
  local tamanho = lerAjuste(principal, AJ.IconSize)
  local espaco = lerAjuste(principal, AJ.IconPadding)
  local alinhadas, igualadas = 0, false
  for _, idx in ipairs({ BARRAS.MainBar, BARRAS.Bar2, BARRAS.Bar3 }) do
    local b = sistema(l, SIS.ActionBar, idx)
    if b and b.anchorInfo then
      if b.anchorInfo.point == "BOTTOM" and b.anchorInfo.offsetX ~= 0 then
        b.anchorInfo.offsetX = 0
        alinhadas = alinhadas + 1
      end
      if b ~= principal then
        if lerAjuste(b, AJ.IconSize) ~= tamanho and mudarAjuste(b, AJ.IconSize, tamanho) then igualadas = true end
        if lerAjuste(b, AJ.IconPadding) ~= espaco and mudarAjuste(b, AJ.IconPadding, espaco) then igualadas = true end
      end
      mudarAjuste(b, AJ.AlwaysShowButtons, 1)
    end
  end
  if alinhadas > 0 then mudou[#mudou + 1] = "barras de baixo centralizadas e alinhadas" end
  if igualadas then mudou[#mudou + 1] = "as 3 barras do mesmo tamanho" end
  if lerAjuste(principal, AJ.HideBarArt) ~= 1 and mudarAjuste(principal, AJ.HideBarArt, 1) then mudou[#mudou + 1] = "sem a arte de fundo da barra" end
  if lerAjuste(principal, AJ.HideBarScrolling) ~= 1 and mudarAjuste(principal, AJ.HideBarScrolling, 1) then mudou[#mudou + 1] = "sem as setinhas de trocar página" end

  -- 2. Seu retrato espelhado com o do alvo, dos dois lados das barras (como em raide)
  if UNI then
    local eu, alvo = sistema(l, SIS.UnitFrame, UNI.Player), sistema(l, SIS.UnitFrame, UNI.Target)
    local a = alvo and alvo.anchorInfo
    if eu and a and a.relativeTo == "UIParent" and ESPELHO[a.point] and ESPELHO[a.relativePoint] then
      local novo = {
        point = ESPELHO[a.point], relativeTo = "UIParent", relativePoint = ESPELHO[a.relativePoint],
        offsetX = -(a.offsetX or 0), offsetY = a.offsetY or 0,
      }
      local v = eu.anchorInfo or {}
      if v.point ~= novo.point or v.relativeTo ~= novo.relativeTo or v.relativePoint ~= novo.relativePoint
        or v.offsetX ~= novo.offsetX or v.offsetY ~= novo.offsetY then
        eu.anchorInfo = novo
        eu.isInDefaultPosition = false
        mudou[#mudou + 1] = "seu retrato espelhado com o do alvo, perto das barras"
      end
    end
  end

  if #mudou == 0 then return nil, "sua tela já está arrumada: nada para mudar." end
  l.layoutName = NOME_LAYOUT
  if E.EditModeLayoutType and E.EditModeLayoutType.Account then l.layoutType = E.EditModeLayoutType.Account end
  return l, mudou, atual.layoutName
end

-- ---------- Caixinha com o texto para copiar ----------
local caixa
local function mostrarCaixa(texto, mudou, nomeAntigo)
  if not caixa then
    caixa = CreateFrame("Frame", "RafonVisual", UIParent, BackdropTemplateMixin and "BackdropTemplate" or nil)
    caixa:SetSize(520, 250)
    caixa:SetPoint("CENTER")
    caixa:SetFrameStrata("DIALOG")
    caixa:EnableMouse(true)
    caixa:SetMovable(true)
    caixa:RegisterForDrag("LeftButton")
    caixa:SetScript("OnDragStart", caixa.StartMoving)
    caixa:SetScript("OnDragStop", caixa.StopMovingOrSizing)
    if caixa.SetBackdrop then
      caixa:SetBackdrop({ bgFile = "Interface\\Buttons\\WHITE8X8", edgeFile = "Interface\\Buttons\\WHITE8X8", edgeSize = 1 })
      caixa:SetBackdropColor(0.05, 0.06, 0.09, 0.95)
      caixa:SetBackdropBorderColor(0.89, 0.74, 0.36, 1)
    end
    caixa.titulo = caixa:CreateFontString(nil, "OVERLAY", "GameFontNormalLarge")
    caixa.titulo:SetPoint("TOP", 0, -12)
    caixa.passos = caixa:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
    caixa.passos:SetPoint("TOPLEFT", 16, -40)
    caixa.passos:SetWidth(488)
    caixa.passos:SetJustifyH("LEFT")
    caixa.texto = CreateFrame("EditBox", nil, caixa, "InputBoxTemplate")
    caixa.texto:SetSize(470, 24)
    caixa.texto:SetPoint("BOTTOM", 0, 44)
    caixa.texto:SetAutoFocus(false)
    caixa.texto:SetScript("OnEscapePressed", function() caixa:Hide() end)
    -- o texto não pode ser mudado: qualquer tecla volta ao original e deixa selecionado
    caixa.texto:SetScript("OnTextChanged", function(self, doUsuario)
      if doUsuario then self:SetText(caixa.original or "") self:HighlightText() end
    end)
    caixa.texto:SetScript("OnEditFocusGained", function(self) self:HighlightText() end)
    caixa.fechar = CreateFrame("Button", nil, caixa, "UIPanelButtonTemplate")
    caixa.fechar:SetSize(100, 22)
    caixa.fechar:SetPoint("BOTTOM", 0, 12)
    caixa.fechar:SetText("Fechar")
    caixa.fechar:SetScript("OnClick", function() caixa:Hide() end)
  end
  caixa.original = texto
  caixa.titulo:SetText(RC.COR .. "Tela de pro player: layout \"" .. NOME_LAYOUT .. "\"|r")
  local voltar = nomeAntigo and ("\"" .. nomeAntigo .. "\"") or "o seu layout antigo"
  caixa.passos:SetText(
    RC.CINZA .. "Muda: " .. table.concat(mudou, "; ") .. ".|r\n\n"
      .. "1. Clique no texto de baixo e aperte Ctrl+C (já fica todo selecionado).\n"
      .. "2. Esc > Modo de Edição > na lista de layouts, Importar.\n"
      .. "3. Ctrl+V, confirme o nome \"" .. NOME_LAYOUT .. "\" e salve.\n"
      .. RC.CINZA .. "Não gostou? No Modo de Edição, escolha " .. voltar .. " de novo.|r"
  )
  caixa.texto:SetText(texto)
  caixa.texto:SetCursorPosition(0)
  caixa:Show()
  caixa.texto:SetFocus()
  caixa.texto:HighlightText()
end

RC.comandos.visual = function()
  if InCombatLockdown and InCombatLockdown() then
    print(RC.COR .. "Bússola de Azeroth|r: saia do combate primeiro.")
    return
  end
  local l, mudou, nomeAntigo = RC.montarLayoutPro()
  local converter = C_EditMode and C_EditMode.ConvertLayoutInfoToString
  local texto
  if l and converter then
    local ok, t = pcall(converter, l)
    if ok and type(t) == "string" and t ~= "" then texto = t end
  end
  if not texto then
    local motivo = (not l and mudou) or "o jogo não deixou gerar o texto do layout."
    print(RC.COR .. "Bússola de Azeroth|r: " .. motivo)
    print(RC.CINZA .. "Dá para fazer na mão: Esc > Modo de Edição. Centralize as 3 barras de baixo uma em cima da outra, "
      .. "deixe as 3 do mesmo tamanho, marque \"Esconder arte da barra\" e ponha o seu retrato do lado esquerdo das barras, "
      .. "espelhado com o do alvo.|r")
    return
  end
  mostrarCaixa(texto, mudou, nomeAntigo)
end
RC.ajudaExtra = (RC.ajudaExtra or "") .. ", /rafon visual (tela de pro player pelo Modo de Edição)"
