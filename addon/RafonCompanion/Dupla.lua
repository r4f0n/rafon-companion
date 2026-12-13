-- Bússola de Azeroth: DUPLA NO JOGO (versão 1.20)
-- Quando você está em grupo com alguém que também usa o addon, os dois trocam (pela
-- API oficial de mensagens de addon, canal do grupo) só isto: nível e as quests do diário
-- com o progresso. O painel mostra as quests em comum e avisa quando o parceiro termina uma.
-- Nada de automação: é só informação.
local _, RC = ...
if not RC then return end

local seguro = RC.seguro
local PREFIXO = "RafonComp"
local function agora() return (GetTime and GetTime()) or 0 end

RC.parceiros = {} -- nome -> { nivel, classe, quests = { [id] = "ok" | "3/8" | "-" }, quando }
local recebendo = {} -- nome -> dados sendo montados

local function enviarAddon(msg)
  if C_ChatInfo and C_ChatInfo.SendAddonMessage then
    C_ChatInfo.SendAddonMessage(PREFIXO, msg, "PARTY")
  elseif SendAddonMessage then
    SendAddonMessage(PREFIXO, msg, "PARTY")
  end
end

local function progressoCurto(q)
  if q.completa then return "ok" end
  local a, t = 0, 0
  for _, o in ipairs(q.objetivos or {}) do
    local x, y = RC.contagemObjetivo(o)
    if x and y then a, t = a + x, t + y end
  end
  return t > 0 and (a .. "/" .. t) or "-"
end

