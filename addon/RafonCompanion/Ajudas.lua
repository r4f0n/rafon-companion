-- Bússola de Azeroth: AJUDAS NA TELA (versão 1.20)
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

-- "Valor secreto": o jogo esconde o número do addon (não dá nem para comparar)
local function secreto(v) return issecretvalue and issecretvalue(v) end

local function pctBruto(unidade, tipo)
  if tipo == "mana" then
    local max = UnitPowerMax and UnitPowerMax(unidade, 0) or 0
    if secreto(max) then RC.valoresEscondidos = true return nil end
    if max <= 0 then return 1 end
    local v = UnitPower(unidade, 0) or 0
    if secreto(v) then RC.valoresEscondidos = true return nil end
    return v / max
  end
  local max = UnitHealthMax and UnitHealthMax(unidade) or 0
  if secreto(max) then RC.valoresEscondidos = true return nil end
  if max <= 0 then return 1 end
  local v = UnitHealth(unidade) or 0
  if secreto(v) then RC.valoresEscondidos = true return nil end
  return v / max
end

-- Clientes novos podem esconder números de combate dos addons ("valores secretos"):
-- fazer conta com eles dá erro. Aqui, se não der para ler, devolve 1 (= "tudo bem")
-- e anota uma vez só, em vez de encher a lista de erros.
local avisouSegredo = false
local function pct(unidade, tipo)
  local ok, v = pcall(pctBruto, unidade, tipo)
  if ok and type(v) == "number" then return v end
  if ok and v == nil then return 1 end -- valor secreto já reconhecido: fica quieto, sem erro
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
  if slot >= 49 and slot <= 60 then return _G["MultiBarBottomRightButton" .. (slot - 48)] end
  if slot >= 61 and slot <= 72 then return _G["MultiBarBottomLeftButton" .. (slot - 60)] end
end

local function lugarDaMagia(nome)
  if not GetActionInfo then return nil end
  for _, faixa in ipairs({ { 1, 12 }, { 61, 72 }, { 49, 60 } }) do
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
  -- 1.49.1: em masmorra o jogo pode esconder o nome (valor secreto): não dá para usar como chave
  if issecretvalue and issecretvalue(nome) then nome = nil end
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
  print(RC.COR .. "Bússola de Azeroth|r: " .. texto)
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
  print(RC.COR .. "Bússola de Azeroth|r: " .. texto)
  RC.avisar("checklist" .. nivel, texto, "Interface\\Icons\\Spell_Holy_SurgeOfLight", 60)
end)

-- ---------- 10 + 11. Resumo da sessão e ouro por hora ----------
RC.ouvir("PLAYER_LOGIN", function()
  local ui = RafonCompanionDB.ui
  local s = ui and ui.ultimaSessao
  if s and RC.opcao("sessao") and not (RC.sessao and RC.sessao.continuou) then -- depois de /reload a sessão continua: sem resumo
    RC.depois(8, "resumo sessão", function()
      RC.avisar("ultimaSessao", RC.textoSessao(s, "Última sessão"), "Interface\\Icons\\INV_Misc_PocketWatch_01", 1e9)
    end)
  end
end)

function RC.ouroSessao()
  local ouroInicial = RC.sessao and RC.sessao.ouroInicial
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
  print(RC.COR .. "Bússola de Azeroth|r: " .. RC.textoSessao(RC.sessaoAtual(), "Esta sessão"))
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

-- ---------- Bonequinho do equipamento (nota de 0 a 100 por item) ----------
-- Modelo 3D do seu personagem + cada peça com uma nota para o SEU nível.
-- Nota = nível do item comparado ao seu (até 60) + qualidade (cinza -15, branco 0,
-- verde +20, azul +35, roxo +50) + atributos de Sacerdote (Int/Esp/Vig, até +15).
-- É uma régua do addon para comparar peças, não um número do jogo.
local SLOTS_BONECO = {
  esquerda = { { 1, "Cabeça" }, { 2, "Pescoço" }, { 3, "Ombros" }, { 15, "Costas" }, { 5, "Peito" }, { 9, "Pulsos" } },
  direita = { { 10, "Mãos" }, { 6, "Cintura" }, { 7, "Pernas" }, { 8, "Pés" }, { 11, "Dedo 1" }, { 12, "Dedo 2" } },
  baixo = { { 13, "Berloque 1" }, { 14, "Berloque 2" }, { 16, "Mão principal" }, { 17, "Mão secundária" }, { 18, "Varinha" } },
}
local SEMPRE_CONTA = { [1] = true, [3] = true, [5] = true, [6] = true, [7] = true, [8] = true, [9] = true, [10] = true, [15] = true, [16] = true, [17] = true, [18] = true }
local BONUS_QUALIDADE = { [0] = -15, [1] = 0, [2] = 20, [3] = 35, [4] = 50, [5] = 60 }
local COR_QUALIDADE = { [0] = { 0.6, 0.6, 0.6 }, [1] = { 1, 1, 1 }, [2] = { 0.12, 1, 0 }, [3] = { 0, 0.44, 0.87 }, [4] = { 0.64, 0.21, 0.93 }, [5] = { 1, 0.5, 0 } }

