-- Rafon Companion: AJUDAS NA TELA (versão 1.20)
-- Vida baixa, mana baixa, lembrete de buffs, botão certo acende, "por que eu morri?",
-- lixo na bolsa, checklist ao subir de nível, resumo da sessão, ouro por hora,
-- avisos do parceiro e dicas nas magias.
-- Tudo só MOSTRA. Nada aperta botão, usa magia, vende ou anda por você.
-- Cada ajuda liga/desliga na aba Opções do painel (RC.opcao).
local _, RC = ...
if not RC then return end

local seguro = RC.seguro
local function agora() return (GetTime and GetTime()) or 0 end
local function emCombate() return (InCombatLockdown and InCombatLockdown()) or (UnitAffectingCombat and UnitAffectingCombat("player")) end

local function pctBruto(unidade, tipo)
  if tipo == "mana" then
    local max = UnitPowerMax and UnitPowerMax(unidade, 0) or 0
    if max <= 0 then return 1 end
    return (UnitPower(unidade, 0) or 0) / max
  end
  local max = UnitHealthMax and UnitHealthMax(unidade) or 0
  if max <= 0 then return 1 end
  return (UnitHealth(unidade) or 0) / max
end

-- Clientes novos podem esconder números de combate dos addons ("valores secretos"):
-- fazer conta com eles dá erro. Aqui, se não der para ler, devolve 1 (= "tudo bem")
-- e anota uma vez só, em vez de encher a lista de erros.
local avisouSegredo = false
local function pct(unidade, tipo)
  local ok, v = pcall(pctBruto, unidade, tipo)
  if ok and type(v) == "number" then return v end
  if not avisouSegredo then
    avisouSegredo = true
    RC.erro("vida/mana escondida pelo jogo", tostring(v))
  end
  return 1
end
RC.pctUnidade = pct

local function nomeDaMagia(id)
  if C_Spell and C_Spell.GetSpellName then return C_Spell.GetSpellName(id) end
  if GetSpellInfo then return (GetSpellInfo(id)) end
end

--- A unidade tem a aura (buff ou debuff) com esse nome?
local function temAura(unidade, nome, filtro)
  if not nome then return false end
  if C_UnitAuras and C_UnitAuras.GetAuraDataBySpellName then
    return C_UnitAuras.GetAuraDataBySpellName(unidade, nome, filtro) ~= nil
  end
  if AuraUtil and AuraUtil.FindAuraByName then return AuraUtil.FindAuraByName(nome, unidade, filtro) ~= nil end
  local f = (filtro and filtro:find("HARMFUL")) and UnitDebuff or UnitBuff
  if not f then return false end
  for i = 1, 40 do
    local n = f(unidade, i, filtro)
    if not n then break end
    if n == nome then return true end
  end
  return false
end
RC.temAura = temAura

-- Magias conhecidas por nome (id do maior grau), refeito quando o livro muda
local conhecidas
local function magiaConhecida(nome)
  if not conhecidas then
    conhecidas = {}
    for _, m in ipairs(RC.magiasConhecidas() or {}) do conhecidas[m.nome] = m.id end
  end
  return conhecidas[nome]
end
RC.ouvir("SPELLS_CHANGED", function() conhecidas = nil end)
RC.ouvir("LEARNED_SPELL_IN_SKILL_LINE", function() conhecidas = nil end)

