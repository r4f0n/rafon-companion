-- Bússola de Azeroth: CONTADOR DE XP ("computador de bordo" da caçada)
-- Média de XP por bicho, ritmo (1 bicho a cada X s), quantos faltam e quanto tempo para subir.
-- 1.40: moedas da sessão, moedas por hora, saque médio por bicho e lixo na bolsa.
-- Só LÊ o XP e o dinheiro com as funções do jogo. Nada de automatizar.
local _, RC = ...
if not RC then return end
local seguro = RC.seguro

local MAX_BICHOS = 40   -- a média usa os últimos 40 bichos (~25 min de caçada)
local PAUSA = 120       -- intervalo maior que 2 min é pausa (beber, cidade): não entra no ritmo
local JANELA_QUEST = 2  -- XP que chega até 2 s perto de uma quest entregue é da quest
local JANELA_COMBATE = 3 -- XP que chega até 3 s depois do combate é de bicho

local quadro
local ultimoXp, ultimoMax, ultimoNivel, ultimoDescanso
local ultimaQuest, saiuDoCombate = -100, -100
local ultimoDinheiro, saqueAberto, fechouSaque = nil, false, -100
local lojaAberta = {} -- vendedor, correio, leilão, troca: dinheiro daí não é saque

local function agora() return (GetTime and GetTime()) or 0 end
local function relogio() return (time and time()) or 0 end

local function dados()
  RafonCompanionDB.ui = RafonCompanionDB.ui or {}
  local c = RafonCompanionDB.ui.contador or {}
  RafonCompanionDB.ui.contador = c
  c.bichos = c.bichos or {}
  c.pos = c.pos or {}
  return c
end

local function emCombate()
  return (UnitAffectingCombat and UnitAffectingCombat("player")) or (InCombatLockdown and InCombatLockdown()) or false
end

local function decimal(n) return (string.format("%.1f", n):gsub("%.", ",")) end

local function tempoTexto(seg)
  seg = math.floor((seg or 0) + 0.5)
  if seg < 60 then return seg .. " s" end
  local min = math.floor(seg / 60 + 0.5)
  if min < 60 then return min .. " min" end
  return string.format("%dh%02d", math.floor(min / 60), min % 60)
end
RC.tempoTexto = tempoTexto