local function infoDoItem(link)
  local f = (C_Item and C_Item.GetItemInfo) or GetItemInfo
  if not f or not link then return nil end
  local nome, _, qualidade, nivelItem, _, _, _, _, local_ = f(link)
  if not nome then return nil end
  return { nome = nome, qualidade = qualidade or 1, nivelItem = nivelItem or 1, local_ = local_ or "" }
end

--- Nota de 0 a 100 de um item para o nível do personagem (nil se não der para ler)
function RC.notaItem(link, nivel)
  local i = infoDoItem(link)
  if not i then return nil end
  nivel = nivel or UnitLevel("player") or 1
  local base = math.min(1.2, i.nivelItem / (nivel + 3)) * 50
  local atrib = 0
  if not RC.outraClasse and RC.pontuacaoItem then atrib = math.min(15, (RC.pontuacaoItem(link) or 0) * 1.5) end
  local nota = math.floor(base + (BONUS_QUALIDADE[i.qualidade] or 0) + atrib + 0.5)
  return math.max(0, math.min(100, nota)), i
end

local function corDaNota(n)
  if n >= 65 then return "|cff5fd07a" elseif n >= 35 then return "|cfff2d04b" end
  return "|cffef6b6b"
end
RC.corDaNota = corDaNota

--- Nota geral e a pior peça. Anel, colar e berloque só contam se você estiver usando.
function RC.notaEquipamento()
  local nivel = UnitLevel("player") or 1
  local soma, n, pior, piorNota, porSlot = 0, 0, nil, 101, {}
  local principal = GetInventoryItemLink and GetInventoryItemLink("player", 16)
  local i16 = principal and infoDoItem(principal)
  local duasMaos = i16 and i16.local_ == "INVTYPE_2HWEAPON"
  for _, grupo in pairs(SLOTS_BONECO) do
    for _, s in ipairs(grupo) do
      local slot, nome = s[1], s[2]
      local link = GetInventoryItemLink and GetInventoryItemLink("player", slot)
      local nota = link and RC.notaItem(link, nivel) or 0
      porSlot[slot] = { nota = nota, link = link, nome = nome }
      local conta = (SEMPRE_CONTA[slot] or link) and not (slot == 17 and duasMaos)
      if conta then
        soma, n = soma + nota, n + 1
        if nota < piorNota then pior, piorNota = nome, nota end
      end
    end
  end
  return n > 0 and math.floor(soma / n + 0.5) or 0, pior, piorNota, porSlot
end

