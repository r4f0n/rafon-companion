-- Rafon Companion: COACH NO JOGO (Fase E)
-- Avisos discretos na tela: magias no treinador, ponto de talento (com o talento da build),
-- bolsa quase cheia, Pedra de Regresso longe, voo novo por perto, comida/água acabando.
-- Só MOSTRA. Nada de automatizar.
local _, RC = ...
if not RC then return end

local seguro = RC.seguro
local cfg -- RafonCompanionDB.ui.coach
local mostrados = {} -- chave -> GetTime() da última vez (nesta sessão)

local function agora() return (GetTime and GetTime()) or 0 end

function RC.coachSilenciado()
  return cfg and cfg.silencioAte and time() < cfg.silencioAte
end

-- ---------- Aviso na tela (toast) ----------
local aviso, avisoTexto, avisoIcone, fila = nil, nil, nil, {}
local exibindoAte = 0

local function criarAviso()
  aviso = CreateFrame("Frame", "RafonAviso", UIParent, BackdropTemplateMixin and "BackdropTemplate" or nil)
  aviso:SetSize(380, 44)
  aviso:SetPoint("TOP", UIParent, "TOP", 0, -48)
  aviso:SetFrameStrata("HIGH")
  if aviso.SetBackdrop then
    aviso:SetBackdrop({ bgFile = "Interface\\Buttons\\WHITE8x8", edgeFile = "Interface\\Buttons\\WHITE8x8", edgeSize = 1 })
    aviso:SetBackdropColor(0.04, 0.07, 0.13, 0.92)
    aviso:SetBackdropBorderColor(0.89, 0.74, 0.36, 0.9)
  end
  avisoIcone = aviso:CreateTexture(nil, "ARTWORK")
  avisoIcone:SetSize(24, 24)
  avisoIcone:SetPoint("LEFT", 10, 0)
  avisoTexto = aviso:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
  avisoTexto:SetPoint("LEFT", avisoIcone, "RIGHT", 8, 0)
  avisoTexto:SetPoint("RIGHT", -70, 0)
  avisoTexto:SetJustifyH("LEFT")
  local silenciar = CreateFrame("Button", nil, aviso)
  silenciar:SetSize(60, 16)
  silenciar:SetPoint("RIGHT", -6, 0)
  local st = silenciar:CreateFontString(nil, "OVERLAY", "GameFontDisableSmall")
  st:SetAllPoints()
  st:SetText("silenciar 2h")
  silenciar:SetScript("OnClick", function() RC.silenciarCoach(2) end)
  aviso:EnableMouse(true)
  aviso:SetScript("OnMouseUp", function() aviso:Hide() end)
  aviso:Hide()
  aviso:SetScript("OnUpdate", function(self)
    if agora() > exibindoAte then
      self:Hide()
      if #fila > 0 and not (InCombatLockdown and InCombatLockdown()) then RC.mostrarProximoAviso() end
    end
  end)
  RC.aviso = { quadro = aviso, texto = avisoTexto }
end

function RC.mostrarProximoAviso()
  local a = table.remove(fila, 1)
  if not a or not aviso then return end
  avisoIcone:SetTexture(a.icone or "Interface\\Icons\\INV_Misc_Note_01")
  avisoTexto:SetText(a.texto)
  exibindoAte = agora() + 8
  aviso:Show()
  if cfg.som ~= false and PlaySound then
    seguro("som", PlaySound, (SOUNDKIT and SOUNDKIT.IG_QUEST_LOG_OPEN) or 875)
  end
end