--- As contas do contador (também usadas nos testes)
function RC.contasContador()
  local c = dados()
  local lista = c.bichos
  local r = { bichos = #lista }
  if #lista == 0 then return r end
  local somaXp, somaBase = 0, 0
  for _, b in ipairs(lista) do
    somaXp = somaXp + (b.xp or 0)
    somaBase = somaBase + (b.base or b.xp or 0)
  end
  r.xpBicho = somaXp / #lista
  local somaMoedas = 0
  for _, b in ipairs(lista) do somaMoedas = somaMoedas + (b.moedas or 0) end
  r.saqueBicho = somaMoedas / #lista
  r.base = somaBase / #lista
  -- ritmo: tempo entre um bicho e o próximo, sem as pausas
  local somaInt, nInt = 0, 0
  for i = 2, #lista do
    local d = (lista[i].t or 0) - (lista[i - 1].t or 0)
    if d > 0 and d <= PAUSA then somaInt, nInt = somaInt + d, nInt + 1 end
  end
  if nInt > 0 then r.intervalo = somaInt / nInt end
  local max = UnitXPMax and UnitXPMax("player") or 0
  r.falta = math.max(0, max - (UnitXP and UnitXP("player") or 0))
  r.descanso = (GetXPExhaustion and GetXPExhaustion()) or 0
  local b = r.base
  if b and b > 0 and r.falta > 0 then
    -- com descanso, cada bicho dá o dobro e gasta "b" do descanso
    if r.descanso >= r.falta / 2 then
      r.faltamBichos = math.ceil(r.falta / (2 * b))
    else
      r.faltamBichos = math.ceil(r.descanso / b + (r.falta - 2 * r.descanso) / b)
    end
    if r.descanso > 0 then r.bichosDescanso = math.min(math.ceil(r.descanso / b), r.faltamBichos) end
    if r.intervalo then r.tempo = r.faltamBichos * r.intervalo end
  end
  if r.intervalo and r.intervalo > 0 then
    r.porMinuto = 60 / r.intervalo
    r.xpHora = math.floor(r.xpBicho * 3600 / r.intervalo)
  end
  return r
end

local function linha(rotulo, valor) return RC.COR .. rotulo .. "|r " .. valor end

local function moedasTexto(cobre)
  cobre = math.floor((cobre or 0) + 0.5)
  return (cobre < 0 and "-" or "+") .. RC.dinheiroCurto(math.abs(cobre))
end

--- Linhas de moedas: sessão e por hora, saque médio por bicho, lixo na bolsa
function RC.linhasMoedas(r)
  local linhas = {}
  if RC.ouroSessao then
    local porHora = RC.ouroPorHora and RC.ouroPorHora() or 0
    linhas[#linhas + 1] = linha("Moedas:", moedasTexto(RC.ouroSessao()) .. " na sessão" .. (porHora ~= 0 and (" - " .. moedasTexto(porHora) .. "/h") or ""))
  end
  if r and r.bichos > 0 then
    linhas[#linhas + 1] = linha("Saque:", RC.dinheiroCurto(r.saqueBicho or 0) .. " por bicho")
  end
  if RC.lixoNaBolsa then
    local n, valor = RC.lixoNaBolsa()
    if n > 0 then linhas[#linhas + 1] = linha("Lixo na bolsa:", n .. (n == 1 and " item" or " itens") .. " - vale " .. RC.dinheiroCurto(valor)) end
  end
  return linhas
end

function RC.textoContador()
  local r = RC.contasContador()
  local linhas = {}
  if (UnitXPMax and UnitXPMax("player") or 0) <= 0 then
    return { RC.CINZA .. "Nível máximo: sem XP para contar.|r" }
  end
  if r.bichos == 0 then
    linhas[1] = RC.CINZA .. "Mate 2 bichos para começar a média.|r"
    for _, l in ipairs(RC.linhasMoedas(r)) do linhas[#linhas + 1] = l end
    return linhas
  end
  linhas[#linhas + 1] = linha("Por bicho:", RC.num(r.xpBicho) .. " XP " .. RC.CINZA .. "(últimos " .. r.bichos .. ")|r")
  if r.intervalo then
    linhas[#linhas + 1] = linha("Ritmo:", "1 a cada " .. tempoTexto(r.intervalo) .. " - " .. decimal(r.porMinuto) .. " por min")
  else
    linhas[#linhas + 1] = linha("Ritmo:", RC.CINZA .. "mate mais 1 bicho|r")
  end
  linhas[#linhas + 1] = linha("Faltam:", RC.num(r.falta) .. " XP - ~" .. RC.num(r.faltamBichos or 0) .. " bichos")
  if r.tempo then
    linhas[#linhas + 1] = linha("Tempo:", "~" .. tempoTexto(r.tempo) .. " - " .. RC.num(r.xpHora) .. " XP/h")
  end
  if r.bichosDescanso and r.bichosDescanso > 0 then
    linhas[#linhas + 1] = "|cffc77dff" .. "Descanso: ~" .. RC.num(r.bichosDescanso) .. " bichos com XP dobrado|r"
  end
  for _, l in ipairs(RC.linhasMoedas(r)) do linhas[#linhas + 1] = l end
  return linhas
end

local function criarQuadro()
  local c = dados()
  local pos = c.pos
  quadro = CreateFrame("Frame", "RafonContadorXp", UIParent, BackdropTemplateMixin and "BackdropTemplate" or nil)
  quadro:SetSize(236, 96)
  if pos.ponto then
    quadro:SetPoint(pos.ponto, UIParent, pos.pontoRel or pos.ponto, pos.x or 0, pos.y or 0)
  else
    quadro:SetPoint("LEFT", UIParent, "LEFT", 20, 60)
  end
  quadro:SetFrameStrata("LOW")
  if quadro.SetBackdrop then
    quadro:SetBackdrop({ bgFile = "Interface\\Buttons\\WHITE8x8", edgeFile = "Interface\\Buttons\\WHITE8x8", edgeSize = 1 })
    quadro:SetBackdropColor(0.04, 0.07, 0.13, 0.80)
    quadro:SetBackdropBorderColor(0.89, 0.74, 0.36, 0.6)
  end
  quadro:SetMovable(true)
  quadro:EnableMouse(true)
  quadro:RegisterForDrag("LeftButton")
  quadro:SetScript("OnDragStart", function(self) self:StartMoving() end)
  quadro:SetScript("OnDragStop", function(self)
    self:StopMovingOrSizing()
    local p, _, pr, x, y = self:GetPoint()
    pos.ponto, pos.pontoRel, pos.x, pos.y = p, pr, x, y
  end)
  quadro.titulo = quadro:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
  quadro.titulo:SetPoint("TOPLEFT", 8, -6)
  quadro.titulo:SetText("Contador de XP")
  quadro.dica = quadro:CreateFontString(nil, "OVERLAY", "GameFontDisableSmall")
  quadro.dica:SetPoint("TOPRIGHT", -8, -6)
  quadro.dica:SetText("/rafon xp")
  quadro.texto = quadro:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  quadro.texto:SetPoint("TOPLEFT", 8, -22)
  quadro.texto:SetPoint("RIGHT", -8, 0)
  quadro.texto:SetJustifyH("LEFT")
  quadro.texto:SetJustifyV("TOP")
  if quadro.texto.SetSpacing then quadro.texto:SetSpacing(2) end
end

function RC.atualizarContador()
  if not RC.opcao("contadorXp") then
    if quadro then quadro:Hide() end
    return
  end
  if not quadro then criarQuadro() end
  local linhas = RC.textoContador()
  quadro.texto:SetText(table.concat(linhas, "\n"))
  quadro:SetHeight(30 + #linhas * 14)
  quadro:Show()
end

-- ---------- Anotar cada bicho ----------
local function anotarBicho(ganho, base, quando)
  local lista = dados().bichos
  lista[#lista + 1] = { t = quando, xp = ganho, base = base }
  while #lista > MAX_BICHOS do table.remove(lista, 1) end
end

RC.ouvir("PLAYER_LOGIN", function()
  ultimoXp, ultimoMax, ultimoNivel = UnitXP("player"), UnitXPMax("player"), UnitLevel("player")
  ultimoDescanso = (GetXPExhaustion and GetXPExhaustion()) or 0
  ultimoDinheiro = GetMoney and GetMoney() or 0
  -- bichos de mais de 30 min atrás (outro dia, outro login) não valem para o ritmo de agora
  local lista, recentes = dados().bichos, {}
  for _, b in ipairs(lista) do
    if relogio() - (b.t or 0) <= 1800 then recentes[#recentes + 1] = b end
  end
  dados().bichos = recentes
  RC.depois(1, "contador", RC.atualizarContador)
end)

RC.ouvir("QUEST_TURNED_IN", function() ultimaQuest = agora() end)
RC.ouvir("PLAYER_REGEN_ENABLED", function() saiuDoCombate = agora() end)

RC.ouvir("PLAYER_XP_UPDATE", function()
  local xp, max, nivel = UnitXP("player"), UnitXPMax("player"), UnitLevel("player")
  local descanso = (GetXPExhaustion and GetXPExhaustion()) or 0
  if ultimoXp then
    local ganho
    if nivel > (ultimoNivel or nivel) then
      ganho = (ultimoMax - ultimoXp) + xp -- passou de nível no meio
    else
      ganho = xp - ultimoXp
    end
    if ganho > 0 then
      -- o bônus do descanso é o quanto o descanso diminuiu: o resto é o XP normal do bicho
      local bonus = math.max(0, (ultimoDescanso or 0) - descanso)
      local base = math.max(1, ganho - bonus)
      local t, quando = agora(), relogio()
      local deCombate = emCombate() or (t - saiuDoCombate) <= JANELA_COMBATE
      -- espera 1 s: o aviso de quest entregue pode chegar logo depois do XP
      RC.depois(1, "contador", function()
        local deQuest = math.abs(t - ultimaQuest) <= JANELA_QUEST
        if deCombate and not deQuest then anotarBicho(ganho, base, quando) end
        RC.atualizarContador()
      end)
    end
  end
  ultimoXp, ultimoMax, ultimoNivel, ultimoDescanso = xp, max, nivel, descanso
end)

-- ---------- Moedas: o que cai dos bichos ----------
RC.ouvir("LOOT_OPENED", function()
  saqueAberto = true
  wipe(lojaAberta) -- saqueando, não está em loja (e não fica preso se o jogo não avisar que a loja fechou)
end)
RC.ouvir("LOOT_CLOSED", function() saqueAberto, fechouSaque = false, agora() end)
for _, par in ipairs({ { "MERCHANT_SHOW", "MERCHANT_CLOSED" }, { "MAIL_SHOW", "MAIL_CLOSED" }, { "AUCTION_HOUSE_SHOW", "AUCTION_HOUSE_CLOSED" }, { "TRADE_SHOW", "TRADE_CLOSED" } }) do
  RC.ouvir(par[1], function() lojaAberta[par[1]] = true end)
  RC.ouvir(par[2], function() lojaAberta[par[1]] = nil end)
end

local function algumaLojaAberta()
  for _ in pairs(lojaAberta) do return true end
  return false
end

local atualizarLogo = false
local function atualizarDaquiAPouco()
  if atualizarLogo then return end
  atualizarLogo = true
  RC.depois(0.5, "contador", function() atualizarLogo = false RC.atualizarContador() end)
end

RC.ouvir("PLAYER_MONEY", function()
  local dinheiro = GetMoney and GetMoney() or 0
  local ganho = dinheiro - (ultimoDinheiro or dinheiro)
  ultimoDinheiro = dinheiro
  local t = agora()
  local deSaque = saqueAberto or (t - fechouSaque) <= 2
  if ganho > 0 and deSaque and not algumaLojaAberta() and math.abs(t - ultimaQuest) > JANELA_QUEST then
    local lista = dados().bichos
    local ultimo = lista[#lista]
    if ultimo then ultimo.moedas = (ultimo.moedas or 0) + ganho end -- moedas vão para o último bicho morto
  end
  atualizarDaquiAPouco()
end)
RC.ouvir("BAG_UPDATE", function() atualizarDaquiAPouco() end)

RC.ouvir("PLAYER_LEVEL_UP", function() RC.depois(1, "contador", RC.atualizarContador) end)
RC.ouvir("UPDATE_EXHAUSTION", function() seguro("contador", RC.atualizarContador) end)

-- 1.42: a última leitura do contador vai para o app (card "Contador de XP" na tela Personagem)
RC.extras = RC.extras or {}
RC.extras.contador = function()
  local r = RC.contasContador()
  if r.bichos == 0 then return nil end
  local function inteiro(v) return v and math.floor(v + 0.5) or nil end
  local n, valor = 0, 0
  if RC.lixoNaBolsa then n, valor = RC.lixoNaBolsa() end
  return {
    quando = relogio(), bichos = r.bichos, xpBicho = inteiro(r.xpBicho), intervalo = inteiro(r.intervalo),
    xpHora = r.xpHora, falta = r.falta, faltamBichos = r.faltamBichos, tempo = inteiro(r.tempo),
    bichosDescanso = r.bichosDescanso, saqueBicho = inteiro(r.saqueBicho), lixoItens = n, lixoValor = valor,
  }
end

RC.aoMudarOpcao.contadorXp = function() RC.atualizarContador() end
RC.comandos.xp = function(resto)
  resto = (resto or ""):lower()
  if resto == "zerar" then
    dados().bichos = {}
    RC.atualizarContador()
    print(RC.COR .. "Bússola de Azeroth|r: contador de XP zerado. A média recomeça no próximo bicho.")
    return
  end
  RC.definirOpcao("contadorXp", not RC.opcao("contadorXp"))
  print(RC.COR .. "Bússola de Azeroth|r: contador de XP " .. (RC.opcao("contadorXp") and "ligado (arraste para mudar de lugar; /rafon xp zerar recomeça a média)." or "desligado. /rafon xp liga de novo."))
end
RC.ajudaExtra = (RC.ajudaExtra or "") .. ", /rafon xp"