--- Mensagens que este addon manda: "N|nivel|classe", várias "Q|id:prog,id:prog" e "F"
function RC.mensagensDupla()
  local msgs = { "N|" .. (UnitLevel("player") or 0) .. "|" .. ((UnitClass and select(2, UnitClass("player"))) or "?") }
  local atual = "Q|"
  for _, q in ipairs(RC.diarioDeQuests()) do
    local parte = q.id .. ":" .. progressoCurto(q)
    if #atual + #parte + 1 > 240 then
      msgs[#msgs + 1] = atual
      atual = "Q|"
    end
    atual = atual .. (atual == "Q|" and "" or ",") .. parte
  end
  if atual ~= "Q|" then msgs[#msgs + 1] = atual end
  msgs[#msgs + 1] = "F"
  return msgs
end

local ultimoEnvio = 0
function RC.enviarDupla(forcar)
  if not RC.opcao("dupla") or not (IsInGroup and IsInGroup()) then return end
  if not forcar and agora() - ultimoEnvio < 5 then return end
  ultimoEnvio = agora()
  for _, m in ipairs(RC.mensagensDupla()) do enviarAddon(m) end
end

local function tituloDaQuest(id)
  local q = RafonCompanionDados and RafonCompanionDados.quests and RafonCompanionDados.quests[id]
  if q and q.n then return q.n end
  if C_QuestLog and C_QuestLog.GetTitleForQuestID then return C_QuestLog.GetTitleForQuestID(id) end
  return "quest " .. id
end
RC.tituloDaQuest = tituloDaQuest

--- Recebe uma mensagem de outro jogador (testável sem o jogo)
function RC.receberDupla(remetente, msg)
  if not remetente or not msg then return end
  local nome = remetente:match("^([^%-]+)") or remetente -- tira o "-Reino"
  if UnitName and nome == UnitName("player") then return end
  local tipo, resto = msg:match("^(%a)|?(.*)$")
  if tipo == "N" then
    local nivel, classe = resto:match("^(%d+)|(.*)$")
    recebendo[nome] = { nivel = tonumber(nivel) or 0, classe = classe, quests = {} }
  elseif tipo == "Q" and recebendo[nome] then
    for id, prog in resto:gmatch("(%d+):([^,]+)") do recebendo[nome].quests[tonumber(id)] = prog end
  elseif tipo == "F" and recebendo[nome] then
    local novo = recebendo[nome]
    recebendo[nome] = nil
    novo.quando = agora()
    local antigo = RC.parceiros[nome]
    RC.parceiros[nome] = novo
    -- 13. avisa quando o parceiro termina uma quest (ficou "ok" agora)
    if antigo and RC.opcao("parceiro") then
      for id, prog in pairs(novo.quests) do
        if prog == "ok" and antigo.quests[id] and antigo.quests[id] ~= "ok" then
          RC.avisar("parceiroQuest" .. nome .. id, nome .. " terminou: " .. tituloDaQuest(id) .. ". Esperem os dois para entregar.", "Interface\\Icons\\INV_Misc_GroupNeedMore", 1e9)
        end
      end
    end
    if RC.atualizarPainel then seguro("painel dupla", RC.atualizarPainel) end
  end
end

--- Texto do bloco DUPLA no painel (ou nil se não tem parceiro com o addon)
function RC.textoDupla()
  if not RC.opcao("dupla") then return nil end
  local meu = {}
  for _, q in ipairs(RC.diarioDeQuests()) do meu[q.id] = progressoCurto(q) end
  local linhas = {}
  for nome, p in pairs(RC.parceiros) do
    local comum, soEle = {}, 0
    for id, prog in pairs(p.quests) do
      if meu[id] then comum[#comum + 1] = { id = id, dele = prog, meu = meu[id] }
      else soEle = soEle + 1 end
    end
    table.sort(comum, function(a, b) return a.id < b.id end)
    linhas[#linhas + 1] = RC.AZUL .. nome .. "|r" .. RC.CINZA .. " (nv " .. p.nivel .. ")|r - " .. #comum .. " em comum" .. (soEle > 0 and (", " .. soEle .. " só dele") or "")
    for i, c in ipairs(comum) do
      if i > 3 then break end
      linhas[#linhas + 1] = "  " .. tituloDaQuest(c.id) .. RC.CINZA .. "  você " .. c.meu .. " / ele " .. c.dele .. "|r"
    end
  end
  if #linhas == 0 then return nil end
  return linhas
end

RC.ouvir("PLAYER_LOGIN", function()
  if C_ChatInfo and C_ChatInfo.RegisterAddonMessagePrefix then
    C_ChatInfo.RegisterAddonMessagePrefix(PREFIXO)
  elseif RegisterAddonMessagePrefix then
    RegisterAddonMessagePrefix(PREFIXO)
  end
  if C_Timer and C_Timer.NewTicker then
    C_Timer.NewTicker(30, function() seguro("dupla", RC.enviarDupla, true) end)
  end
end)
RC.ouvir("CHAT_MSG_ADDON", function(_, prefixo, msg, _, remetente)
  if prefixo == PREFIXO then seguro("dupla recebe", RC.receberDupla, remetente, msg) end
end)
RC.ouvir("GROUP_ROSTER_UPDATE", function()
  if not (IsInGroup and IsInGroup()) then RC.parceiros = {} end
  RC.depois(2, "dupla", function() RC.enviarDupla(true) end)
end)
RC.ouvir("QUEST_LOG_UPDATE", function() seguro("dupla", RC.enviarDupla) end)

-- ---------- 1.25.0: quadrinho "Bicho do amigo" ----------
-- Mostra a vida do bicho (mascote) de quem está no grupo com você, igual ao seu quadro.
-- Clique = selecionar o bicho (o mesmo clique dos quadros do jogo; o addon não faz nada sozinho).
-- Arraste com o botão direito (fora de combate). Caixinha "Bicho do amigo" e /rafon bicho.
-- O jogo pode entregar a vida como "valor secreto": a barra recebe o valor direto (sem conta);
-- o número e a cor só aparecem quando dá para ler.
local function secreto(v) return issecretvalue and issecretvalue(v) end
local function emCombateTrava() return InCombatLockdown and InCombatLockdown() end

local suporte, botoesBicho = nil, {}
local bichoPendente = false

local function corDaVida(p)
  if p > 0.5 then return 0.31, 0.75, 0.53 end -- verde
  if p > 0.25 then return 0.95, 0.72, 0.29 end -- amarelo
  return 0.94, 0.42, 0.42 -- vermelho
end

local function atualizarBotao(b)
  local u = b.unidade
  if not (UnitExists and UnitExists(u)) then return end
  local nome = (UnitName and UnitName(u)) or "?"
  local nivel = UnitLevel and UnitLevel(u)
  b.nome:SetText(nome .. ((type(nivel) == "number" and not secreto(nivel) and nivel > 0) and (RC.CINZA .. "  nv " .. nivel .. "|r") or ""))
  -- barra: o jogo deixa passar o valor (mesmo secreto) direto para a barra
  local okBarra = pcall(function()
    b.barra:SetMinMaxValues(0, UnitHealthMax(u))
    b.barra:SetValue(UnitHealth(u))
  end)
  -- número e cor: só se der para ler de verdade
  local max, v = UnitHealthMax and UnitHealthMax(u), UnitHealth and UnitHealth(u)
  if type(max) == "number" and type(v) == "number" and not secreto(max) and not secreto(v) and max > 0 then
    b.barra:SetStatusBarColor(corDaVida(v / max))
    b.vida:SetText(v .. " / " .. max)
  else
    b.barra:SetStatusBarColor(0.31, 0.75, 0.53)
    b.vida:SetText(okBarra and "" or "vida escondida pelo jogo")
  end
end

function RC.atualizarBichos()
  for _, b in ipairs(botoesBicho) do seguro("bicho", atualizarBotao, b) end
end

--- Liga ou desliga os quadrinhos (só fora de combate: são quadros protegidos do jogo)
function RC.aplicarBicho()
  if not suporte then return end
  if emCombateTrava() then bichoPendente = true return end
  bichoPendente = false
  local ligado = RC.opcao("bicho")
  for _, b in ipairs(botoesBicho) do
    if ligado then
      if RegisterUnitWatch then RegisterUnitWatch(b) end -- o jogo mostra/esconde sozinho quando o bicho existe
    else
      if UnregisterUnitWatch then UnregisterUnitWatch(b) end
      b:Hide()
    end
  end
  RC.atualizarBichos()
end

local function criarBichos()
  if suporte or not CreateFrame then return end
  if emCombateTrava() then bichoPendente = true return end
  RafonCompanionDB.ui = RafonCompanionDB.ui or {}
  RafonCompanionDB.ui.bicho = RafonCompanionDB.ui.bicho or {}
  local pos = RafonCompanionDB.ui.bicho
  suporte = CreateFrame("Frame", "RafonBichos", UIParent)
  suporte:SetSize(160, 40)
  suporte:SetPoint(pos.ponto or "TOPLEFT", UIParent, pos.pontoRel or pos.ponto or "TOPLEFT", pos.x or 340, pos.y or -440)
  suporte:SetMovable(true)
  local modelo = "SecureUnitButtonTemplate" .. (BackdropTemplateMixin and ",BackdropTemplate" or "")
  for i = 1, 4 do
    local b = CreateFrame("Button", "RafonBicho" .. i, suporte, modelo)
    b.unidade = "partypet" .. i
    b:SetSize(160, 38)
    b:SetPoint("TOPLEFT", 0, -(i - 1) * 42)
    b:SetAttribute("unit", b.unidade)
    b:SetAttribute("type1", "target") -- clique esquerdo = selecionar (igual aos quadros do jogo)
    if b.RegisterForClicks then b:RegisterForClicks("AnyUp") end
    if b.SetBackdrop then
      b:SetBackdrop({ bgFile = "Interface\\Buttons\\WHITE8x8", edgeFile = "Interface\\Buttons\\WHITE8x8", edgeSize = 1 })
      b:SetBackdropColor(0.04, 0.07, 0.13, 0.85)
      b:SetBackdropBorderColor(0.89, 0.74, 0.36, 0.6)
    end
    b.nome = b:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
    b.nome:SetPoint("TOPLEFT", 6, -4)
    b.nome:SetJustifyH("LEFT")
    b.barra = CreateFrame("StatusBar", nil, b)
    b.barra:SetPoint("BOTTOMLEFT", 5, 5)
    b.barra:SetPoint("BOTTOMRIGHT", -5, 5)
    b.barra:SetHeight(14)
    b.barra:SetStatusBarTexture("Interface\\TargetingFrame\\UI-StatusBar")
    b.barra:SetMinMaxValues(0, 1)
    b.barra:SetValue(1)
    b.fundo = b.barra:CreateTexture(nil, "BACKGROUND")
    b.fundo:SetAllPoints()
    b.fundo:SetColorTexture(0, 0, 0, 0.6)
    b.vida = b.barra:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
    b.vida:SetPoint("CENTER", 0, 0)
    if b.RegisterForDrag then b:RegisterForDrag("RightButton") end
    b:SetScript("OnDragStart", function() if not emCombateTrava() then suporte:StartMoving() end end)
    b:SetScript("OnDragStop", function()
      suporte:StopMovingOrSizing()
      local p, _, pr, x, y = suporte:GetPoint()
      pos.ponto, pos.pontoRel, pos.x, pos.y = p, pr, x, y
    end)
    b:SetScript("OnShow", function(self) seguro("bicho", atualizarBotao, self) end)
    b:SetScript("OnEnter", function(self)
      if GameTooltip and GameTooltip.SetUnit then
        GameTooltip:SetOwner(self, "ANCHOR_RIGHT")
        GameTooltip:SetUnit(self.unidade)
        GameTooltip:AddLine("Clique: selecionar. Botão direito e arraste: mover.", 0.66, 0.69, 0.78)
        GameTooltip:Show()
      end
    end)
    b:SetScript("OnLeave", function() if GameTooltip then GameTooltip:Hide() end end)
    b:Hide()
    botoesBicho[i] = b
  end
  RC.bichos = botoesBicho
  RC.aplicarBicho()
end

RC.ouvir("PLAYER_LOGIN", function() seguro("bicho", criarBichos) end)
RC.ouvir("PLAYER_REGEN_ENABLED", function()
  if not suporte then seguro("bicho", criarBichos)
  elseif bichoPendente then seguro("bicho", RC.aplicarBicho) end
end)
for _, ev in ipairs({ "UNIT_HEALTH", "UNIT_MAXHEALTH", "UNIT_PET", "UNIT_NAME_UPDATE", "UNIT_LEVEL", "GROUP_ROSTER_UPDATE" }) do
  RC.ouvir(ev, function(_, unidade)
    if type(unidade) == "string" and not (unidade:match("^partypet") or unidade:match("^party%d")) then return end
    RC.atualizarBichos()
  end)
end
RC.aoMudarOpcao.bicho = function() RC.aplicarBicho() end
RC.comandos = RC.comandos or {}
RC.comandos.bicho = function()
  RC.definirOpcao("bicho", not RC.opcao("bicho"))
  print(RC.COR .. "Bússola de Azeroth|r: bicho do amigo " .. (RC.opcao("bicho") and "ligado (aparece quando ele invocar o bicho)." or "desligado. /rafon bicho liga de novo."))
end
RC.ajudaExtra = (RC.ajudaExtra or "") .. ", /rafon bicho"