--- Mostra um aviso (uma vez por chave a cada 'intervalo' segundos)
function RC.avisar(chave, texto, icone, intervalo)
  if not cfg or RC.coachSilenciado() then return false end
  local ultimo = mostrados[chave]
  if ultimo and agora() - ultimo < (intervalo or 1e9) then return false end
  mostrados[chave] = agora()
  fila[#fila + 1] = { texto = texto, icone = icone }
  RC.avisosMostrados = (RC.avisosMostrados or 0) + 1
  if aviso and not (InCombatLockdown and InCombatLockdown()) and not aviso:IsShown() then RC.mostrarProximoAviso() end
  return true
end

function RC.silenciarCoach(horas)
  cfg.silencioAte = time() + math.floor(horas * 3600)
  if aviso then aviso:Hide() end
  fila = {}
  print(RC.COR .. "Rafon Companion|r: avisos silenciados por " .. horas .. "h. /rafon avisos para voltar.")
end

-- ---------- Verificações ----------
local function magiasPendentes()
  local d = RafonCompanionDados
  if not d or not RC.podeVerMagias() then return {} end
  local nivel = UnitLevel("player") or 1
  local lista = {}
  for _, m in ipairs(d.magias or {}) do
    if m.id and m.nv <= nivel and not RC.conheceMagia(m.id) then lista[#lista + 1] = m end
  end
  table.sort(lista, function(a, b) if a.e ~= b.e then return a.e end return a.nv < b.nv end)
  return lista
end
RC.magiasPendentes = magiasPendentes

local function proximoTalento()
  local d = RafonCompanionDados
  local livres = UnitCharacterPoints and UnitCharacterPoints("player")
  if livres == nil then
    -- cliente 1.60: pontos livres vêm do sistema novo de talentos
    local t = RC.talentos and RC.talentos()
    livres = t and t.livres or 0
  end
  if not d or livres <= 0 then return nil, livres end
  local nivel = UnitLevel("player") or 1
  local gastos = (nivel - (d.nivelPrimeiroTalento or 10) + 1) - livres
  return (d.build or {})[gastos + 1], livres
end
RC.proximoTalento = proximoTalento

local function espacoLivre()
  local total = 0
  for bolsa = 0, 4 do
    local livres
    if C_Container and C_Container.GetContainerNumFreeSlots then livres = C_Container.GetContainerNumFreeSlots(bolsa)
    elseif GetContainerNumFreeSlots then livres = GetContainerNumFreeSlots(bolsa) end
    total = total + (livres or 0)
  end
  return total
end
RC.espacoLivre = espacoLivre

local function itemDaBolsa(bolsa, slot)
  if C_Container and C_Container.GetContainerItemID then return C_Container.GetContainerItemID(bolsa, slot) end
  if GetContainerItemID then return GetContainerItemID(bolsa, slot) end
end
local function slotsDaBolsa(bolsa)
  if C_Container and C_Container.GetContainerNumSlots then return C_Container.GetContainerNumSlots(bolsa) end
  if GetContainerNumSlots then return GetContainerNumSlots(bolsa) end
  return 0
end
RC.itemDaBolsa, RC.slotsDaBolsa = itemDaBolsa, slotsDaBolsa

local function temComidaOuAgua()
  if not GetItemSpell then return true end -- sem como saber: não avisa
  for bolsa = 0, 4 do
    for slot = 1, (slotsDaBolsa(bolsa) or 0) do
      local id = itemDaBolsa(bolsa, slot)
      if id then
        local magia = GetItemSpell(id)
        if magia and (magia:lower():find("com") or magia:lower():find("beb") or magia:lower():find("food") or magia:lower():find("drink")) then return true end
      end
    end
  end
  return false
end

local function estalagemDoMapa(mapa)
  for _, e in ipairs((RafonCompanionDados and RafonCompanionDados.estalagens) or {}) do
    if e.npc and e.npc.m == mapa then return e end
  end
end

local function verificarPedra()
  local passo = RC.proximoPasso and RC.proximoPasso()
  if not passo then return nil end
  local l = (passo.acao == "pegar") and passo.q.da or passo.q.rc
  if not l or not l.m then return nil end
  local pedra = GetBindLocation and GetBindLocation() or ""
  if pedra == "" then return nil end
  local pedraNoMapa
  for _, e in ipairs((RafonCompanionDados and RafonCompanionDados.estalagens) or {}) do
    if e.n and e.n:find(pedra, 1, true) then pedraNoMapa = e.npc and e.npc.m end
  end
  if pedraNoMapa == l.m then return nil end
  local sugestao = estalagemDoMapa(l.m)
  if not sugestao then return nil end
  return string.format("Sua Pedra de Regresso está em %s, mas suas quests agora são em %s. Vincule com %s.", pedra, l.zn or "outra zona", sugestao.npc.n or "o estalajadeiro"), l.m
end
RC.verificarPedra = verificarPedra

local function voosConhecidos()
  local p = RC.ultimaFoto
  local set = {}
  for _, nome in ipairs((p and p.voos) or {}) do set[nome:lower()] = true end
  return set
end

local function voosPorPerto()
  local conhecidos = voosConhecidos()
  for _, v in ipairs((RafonCompanionDados and RafonCompanionDados.voos) or {}) do
    local chave = (v.n or ""):gsub("^Ponto de voo d[eoa] ", ""):lower()
    local jaTem = false
    for nome in pairs(conhecidos) do if nome:find(chave, 1, true) then jaTem = true end end
    if not jaTem and v.npc then
      local dist = RC.direcaoPara and RC.direcaoPara(v.npc)
      if dist and dist < 150 then return v, dist end
    end
  end
end

--- Alerta mais importante agora (para o painel)
function RC.alertaPrincipal()
  if RC.coachSilenciado() then return { texto = RC.CINZA .. "Avisos silenciados.|r" } end
  local m = magiasPendentes()
  if #m > 0 then return { texto = RC.VERMELHO .. "Treinador: " .. #m .. " magia(s) nova(s) para aprender.|r" } end
  local t, livres = proximoTalento()
  if livres and livres > 0 then
    return { texto = RC.VERMELHO .. "Ponto de talento: " .. (t and (t.t .. " (" .. t.p .. ")") or "abra os talentos (N)") .. "|r" }
  end
  local livre = espacoLivre()
  if livre <= 2 then return { texto = RC.COR .. "Bolsa quase cheia (" .. livre .. " livres): venda os itens cinza.|r" } end
  local pedra = verificarPedra()
  if pedra then return { texto = RC.COR .. pedra .. "|r" } end
  return nil
end

-- ---------- Disparos ----------
local function checarTreinadorETalento(motivo)
  local m = magiasPendentes()
  if #m > 0 then
    local nomes = {}
    for i = 1, math.min(3, #m) do nomes[#nomes + 1] = m[i].n .. (m[i].g and (" " .. m[i].g) or "") end
    RC.avisar("magias:" .. (UnitLevel("player") or 0),
      RC.COR .. "Magias novas no treinador:|r " .. table.concat(nomes, ", ") .. (#m > 3 and (" e mais " .. (#m - 3)) or ""),
      "Interface\\Icons\\Spell_Holy_WordFortitude")
  end
  local t, livres = proximoTalento()
  if livres and livres > 0 then
    RC.avisar("talento:" .. (UnitLevel("player") or 0) .. ":" .. livres,
      RC.COR .. "Ponto de talento!|r " .. (t and ("Build: " .. t.t .. " (" .. t.p .. ")") or "Abra os talentos (N)."),
      "Interface\\Icons\\Spell_Shadow_ShadowWordPain")
  end
end

local function checarBolsa()
  local livre = espacoLivre()
  if livre <= 2 then
    RC.avisar("bolsa", RC.COR .. "Bolsa quase cheia|r (" .. livre .. " livres). Venda os itens cinza no próximo vendedor.", "Interface\\Icons\\INV_Misc_Bag_08", 600)
  end
end

local function checarPedra()
  local texto, mapa = verificarPedra()
  if texto then RC.avisar("pedra:" .. tostring(mapa), RC.COR .. "Pedra de Regresso|r - " .. texto, "Interface\\Icons\\INV_Misc_Rune_01") end
end

local function checarVoo()
  local v, dist = voosPorPerto()
  if v then
    RC.avisar("voo:" .. v.id, RC.COR .. "Mestre de voo por perto|r (" .. math.floor(dist) .. " jardas): fale com " .. (v.npc.n or "?") .. " para pegar o ponto.", "Interface\\Icons\\Ability_Mount_Gryphon_01")
  end
end

local function checarComida()
  if (UnitLevel("player") or 1) < 5 then return end
  if not temComidaOuAgua() then
    RC.avisar("comida", RC.COR .. "Sem comida/água|r na bolsa. Compre no estalajadeiro: comer e beber entre lutas poupa tempo.", "Interface\\Icons\\INV_Drink_07", 1800)
  end
end

-- ---------- Ligações ----------
RC.ouvir("PLAYER_LOGIN", function()
  RafonCompanionDB.ui = RafonCompanionDB.ui or {}
  RafonCompanionDB.ui.coach = RafonCompanionDB.ui.coach or { som = true }
  cfg = RafonCompanionDB.ui.coach
  seguro("criar aviso", criarAviso)
  RC.depois(8, "coach login", function()
    checarTreinadorETalento("login")
    checarBolsa()
    checarComida()
    checarPedra()
  end)
  if C_Timer and C_Timer.NewTicker then
    C_Timer.NewTicker(10, function() seguro("coach voo", checarVoo) end)
  end
end)
RC.ouvir("PLAYER_LEVEL_UP", function() RC.depois(2, "coach nível", function() checarTreinadorETalento("nivel") end) end)
RC.ouvir("CHARACTER_POINTS_CHANGED", function() RC.depois(1, "coach talento", function() checarTreinadorETalento("talento") end) end)
local bolsaPendente = false
RC.ouvir("BAG_UPDATE", function()
  if bolsaPendente then return end
  bolsaPendente = true
  RC.depois(3, "coach bolsa", function() bolsaPendente = false checarBolsa() end)
end)
RC.ouvir("ZONE_CHANGED_NEW_AREA", function() RC.depois(4, "coach pedra", checarPedra) end)
RC.ouvir("PLAYER_REGEN_ENABLED", function()
  if aviso and not aviso:IsShown() and #fila > 0 then RC.mostrarProximoAviso() end
end)

RC.comandos.silenciar = function() RC.silenciarCoach(2) end
RC.comandos.avisos = function()
  cfg.silencioAte = nil
  print(RC.COR .. "Rafon Companion|r: avisos ligados.")
end
RC.comandos.som = function()
  cfg.som = cfg.som == false
  print(RC.COR .. "Rafon Companion|r: som dos avisos " .. (cfg.som and "ligado" or "desligado") .. ".")
end
RC.ajudaExtra = (RC.ajudaExtra or "") .. ", /rafon silenciar, /rafon avisos, /rafon som"