local function membrosDoGrupo()
  local r = {}
  if not (IsInGroup and IsInGroup()) then return r end
  for i = 1, 4 do
    local u = "party" .. i
    if UnitExists and UnitExists(u) then r[#r + 1] = u end
  end
  return r
end
RC.membrosDoGrupo = membrosDoGrupo

-- ---------- 1 + 13. Vida baixa (sua e do parceiro) ----------
local alerta
local function criarAlerta()
  alerta = CreateFrame("Frame", "RafonAlertaVida", UIParent)
  alerta:SetAllPoints(UIParent)
  alerta:SetFrameStrata("BACKGROUND")
  if alerta.EnableMouse then alerta:EnableMouse(false) end
  local bordas = {}
  for _, lado in ipairs({ "TOP", "BOTTOM", "LEFT", "RIGHT" }) do
    local t = alerta:CreateTexture(nil, "BACKGROUND")
    t:SetColorTexture(0.85, 0.05, 0.05, 0.35)
    if lado == "TOP" or lado == "BOTTOM" then
      t:SetPoint(lado .. "LEFT") t:SetPoint(lado .. "RIGHT") t:SetHeight(28)
    else
      t:SetPoint("TOP" .. lado) t:SetPoint("BOTTOM" .. lado) t:SetWidth(28)
    end
    bordas[#bordas + 1] = t
  end
  alerta.bordas = bordas
  alerta.texto = alerta:CreateFontString(nil, "OVERLAY", "GameFontNormalHuge")
  alerta.texto:SetPoint("TOP", UIParent, "TOP", 0, -140)
  alerta:Hide()
  alerta:SetScript("OnUpdate", function(self)
    local a = 0.55 + 0.45 * math.abs(math.sin(agora() * 4))
    for _, t in ipairs(self.bordas) do t:SetAlpha(self.soParceiro and 0 or a) end
    self.texto:SetAlpha(a)
  end)
  RC.alertaVida = alerta
end

function RC.checarVida()
  if not alerta then return end
  local linhas = {}
  local eu = RC.opcao("vida") and not (UnitIsDeadOrGhost and UnitIsDeadOrGhost("player"))
  local p = pct("player")
  if eu and (p < 0.35 or (alerta.eu and p < 0.45)) then
    linhas[#linhas + 1] = RC.VERMELHO .. "SE CURA!|r"
    alerta.eu = true
  else
    alerta.eu = false
  end
  if RC.opcao("parceiro") then
    for _, u in ipairs(membrosDoGrupo()) do
      if not (UnitIsDeadOrGhost and UnitIsDeadOrGhost(u)) and pct(u) < 0.40 then
        linhas[#linhas + 1] = "|cff7fe08f" .. "CURE " .. (UnitName(u) or "o amigo"):upper() .. "!|r"
      end
    end
  end
  if #linhas > 0 then
    alerta.soParceiro = not alerta.eu
    alerta.texto:SetText(table.concat(linhas, "\n"))
    alerta:Show()
  else
    alerta:Hide()
  end
end

local function vidaMudou(_, unidade)
  if unidade == "player" or (unidade and unidade:match("^party%d$")) then seguro("vida", RC.checarVida) end
end
RC.ouvir("UNIT_HEALTH", vidaMudou)
RC.ouvir("UNIT_HEALTH_FREQUENT", vidaMudou)
RC.ouvir("UNIT_MAXHEALTH", vidaMudou)
RC.ouvir("PLAYER_DEAD", function() seguro("vida", RC.checarVida) end)
RC.ouvir("GROUP_ROSTER_UPDATE", function() seguro("vida", RC.checarVida) end)
RC.aoMudarOpcao.vida = function() RC.checarVida() end

-- ---------- 2 + 13. Mana baixa (sua e do parceiro), fora de combate ----------
local ultimaMana = 0
function RC.checarMana()
  if emCombate() then return end
  if RC.opcao("mana") and pct("player", "mana") < 0.30 and not (UnitIsDeadOrGhost and UnitIsDeadOrGhost("player")) then
    RC.avisar("mana", string.format("Mana baixa (%d%%). Pare e beba água antes da próxima luta.", math.floor(pct("player", "mana") * 100)), "Interface\\Icons\\INV_Drink_07", 90)
  end
  if RC.opcao("parceiro") then
    for _, u in ipairs(membrosDoGrupo()) do
      if (not UnitPowerType or UnitPowerType(u) == 0) and pct(u, "mana") < 0.20 then
        RC.avisar("manaParceiro" .. (UnitName(u) or u), (UnitName(u) or "Seu amigo") .. " está sem mana. Esperem ele beber antes de puxar.", "Interface\\Icons\\INV_Drink_07", 120)
      end
    end
  end
end
RC.ouvir("UNIT_POWER_UPDATE", function(_, unidade)
  if unidade ~= "player" and not (unidade and unidade:match("^party%d$")) then return end
  if agora() - ultimaMana < 3 then return end
  ultimaMana = agora()
  seguro("mana", RC.checarMana)
end)

-- ---------- 3. Lembrete de buffs (fora de combate) ----------
local BUFFS = {
  { magia = "Palavra de Poder: Fortitude", texto = "Fortitude acabou: renove (+Vida).", icone = "Interface\\Icons\\Spell_Holy_WordFortitude", amigo = true },
  { magia = "Fogo Interior", texto = "Fogo Interior acabou: ligue de novo (+Armadura).", icone = "Interface\\Icons\\Spell_Holy_InnerFire" },
}
function RC.checarBuffs()
  if not RC.opcao("buffs") or emCombate() then return end
  if (UnitIsDeadOrGhost and UnitIsDeadOrGhost("player")) or (UnitOnTaxi and UnitOnTaxi("player")) then return end
  for _, b in ipairs(BUFFS) do
    if magiaConhecida(b.magia) then
      if not temAura("player", b.magia, "HELPFUL") then RC.avisar("buff" .. b.magia, b.texto, b.icone, 120) end
      if b.amigo and RC.opcao("parceiro") then
        for _, u in ipairs(membrosDoGrupo()) do
          if not temAura(u, b.magia, "HELPFUL") then
            RC.avisar("buffAmigo" .. b.magia .. (UnitName(u) or u), (UnitName(u) or "Seu amigo") .. " está sem " .. b.magia .. ": passe nele também.", b.icone, 180)
          end
        end
      end
    end
  end
end
local ultimoBuff = 0
RC.ouvir("UNIT_AURA", function(_, unidade)
  if unidade ~= "player" then return end
  if agora() - ultimoBuff < 5 then return end
  ultimoBuff = agora()
  RC.depois(1, "buffs", RC.checarBuffs)
end)

-- ---------- 4. Botão certo acende (só ilumina; quem aperta é você) ----------
local function botaoDoLugar(slot)
  if slot >= 1 and slot <= 12 then return _G["ActionButton" .. slot] end
  if slot >= 61 and slot <= 72 then return _G["MultiBarBottomLeftButton" .. (slot - 60)] end
end

local function lugarDaMagia(nome)
  if not GetActionInfo then return nil end
  for _, faixa in ipairs({ { 1, 12 }, { 61, 72 } }) do
    for slot = faixa[1], faixa[2] do
      local tipo, id = GetActionInfo(slot)
      if tipo == "spell" and id and nomeDaMagia(id) == nome then return slot end
    end
  end
end

local function pronta(nome)
  local id = magiaConhecida(nome)
  if not id then return false end
  if C_Spell and C_Spell.GetSpellCooldown then
    local cd = C_Spell.GetSpellCooldown(id)
    return not cd or (cd.duration or 0) <= 1.6
  end
  if GetSpellCooldown then
    local _, dur = GetSpellCooldown(id)
    return (dur or 0) <= 1.6
  end
  return true
end

--- Qual magia faz mais sentido agora (ou nil). Só sugestão.
function RC.magiaSugerida()
  if not (UnitExists and UnitExists("target")) or (UnitIsDead and UnitIsDead("target")) then return nil end
  if not (UnitCanAttack and UnitCanAttack("player", "target")) then return nil end
  local vida, mana, alvo = pct("player"), pct("player", "mana"), pct("target")
  local almaFraca = nomeDaMagia(6788) -- "Alma Enfraquecida" (vem depois do Escudo)
  if vida < 0.40 then
    if pronta("Palavra de Poder: Escudo") and not temAura("player", "Palavra de Poder: Escudo", "HELPFUL") and not temAura("player", almaFraca, "HARMFUL") then
      return "Palavra de Poder: Escudo"
    end
    for _, cura in ipairs({ "Cura Célere", "Cura", "Cura Inferior" }) do
      if magiaConhecida(cura) then return cura end
    end
  end
  local temVarinha = (HasWandEquipped and HasWandEquipped()) and magiaConhecida("Disparar")
  if temVarinha and (alvo <= 0.25 or mana < 0.25) then return "Disparar" end
  if magiaConhecida("Palavra Sombria: Dor") and not temAura("target", "Palavra Sombria: Dor", "HARMFUL|PLAYER") and alvo > 0.25 then
    return "Palavra Sombria: Dor"
  end
  if pronta("Impacto Mental") and mana >= 0.25 then return "Impacto Mental" end
  if temVarinha then return "Disparar" end
  if magiaConhecida("Punição") then return "Punição" end
end

local acesoEm
local function apagar()
  if acesoEm and rawget(acesoEm, "rafonBrilho") then rawget(acesoEm, "rafonBrilho"):Hide() end
  acesoEm = nil
end

local botaoCertoQuebrou = false
function RC.atualizarBotaoCerto()
  if not RC.opcao("botaoCerto") or botaoCertoQuebrou then apagar() return end
  -- se o jogo esconder auras/vida em combate, desliga só nesta sessão (anota uma vez)
  local ok, magia = pcall(RC.magiaSugerida)
  if not ok then
    botaoCertoQuebrou = true
    RC.erro("botão certo desligado nesta sessão", tostring(magia))
    apagar()
    return
  end
  local slot = magia and lugarDaMagia(magia)
  local b = slot and botaoDoLugar(slot)
  if b ~= acesoEm then apagar() end
  if not b then return end
  local brilho = rawget(b, "rafonBrilho")
  if not brilho and b.CreateTexture then
    brilho = b:CreateTexture(nil, "OVERLAY")
    brilho:SetTexture("Interface\\Buttons\\CheckButtonHilight")
    if brilho.SetBlendMode then brilho:SetBlendMode("ADD") end
    brilho:SetAllPoints(b)
    rawset(b, "rafonBrilho", brilho)
  end
  if brilho then
    brilho:SetAlpha(0.55 + 0.45 * math.abs(math.sin(agora() * 5)))
    brilho:Show()
  end
  acesoEm = b
  RC.botaoAceso = magia
end

-- ---------- 5. Por que eu morri? ----------
-- Sem o registro de combate (o jogo proíbe addons de usar o COMBAT_LOG_EVENT_UNFILTERED).
-- Anota só o que é permitido: os inimigos que você mirou nesta luta e a sua mana.
local inimigosDaLuta, ordemInimigos = {}, {}
local manaAntes = 1

local function anotarInimigo()
  if not RC.opcao("morte") then return end
  if not (UnitExists and UnitExists("target")) then return end
  if not (UnitCanAttack and UnitCanAttack("player", "target")) then return end
  local nome = UnitName("target")
  if nome and not inimigosDaLuta[nome] then
    inimigosDaLuta[nome] = true
    ordemInimigos[#ordemInimigos + 1] = nome
  end
  manaAntes = pct("player", "mana")
end
RC.anotarInimigo = anotarInimigo
RC.ouvir("PLAYER_TARGET_CHANGED", function() seguro("morte alvo", anotarInimigo) end)
RC.ouvir("PLAYER_REGEN_DISABLED", function()
  inimigosDaLuta, ordemInimigos = {}, {}
  seguro("morte alvo", anotarInimigo)
end)
RC.ouvir("UNIT_POWER_UPDATE", function(_, unidade)
  if unidade == "player" and emCombate() then manaAntes = pct("player", "mana") end
end)

function RC.explicarMorte()
  local quantos = #ordemInimigos
  local dica
  if quantos >= 3 then
    dica = "Você lutou com " .. quantos .. " inimigos nesta luta. Puxe um por vez: Dor de longe e espere ele vir."
  elseif manaAntes < 0.15 then
    dica = "A mana acabou. Termine os mobs com a varinha e beba antes de cada luta."
  else
    dica = "Use o Escudo ANTES de apanhar e, se apertar, o Clarão ou o Grito para fugir."
  end
  local contra = ""
  if quantos > 0 then
    contra = "Você morreu lutando contra " .. table.concat(ordemInimigos, ", ", 1, math.min(3, quantos)) .. (quantos > 3 and "..." or "") .. ". "
  else
    contra = "Você morreu. "
  end
  local texto = contra .. dica
  inimigosDaLuta, ordemInimigos = {}, {}
  return texto, quantos
end

RC.ouvir("PLAYER_DEAD", function()
  if not RC.opcao("morte") then return end
  local texto = RC.explicarMorte()
  RC.ultimaMorte = texto
  print(RC.COR .. "Rafon Companion|r: " .. texto)
  RC.avisar("morte" .. math.floor(agora()), texto, "Interface\\Icons\\Ability_Rogue_FeignDeath", 1)
end)

-- ---------- 8. Lixo na bolsa ----------
function RC.lixoNaBolsa()
  local n, valor = 0, 0
  if not (C_Container and C_Container.GetContainerItemInfo) then return n, valor end
  local f = (C_Item and C_Item.GetItemInfo) or GetItemInfo
  for bolsa = 0, 4 do
    for slot = 1, (RC.slotsDaBolsa and RC.slotsDaBolsa(bolsa) or 0) do
      local i = C_Container.GetContainerItemInfo(bolsa, slot)
      if i and i.quality == 0 and not i.hasNoValue then
        n = n + 1
        local preco = f and select(11, f(i.itemID or i.hyperlink)) or 0
        valor = valor + (preco or 0) * (i.stackCount or 1)
      end
    end
  end
  return n, valor
end

function RC.dinheiroCurto(cobre)
  cobre = math.floor(cobre or 0)
  local o, p, c = math.floor(cobre / 10000), math.floor((cobre % 10000) / 100), cobre % 100
  local partes = {}
  if o > 0 then partes[#partes + 1] = o .. "o" end
  if p > 0 then partes[#partes + 1] = p .. "p" end
  if c > 0 or #partes == 0 then partes[#partes + 1] = c .. "c" end
  return table.concat(partes, " ")
end

RC.ouvir("MERCHANT_SHOW", function()
  if not RC.opcao("lixo") then return end
  local n, valor = RC.lixoNaBolsa()
  if n > 0 then
    RC.avisar("lixo", string.format("Você tem %d item(ns) cinza na bolsa (valem %s). Venda aqui: clique direito em cada um.", n, RC.dinheiroCurto(valor)), "Interface\\Icons\\INV_Misc_Coin_02", 20)
  end
end)

-- ---------- 9. Checklist ao subir de nível ----------
function RC.checklistNivel(nivel)
  local itens, vistos = {}, {}
  for _, m in ipairs((RafonCompanionDados and RafonCompanionDados.magias) or {}) do
    if m.nv == nivel and m.n and not vistos[m.n] then
      vistos[m.n] = true
      itens[#itens + 1] = m.n
    end
  end
  local passos = {}
  if #itens > 0 then passos[#passos + 1] = "Treinar: " .. table.concat(itens, ", ") end
  if nivel >= 10 then passos[#passos + 1] = "Gastar 1 ponto de talento (N)" end
  if RC.outraClasse then
    passos[#passos + 1] = "Passar no treinador da sua classe"
  else
    passos[#passos + 1] = "Depois do treinador: /rafon barra"
  end
  local texto = "Nível " .. nivel .. "! "
  for i, p in ipairs(passos) do texto = texto .. i .. ") " .. p .. "  " end
  return texto
end

RC.ouvir("PLAYER_LEVEL_UP", function(_, nivel)
  if not RC.opcao("nivel") then return end
  nivel = tonumber(nivel) or UnitLevel("player")
  local texto = RC.checklistNivel(nivel)
  print(RC.COR .. "Rafon Companion|r: " .. texto)
  RC.avisar("checklist" .. nivel, texto, "Interface\\Icons\\Spell_Holy_SurgeOfLight", 60)
end)

-- ---------- 10 + 11. Resumo da sessão e ouro por hora ----------
local ouroInicial
RC.ouvir("PLAYER_LOGIN", function()
  ouroInicial = GetMoney and GetMoney() or 0
  local ui = RafonCompanionDB.ui
  local s = ui and ui.ultimaSessao
  if s and RC.opcao("sessao") then
    RC.depois(8, "resumo sessão", function()
      RC.avisar("ultimaSessao", RC.textoSessao(s, "Última sessão"), "Interface\\Icons\\INV_Misc_PocketWatch_01", 1e9)
    end)
  end
end)

function RC.ouroSessao()
  if not (ouroInicial and GetMoney) then return 0 end
  return GetMoney() - ouroInicial
end

function RC.ouroPorHora()
  local seg = RC.duracaoSessao and RC.duracaoSessao() or 0
  if seg < 300 then return 0 end
  return math.floor(RC.ouroSessao() / (seg / 3600))
end

function RC.textoSessao(s, titulo)
  local min = math.floor((s.dur or 0) / 60)
  local tempo = min >= 60 and string.format("%dh%02d", math.floor(min / 60), min % 60) or (min .. " min")
  local ouro = (s.ouro or 0) >= 0 and ("+" .. RC.dinheiroCurto(s.ouro or 0)) or ("-" .. RC.dinheiroCurto(-(s.ouro or 0)))
  return string.format("%s: %s - +%s XP - %d quests - %d morte(s) - %s", titulo, tempo, RC.num and RC.num(s.xp or 0) or (s.xp or 0), s.quests or 0, s.mortes or 0, ouro)
end

function RC.sessaoAtual()
  local se = RC.sessao or {}
  return { dur = RC.duracaoSessao and RC.duracaoSessao() or 0, xp = se.xp or 0, quests = se.quests or 0, mortes = se.mortes or 0, ouro = RC.ouroSessao() }
end

RC.ouvir("PLAYER_LOGOUT", function()
  RafonCompanionDB.ui = RafonCompanionDB.ui or {}
  RafonCompanionDB.ui.ultimaSessao = RC.sessaoAtual()
end)

RC.comandos.sessao = function()
  print(RC.COR .. "Rafon Companion|r: " .. RC.textoSessao(RC.sessaoAtual(), "Esta sessão"))
end

-- ---------- 15. Dicas nas magias (balão do mouse) ----------
local DICAS = {
  ["Palavra de Poder: Escudo"] = "Use ANTES de apanhar. Depois vem a Alma Enfraquecida e não dá para repetir logo.",
  ["Renovar"] = "Cura aos poucos. Bom para completar a vida entre lutas ou no seu amigo.",
  ["Cura Inferior"] = "Cura direta e barata. Use quando a vida cair.",
  ["Cura"] = "Cura grande, mais lenta e cara. Use quando der tempo de lançar.",
  ["Cura Célere"] = "Cura rápida e cara. Só em emergência.",
  ["Dissipar Magia"] = "Tira efeito mágico ruim de você ou do amigo.",
  ["Curar Doença"] = "Tira doença (aquele dano que vai caindo com o tempo).",
  ["Desvanecer"] = "Os mobs esquecem você por um tempo. Bom quando o amigo deve segurar o mob.",
  ["Artista da Fuga"] = "Solta você quando ficar preso ou lento.",
  ["Palavra de Poder: Fortitude"] = "Mais vida. Passe em você e no amigo antes de caçar.",
  ["Fogo Interior"] = "Mais armadura. Ligue antes de caçar.",
  ["Eureca!"] = "8 s de 10% mais dano/cura e 10% menos mana. Guarde para luta difícil.",
  ["Palavra Sombria: Dor"] = "Dano aos poucos. A primeira magia em todo mob.",
  ["Impacto Mental"] = "Dano forte. Use sempre que estiver pronto.",
  ["Punição"] = "Dano sagrado. Gasta bastante mana: prefira a varinha.",
  ["Disparar"] = "Varinha: dano sem gastar mana. Termine os mobs com ela.",
  ["Açoite Mental"] = "Dano contínuo enquanto você canaliza, e deixa o alvo lento.",
  ["Fogo Sagrado"] = "Dano alto que ainda queima o alvo por um tempo.",
  ["Clarão Desconcertante"] = "Confunde até 5 inimigos por 3 s. Qualquer dano quebra.",
  ["Grito Psíquico"] = "Os inimigos perto fogem com medo. Use para escapar.",
  ["Ressurreição"] = "Revive um jogador morto (fora de combate).",
}
RC.DICAS = DICAS

function RC.tooltipMagia(tooltip, id)
  if not RC.opcao("dicas") or not id then return end
  local dica = DICAS[nomeDaMagia(id) or ""]
  if dica then
    tooltip:AddLine(RC.COR .. "Dica: |r" .. dica, 1, 1, 1, true)
    tooltip:Show()
  end
end

RC.ouvir("PLAYER_LOGIN", function()
  criarAlerta()
  if TooltipDataProcessor and TooltipDataProcessor.AddTooltipPostCall and Enum and Enum.TooltipDataType and Enum.TooltipDataType.Spell then
    TooltipDataProcessor.AddTooltipPostCall(Enum.TooltipDataType.Spell, function(tooltip, dados)
      seguro("dica magia", RC.tooltipMagia, tooltip, dados and dados.id)
    end)
  elseif GameTooltip and GameTooltip.HookScript then
    GameTooltip:HookScript("OnTooltipSetSpell", function(self)
      local _, id = self:GetSpell()
      seguro("dica magia", RC.tooltipMagia, self, id)
    end)
  end
  -- Botão certo: confere 3x por segundo (é só uma luz no botão)
  if C_Timer and C_Timer.NewTicker then
    C_Timer.NewTicker(0.3, function() seguro("botão certo", RC.atualizarBotaoCerto) end)
  end
end)

RC.ouvir("PLAYER_REGEN_ENABLED", function()
  RC.depois(2, "mana", RC.checarMana)
  RC.depois(3, "buffs", RC.checarBuffs)
end)
RC.ouvir("PLAYER_TARGET_CHANGED", function() seguro("botão certo", RC.atualizarBotaoCerto) end)
RC.aoMudarOpcao.botaoCerto = function() RC.atualizarBotaoCerto() end
RC.ajudaExtra = (RC.ajudaExtra or "") .. ", /rafon sessao"