local boneco
local function criarBoneco()
  local ui = RafonCompanionDB.ui or {}
  RafonCompanionDB.ui = ui
  ui.boneco = ui.boneco or {}
  local pos = ui.boneco
  boneco = CreateFrame("Frame", "RafonBoneco", UIParent, BackdropTemplateMixin and "BackdropTemplate" or nil)
  boneco:SetSize(178, 238)
  if pos.ponto then
    boneco:SetPoint(pos.ponto, UIParent, pos.pontoRel or pos.ponto, pos.x or 0, pos.y or 0)
  elseif Minimap then
    boneco:SetPoint("TOP", Minimap, "BOTTOM", 0, -40) -- padrão: logo abaixo do minimapa
  else
    boneco:SetPoint("TOPRIGHT", UIParent, "TOPRIGHT", -12, -262)
  end
  boneco:SetFrameStrata("LOW")
  if boneco.SetBackdrop then
    boneco:SetBackdrop({ bgFile = "Interface\\Buttons\\WHITE8x8", edgeFile = "Interface\\Buttons\\WHITE8x8", edgeSize = 1 })
    boneco:SetBackdropColor(0.04, 0.07, 0.13, 0.80)
    boneco:SetBackdropBorderColor(0.89, 0.74, 0.36, 0.6)
  end
  boneco:SetMovable(true)
  boneco:EnableMouse(true)
  boneco:RegisterForDrag("LeftButton")
  boneco:SetScript("OnDragStart", function(self) self:StartMoving() end)
  boneco:SetScript("OnDragStop", function(self)
    self:StopMovingOrSizing()
    local p, _, pr, x, y = self:GetPoint()
    pos.ponto, pos.pontoRel, pos.x, pos.y = p, pr, x, y
  end)
  boneco.titulo = boneco:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
  boneco.titulo:SetPoint("TOP", 0, -28)
  -- Nome discreto + carinha (retrato redondo do personagem)
  boneco.nome = boneco:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  boneco.nome:SetPoint("TOP", 12, -8)
  boneco.nome:SetTextColor(0.89, 0.74, 0.36) -- dourado da Bússola de Azeroth (#E3BD5C)
  if boneco.nome.SetShadowOffset then -- sombra preta para ler no fundo escuro
    boneco.nome:SetShadowColor(0, 0, 0, 1)
    boneco.nome:SetShadowOffset(1, -1)
  end
  boneco.retrato = boneco:CreateTexture(nil, "ARTWORK")
  boneco.retrato:SetSize(20, 20)
  boneco.retrato:SetPoint("RIGHT", boneco.nome, "LEFT", -4, 0)
  boneco.dica = boneco:CreateFontString(nil, "OVERLAY", "GameFontDisableSmall")
  boneco.dica:SetPoint("BOTTOM", 0, 4)
  boneco.dica:SetWidth(170)

  boneco.modelo = CreateFrame("PlayerModel", nil, boneco)
  boneco.modelo:SetPoint("TOP", 0, -42)
  boneco.modelo:SetSize(110, 138)

  boneco.slots = {}
  local function criarSlot(slot, nome)
    local b = CreateFrame("Button", nil, boneco)
    b:SetSize(20, 20)
    b.fundo = b:CreateTexture(nil, "BACKGROUND")
    b.fundo:SetPoint("TOPLEFT", -1, 1)
    b.fundo:SetPoint("BOTTOMRIGHT", 1, -1)
    b.icone = b:CreateTexture(nil, "ARTWORK")
    b.icone:SetAllPoints()
    b.nota = b:CreateFontString(nil, "OVERLAY")
    if not (STANDARD_TEXT_FONT and b.nota:SetFont(STANDARD_TEXT_FONT, 9, "OUTLINE")) then b.nota:SetFontObject("GameFontHighlightSmall") end
    b.nota:SetPoint("BOTTOM", 0, -1)
    b.slot, b.nomeSlot = slot, nome
    b:SetScript("OnEnter", function(self)
      GameTooltip:SetOwner(self, "ANCHOR_LEFT")
      if self.link and GameTooltip.SetInventoryItem then
        GameTooltip:SetInventoryItem("player", self.slot)
      else
        GameTooltip:AddLine(self.nomeSlot .. ": vazio", 1, 1, 1)
      end
      GameTooltip:AddLine(RC.COR .. "Nota para o seu nível: |r" .. corDaNota(self.valor or 0) .. (self.valor or 0) .. "/100|r")
      if self.dur then
        local p = math.floor(self.dur.pct * 100 + 0.5)
        local cor = self.dur.estado == "quebrado" and RC.VERMELHO or self.dur.estado == "ruim" and RC.VERMELHO or self.dur.estado == "gasto" and "|cffff9933" or RC.VERDE
        GameTooltip:AddLine(RC.COR .. "Durabilidade: |r" .. cor .. self.dur.atual .. "/" .. self.dur.max .. " (" .. p .. "%)|r" .. (self.dur.estado ~= "ok" and "  - conserte no ferreiro" or ""))
      end
      GameTooltip:Show()
    end)
    b:SetScript("OnLeave", function() GameTooltip:Hide() end)
    boneco.slots[#boneco.slots + 1] = b
    return b
  end
  for i, s in ipairs(SLOTS_BONECO.esquerda) do criarSlot(s[1], s[2]):SetPoint("TOPLEFT", 6, -42 - (i - 1) * 23) end
  for i, s in ipairs(SLOTS_BONECO.direita) do criarSlot(s[1], s[2]):SetPoint("TOPRIGHT", -6, -42 - (i - 1) * 23) end
  for i, s in ipairs(SLOTS_BONECO.baixo) do criarSlot(s[1], s[2]):SetPoint("BOTTOMLEFT", 22 + (i - 1) * 27, 20) end
  RC.boneco = boneco
end

-- Durabilidade da peça (1.26.0): laranja quando gasta (50% ou menos), vermelha quando
-- muito gasta (20% ou menos) ou quebrada. Peça sem durabilidade (anel, colar...) = nil.
local COR_DURABILIDADE = { gasto = { 1, 0.6, 0.2 }, ruim = { 0.94, 0.25, 0.25 }, quebrado = { 0.94, 0.25, 0.25 } }
function RC.durabilidade(slot)
  if not GetInventoryItemDurability then return nil end
  local atual, max = GetInventoryItemDurability(slot)
  if type(atual) ~= "number" or type(max) ~= "number" or max <= 0 then return nil end
  local pct = atual / max
  local estado = (atual <= 0 and "quebrado") or (pct <= 0.2 and "ruim") or (pct <= 0.5 and "gasto") or "ok"
  return { atual = atual, max = max, pct = pct, estado = estado }
end

function RC.atualizarBoneco()
  if not boneco then return end
  if not RC.opcao("boneco") then boneco:Hide() return end
  boneco:Show()
  if boneco.modelo.SetUnit then boneco.modelo:SetUnit("player") end
  boneco.nome:SetText(RC.apelido())
  if SetPortraitTexture then SetPortraitTexture(boneco.retrato, "player") end
  local geral, pior, piorNota, porSlot = RC.notaEquipamento()
  boneco.titulo:SetText("Equipamento " .. corDaNota(geral) .. geral .. "/100|r")
  local dica = pior and piorNota < 65 and ("Trocar primeiro: " .. pior .. " (" .. piorNota .. ")") or "Tudo bom para o seu nível!"
  local consertar = 0
  for _, b in ipairs(boneco.slots) do
    local s = porSlot[b.slot] or {}
    b.link, b.valor = s.link, s.nota or 0
    local tex = GetInventoryItemTexture and GetInventoryItemTexture("player", b.slot)
    b.icone:SetTexture(tex or "Interface\\PaperDoll\\UI-Backpack-EmptySlot")
    b.icone:SetAlpha(s.link and 1 or 0.35)
    local _, info = nil, nil
    if s.link then _, info = RC.notaItem(s.link) end
    local dur = s.link and RC.durabilidade(b.slot) or nil
    b.dur = dur
    local corDur = dur and COR_DURABILIDADE[dur.estado]
    local c = corDur or COR_QUALIDADE[info and info.qualidade or -1] or { 0.25, 0.25, 0.3 }
    b.fundo:SetColorTexture(c[1], c[2], c[3], 0.9)
    -- o ícone também fica laranja/vermelho, como o bonequinho de durabilidade do jogo
    if corDur then b.icone:SetVertexColor(corDur[1], corDur[2] + 0.2, corDur[3] + 0.2) else b.icone:SetVertexColor(1, 1, 1) end
    if dur and dur.estado ~= "ok" and dur.estado ~= "gasto" then consertar = consertar + 1 end
    b.nota:SetText(s.link and (corDaNota(b.valor) .. b.valor .. "|r") or "")
  end
  if consertar > 0 then dica = RC.VERMELHO .. "Conserte no ferreiro: " .. consertar .. (consertar > 1 and " peças muito gastas" or " peça muito gasta") .. "|r" end
  boneco.dica:SetText(dica)
end
RC.ouvir("UPDATE_INVENTORY_DURABILITY", function() seguro("boneco", RC.atualizarBoneco) end)

RC.ouvir("PLAYER_LOGIN", function()
  seguro("criar boneco", criarBoneco)
  RC.depois(2, "boneco", RC.atualizarBoneco)
end)
RC.ouvir("PLAYER_EQUIPMENT_CHANGED", function() seguro("boneco", RC.atualizarBoneco) end)
RC.ouvir("PLAYER_LEVEL_UP", function() RC.depois(1, "boneco", RC.atualizarBoneco) end)
RC.ouvir("UNIT_MODEL_CHANGED", function(_, u) if u == "player" then seguro("boneco", RC.atualizarBoneco) end end)
RC.ouvir("PLAYER_REGEN_DISABLED", function() if boneco then boneco:SetAlpha(0.35) end end)
RC.ouvir("PLAYER_REGEN_ENABLED", function() if boneco then boneco:SetAlpha(1) end end)
RC.aoMudarOpcao.boneco = function() RC.atualizarBoneco() end
RC.comandos.boneco = function()
  RC.definirOpcao("boneco", not RC.opcao("boneco"))
  print(RC.COR .. "Bússola de Azeroth|r: bonequinho " .. (RC.opcao("boneco") and "ligado (arraste para mudar de lugar)." or "desligado. /rafon boneco liga de novo."))
end
RC.ajudaExtra = (RC.ajudaExtra or "") .. ", /rafon boneco, /rafon apelido <nome>"

--- Nome mostrado em cima do boneco: o apelido salvo ou o nome do personagem
-- Cada personagem tem o seu (ui.apelidos[chave]). O ui.apelido antigo (1.47 ou antes) era um só para a conta.
function RC.apelido()
  local ui = RafonCompanionDB.ui or {}
  local proprio = ui.apelidos and ui.apelidos[RC.chave()]
  if proprio and proprio ~= "" then return proprio end
  local nome = UnitName("player") or "?"
  local _, classe = UnitClass("player")
  if nome == "Rafon" then
    -- O Rafa tem dois "Rafon": o Sacerdote é o "Rafon Bruxo"; o outro usa o nome do jogo
    if classe ~= "PRIEST" then return nome end
    return (ui.apelido and ui.apelido ~= "") and ui.apelido or "Rafon Bruxo"
  end
  if ui.apelido and ui.apelido ~= "" then return ui.apelido end
  return nome
end
RC.comandos.apelido = function(resto)
  RafonCompanionDB.ui = RafonCompanionDB.ui or {}
  local ui = RafonCompanionDB.ui
  ui.apelidos = ui.apelidos or {}
  ui.apelidos[RC.chave()] = (resto and resto ~= "") and (resto:gsub("(%S)(%S*)", function(a, b) return a:upper() .. b end)) or nil
  RC.atualizarBoneco()
  print(RC.COR .. "Bússola de Azeroth|r: nome no boneco: " .. RC.apelido())
end

-- ---------- Minimapa quadrado e maior ----------
-- Só muda o visual do minimapa (formato, tamanho e zoom). Fora de combate.
-- O desenho do mapa do M não dá para pôr no minimapa: aqui ele fica quadrado, maior
-- e com o zoom mais aberto, mostrando mais da área.
local CONTORNOS_REDONDOS = { "MinimapBorder", "MinimapBorderTop", "MinimapCompassTexture", "MinimapNorthTag" }
local minimapaPendente = false
local borda

function RC.ajustarMinimapa(primeiraVez)
  if not Minimap then return end
  if InCombatLockdown and InCombatLockdown() then minimapaPendente = true return end
  minimapaPendente = false
  RafonCompanionDB.ui = RafonCompanionDB.ui or {}
  local ui = RafonCompanionDB.ui
  if not RC.opcao("minimapa") then
    -- volta ao redondo
    if Minimap.SetMaskTexture then Minimap:SetMaskTexture("Interface\\CharacterFrame\\TempPortraitAlphaMask") end
    if Minimap.SetScale then Minimap:SetScale(1) end
    for _, nome in ipairs(CONTORNOS_REDONDOS) do if _G[nome] and _G[nome].Show then _G[nome]:Show() end end
    if borda then borda:Hide() end
    GetMinimapShape = function() return "ROUND" end
    return
  end
  if Minimap.SetMaskTexture then Minimap:SetMaskTexture("Interface\\Buttons\\WHITE8x8") end
  if Minimap.SetScale then Minimap:SetScale(ui.minimapaEscala or 1.2) end
  for _, nome in ipairs(CONTORNOS_REDONDOS) do if _G[nome] and _G[nome].Hide then _G[nome]:Hide() end end
  if not borda then
    borda = CreateFrame("Frame", "RafonMinimapaBorda", Minimap, BackdropTemplateMixin and "BackdropTemplate" or nil)
    borda:SetPoint("TOPLEFT", -2, 2)
    borda:SetPoint("BOTTOMRIGHT", 2, -2)
    if borda.SetBackdrop then
      borda:SetBackdrop({ edgeFile = "Interface\\Buttons\\WHITE8x8", edgeSize = 2 })
      borda:SetBackdropBorderColor(0.89, 0.74, 0.36, 0.9)
    end
  end
  borda:Show()
  -- outros addons de ícone perguntam o formato do minimapa
  GetMinimapShape = function() return "SQUARE" end
  -- zoom mais aberto só na primeira vez da sessão (depois você usa a rodinha à vontade)
  if primeiraVez and Minimap.SetZoom then Minimap:SetZoom(0) end
end

RC.ouvir("PLAYER_LOGIN", function() RC.depois(1, "minimapa", function() RC.ajustarMinimapa(true) end) end)
RC.ouvir("PLAYER_REGEN_ENABLED", function() if minimapaPendente then seguro("minimapa", RC.ajustarMinimapa) end end)
RC.aoMudarOpcao.minimapa = function()
  RC.ajustarMinimapa()
  if RC.posicionarBotaoMinimapa then RC.posicionarBotaoMinimapa() end -- o botão segue a borda (redonda ou quadrada)
end
if Minimap and Minimap.EnableMouseWheel and not (Minimap.GetScript and Minimap:GetScript("OnMouseWheel")) then -- só se o jogo ainda não tiver zoom na rodinha
  Minimap:EnableMouseWheel(true)
  Minimap:SetScript("OnMouseWheel", function(self, delta)
    if not (self.GetZoom and self.SetZoom and self.GetZoomLevels) then return end
    local z = self:GetZoom() + (delta > 0 and 1 or -1)
    if z >= 0 and z < self:GetZoomLevels() then self:SetZoom(z) end
  end)
end

RC.comandos.minimapa = function(resto)
  RafonCompanionDB.ui = RafonCompanionDB.ui or {}
  local ui = RafonCompanionDB.ui
  local e = ui.minimapaEscala or 1.2
  if resto == "maior" then e = math.min(2, e + 0.1)
  elseif resto == "menor" then e = math.max(0.8, e - 0.1)
  else
    RC.definirOpcao("minimapa", not RC.opcao("minimapa"))
    print(RC.COR .. "Bússola de Azeroth|r: minimapa " .. (RC.opcao("minimapa") and "quadrado e maior." or "redondo de novo."))
    return
  end
  ui.minimapaEscala = math.floor(e * 10 + 0.5) / 10
  RC.ajustarMinimapa()
  print(RC.COR .. "Bússola de Azeroth|r: tamanho do minimapa " .. math.floor(ui.minimapaEscala * 100) .. "%. (/rafon minimapa maior | menor)")
end
RC.ajudaExtra = RC.ajudaExtra .. ", /rafon minimapa [maior|menor]"

-- ---------- 1.31.0: "VALE A PENA?" ----------
-- Quando um NPC oferece uma quest (ou você abre uma no diário), um quadrinho ao lado diz se ela
-- vale a pena AGORA, com os motivos. Regras combinadas com o Rafa (02/12/2026):
--   VALE A PENA: rota principal, OU no seu nível (de 2 abaixo a 2 acima: XP cheio), OU recompensa boa p/ Sacerdote
--   DEPOIS:      3 ou mais níveis acima (diz em que nível voltar)
--   PODE PULAR:  5 ou mais níveis abaixo e sem recompensa boa (rende pouco XP)
-- Quest fora do mapa do app: "o app ainda não conhece", sem selo. Só MOSTRA: pegar ou não é com você.
RC.SELOS = {
  vale = { titulo = "VALE A PENA AGORA", cor = "|cff4fbf86", r = 0.31, g = 0.75, b = 0.53, icone = "Interface\\RaidFrame\\ReadyCheck-Ready" },
  depois = { titulo = "DEIXE PARA DEPOIS", cor = "|cfff2b84b", r = 0.95, g = 0.72, b = 0.29, icone = "Interface\\RaidFrame\\ReadyCheck-Waiting" },
  pular = { titulo = "PODE PULAR", cor = "|cffa8b0c6", r = 0.66, g = 0.69, b = 0.78, icone = nil },
}

local function recompensaBoa(q)
  if RC.outraClasse then return nil end -- "boa" foi avaliado para Sacerdote
  for _, it in ipairs(q.rw or {}) do
    if it.b then return it.n end
  end
  return nil
end

local function naRotaDoDia(id)
  if not (RC.opcao("rota") and RC.rota) then return false end
  for _, p in ipairs(RC.rota().paradas or {}) do
    for _, a in ipairs(p.acoes) do if a.id == id then return true end end
  end
  return false
end

--- { selo = "vale"|"depois"|"pular"|nil, motivos = {...} } para a quest (id do Wowhead)
function RC.valeAPena(id)
  local q = id and RC.questDoRoteiro and RC.questDoRoteiro(id)
  if not q then return { motivos = { "O app ainda não conhece essa quest (fora do mapa). Mande um print para o Claude." } } end
  local nivel = UnitLevel("player") or 1
  local nv = q.nv or nivel
  local boa = recompensaBoa(q)
  local m = {}
  local selo
  if nv >= nivel + 3 then
    selo = "depois"
    m[#m + 1] = "Difícil agora (nível " .. nv .. "): volte no nível " .. math.max(nivel + 1, nv - 2) .. "."
  elseif q.p then
    selo = "vale"
    m[#m + 1] = "Rota principal da zona" .. (q.r and (" (passo " .. q.r .. ")") or "") .. "."
  elseif nv >= nivel - 2 then
    selo = "vale"
    m[#m + 1] = "Nível " .. nv .. " para você no " .. nivel .. ": XP cheio."
  elseif boa then
    selo = "vale"
  elseif nv <= nivel - 5 then
    selo = "pular"
    m[#m + 1] = "Rende pouco XP no seu nível (quest " .. nv .. ")."
  else
    selo = "vale"
    m[#m + 1] = "Nível " .. nv .. ": XP um pouco menor, mas ainda vale."
  end
  if not q.p and selo ~= "depois" then m[#m + 1] = "Opcional (fora da rota principal)." end
  if q.xp then m[#m + 1] = "+" .. RC.num(q.xp) .. " XP ao entregar." end
  if boa then m[#m + 1] = "Recompensa boa para você: " .. boa .. "." end
  if naRotaDoDia(q.id or id) then m[#m + 1] = "Fica perto: já está na sua Rota do dia." end
  return { selo = selo, motivos = m, nome = q.n }
end

-- Quadrinho ao lado da janela da quest
local quadroVale
local function criarQuadroVale()
  quadroVale = CreateFrame("Frame", "RafonValeAPena", UIParent, BackdropTemplateMixin and "BackdropTemplate" or nil)
  quadroVale:SetSize(240, 80)
  quadroVale:SetFrameStrata("DIALOG")
  if quadroVale.SetBackdrop then
    quadroVale:SetBackdrop({ bgFile = "Interface\\Buttons\\WHITE8x8", edgeFile = "Interface\\Buttons\\WHITE8x8", edgeSize = 2 })
    quadroVale:SetBackdropColor(0.04, 0.07, 0.13, 0.95)
  end
  quadroVale.icone = quadroVale:CreateTexture(nil, "OVERLAY")
  quadroVale.icone:SetSize(22, 22)
  quadroVale.icone:SetPoint("TOPLEFT", 10, -9)
  quadroVale.titulo = quadroVale:CreateFontString(nil, "OVERLAY", "GameFontNormalLarge")
  quadroVale.titulo:SetPoint("LEFT", quadroVale.icone, "RIGHT", 6, 0)
  quadroVale.texto = quadroVale:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  quadroVale.texto:SetPoint("TOPLEFT", 12, -38)
  quadroVale.texto:SetWidth(218)
  quadroVale.texto:SetJustifyH("LEFT")
  if quadroVale.texto.SetSpacing then quadroVale.texto:SetSpacing(2) end
  -- 1.32.3: X para fechar (pedido do Rafa). Fica fechado até aparecer outra quest.
  quadroVale.fechar = CreateFrame("Button", nil, quadroVale, "UIPanelCloseButton")
  quadroVale.fechar:SetSize(22, 22)
  quadroVale.fechar:SetPoint("TOPRIGHT", 0, 0)
  quadroVale.fechar:SetScript("OnClick", function() quadroVale:Hide() end)
  quadroVale:Hide()
  RC.quadroVale = quadroVale
end

--- Mostra o selo da quest ao lado da janela "ancora" (ou some, com id nil)
function RC.mostrarValeAPena(id, ancora)
  if not quadroVale then criarQuadroVale() end
  if not id or not RC.opcao("valeAPena") then quadroVale:Hide() return end
  local v = RC.valeAPena(id)
  local s = v.selo and RC.SELOS[v.selo]
  quadroVale.icone:SetShown(s ~= nil and s.icone ~= nil)
  if s and s.icone then quadroVale.icone:SetTexture(s.icone) end
  quadroVale.titulo:ClearAllPoints()
  if s and s.icone then quadroVale.titulo:SetPoint("LEFT", quadroVale.icone, "RIGHT", 6, 0) else quadroVale.titulo:SetPoint("TOPLEFT", 12, -12) end
  quadroVale.titulo:SetText(s and (s.cor .. s.titulo .. "|r") or (RC.CINZA .. "QUEST NOVA PARA O APP|r"))
  local linhas = {}
  for _, l in ipairs(v.motivos) do linhas[#linhas + 1] = "- " .. l end
  quadroVale.texto:SetText(table.concat(linhas, "\n"))
  if quadroVale.SetBackdropBorderColor then
    if s then quadroVale:SetBackdropBorderColor(s.r, s.g, s.b, 0.9) else quadroVale:SetBackdropBorderColor(0.66, 0.69, 0.78, 0.6) end
  end
  quadroVale:SetHeight(((quadroVale.texto.GetStringHeight and quadroVale.texto:GetStringHeight()) or (#linhas * 14)) + 50)
  quadroVale:ClearAllPoints()
  if RC.visivel(ancora) then
    quadroVale:SetPoint("TOPLEFT", ancora, "TOPRIGHT", 4, -20)
  else
    quadroVale:SetPoint("RIGHT", UIParent, "CENTER", -260, 120)
  end
  quadroVale:Show()
  RC.ultimoVale = v
end

-- NPC oferece a quest (janela de diálogo da quest)
local function idDaQuestOferecida() return GetQuestID and GetQuestID() or nil end
RC.ouvir("QUEST_DETAIL", function() RC.mostrarValeAPena(idDaQuestOferecida(), QuestFrame) end)
for _, ev in ipairs({ "QUEST_FINISHED", "QUEST_ACCEPTED", "GOSSIP_CLOSED" }) do
  RC.ouvir(ev, function() if quadroVale then quadroVale:Hide() end end)
end

-- Quest aberta no diário: confere a cada meio segundo a quest selecionada
local JANELAS_DIARIO = { "QuestLogFrame", "QuestMapFrame", "QuestLogDetailFrame" }
--- Janela aparecendo de verdade na tela. IsShown só olha a própria janela: o diário fica "ligado"
--- dentro do mapa fechado, e o quadrinho ficava preso na tela (1.32.3). IsVisible olha os pais também.
function RC.visivel(f)
  if type(f) ~= "table" then return false end
  if f.IsVisible then return f:IsVisible() and true or false end
  return f.IsShown ~= nil and f:IsShown() and true or false
end
local ultimoDiario
local function questSelecionadaNoDiario()
  if C_QuestLog and C_QuestLog.GetSelectedQuest then
    local id = C_QuestLog.GetSelectedQuest()
    if id and id > 0 then return id end
  end
  if GetQuestLogSelection and GetQuestLogTitle then
    local i = GetQuestLogSelection()
    if i and i > 0 then
      local _, _, _, cab, _, _, _, id = GetQuestLogTitle(i)
      if not cab and id and id > 0 then return id end
    end
  end
  return nil
end
function RC.conferirDiarioVale()
  if RC.visivel(QuestFrame) then return end -- o NPC já está mostrando
  local janela
  for _, nome in ipairs(JANELAS_DIARIO) do
    local f = _G[nome]
    if RC.visivel(f) then janela = f break end
  end
  if not janela then
    -- nem NPC nem diário na tela: o quadrinho não fica sobrando
    if quadroVale then quadroVale:Hide() end
    ultimoDiario = nil
    return
  end
  local id = questSelecionadaNoDiario()
  if id ~= ultimoDiario then
    ultimoDiario = id
    RC.mostrarValeAPena(id, janela)
  end
end
RC.ouvir("PLAYER_LOGIN", function()
  if C_Timer and C_Timer.NewTicker then
    C_Timer.NewTicker(0.5, function() seguro("vale a pena", RC.conferirDiarioVale) end)
  end
end)
RC.aoMudarOpcao.valeAPena = function(v) if not v and quadroVale then quadroVale:Hide() end end
