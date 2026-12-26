-- Bússola de Azeroth: DICAS NOS TOOLTIPS (Fase D)
-- Item: serve ou não para Sacerdote, comparado ao que você veste. Item de missão: não venda.
-- NPC: quais quests do roteiro ele dá ou recebe. Só MOSTRA.
local _, RC = ...
if not RC then return end

local seguro = RC.seguro
local OK = "|TInterface\\RaidFrame\\ReadyCheck-Ready:14|t "
local NAO = "|TInterface\\RaidFrame\\ReadyCheck-NotReady:14|t "
local ATENCAO = "|TInterface\\RaidFrame\\ReadyCheck-Waiting:14|t "

-- ---------- Regras de equipamento do Sacerdote (Classic) ----------
local CLASSE_ARMADURA, CLASSE_ARMA, CLASSE_MISSAO = 4, 2, 12
local ARMADURA_OK = { [0] = true, [1] = true } -- 0 diversos (anel, colar, berloque, mão secundária), 1 tecido
local ARMA_OK = { [10] = true, [19] = true, [4] = true, [15] = true } -- cajado, varinha, maça 1 mão, adaga

local SLOTS = {
  INVTYPE_HEAD = { 1 }, INVTYPE_NECK = { 2 }, INVTYPE_SHOULDER = { 3 }, INVTYPE_BODY = { 4 },
  INVTYPE_CHEST = { 5 }, INVTYPE_ROBE = { 5 }, INVTYPE_WAIST = { 6 }, INVTYPE_LEGS = { 7 },
  INVTYPE_FEET = { 8 }, INVTYPE_WRIST = { 9 }, INVTYPE_HAND = { 10 }, INVTYPE_FINGER = { 11, 12 },
  INVTYPE_TRINKET = { 13, 14 }, INVTYPE_CLOAK = { 15 }, INVTYPE_WEAPON = { 16 }, INVTYPE_2HWEAPON = { 16 },
  INVTYPE_WEAPONMAINHAND = { 16 }, INVTYPE_WEAPONOFFHAND = { 17 }, INVTYPE_HOLDABLE = { 17 },
  INVTYPE_SHIELD = { 17 }, INVTYPE_RANGED = { 18 }, INVTYPE_RANGEDRIGHT = { 18 }, INVTYPE_TABARD = { 19 },
}
RC.SLOTS = SLOTS

-- peso = quanto vale 1 ponto, comparado a 1 de Intelecto. É uma régua para comparar peças, não um número do jogo.
-- 1.49.2: cura, dano mágico e mana a cada 5 s entram na conta (antes, perder 26 de cura não aparecia).
--   soma = outro atributo que vale junto: "poder mágico" conta na cura E no dano
--   ou   = outro nome que o jogo pode usar para o MESMO atributo (vale o maior, para não contar duas vezes)
local ATRIBUTOS = {
  { chave = "ITEM_MOD_INTELLECT_SHORT", nome = "Int", peso = 1 },
  { chave = "ITEM_MOD_SPIRIT_SHORT", nome = "Esp", peso = 1 },
  { chave = "ITEM_MOD_STAMINA_SHORT", nome = "Vig", peso = 0.6 },
  { chave = "ITEM_MOD_SPELL_HEALING_DONE_SHORT", nome = "Cura", peso = 0.5, soma = "ITEM_MOD_SPELL_POWER_SHORT" },
  { chave = "ITEM_MOD_SPELL_DAMAGE_DONE_SHORT", nome = "Dano mágico", peso = 0.4, soma = "ITEM_MOD_SPELL_POWER_SHORT" },
  { chave = "ITEM_MOD_MANA_REGENERATION_SHORT", nome = "Mana/5s", peso = 2.5, ou = "ITEM_MOD_POWER_REGEN0_SHORT" },
  { chave = "RESISTANCE0_NAME", nome = "Armadura", peso = 0.02 },
}

local function infoItem(link)
  local f = (C_Item and C_Item.GetItemInfo) or GetItemInfo
  if not f or not link then return nil end
  local nome, _, _, _, nivelReq, _, _, _, local_, _, _, classe, subclasse = f(link)
  if not nome then return nil end
  return { nome = nome, nivelReq = nivelReq or 0, equip = local_ or "", classe = classe, subclasse = subclasse }
end

local function atributos(link)
  local f = (C_Item and C_Item.GetItemStats) or GetItemStats
  local r = {}
  if not f or not link then return r end
  local t = f(link) or {}
  for _, a in ipairs(ATRIBUTOS) do
    local v = t[a.chave] or 0
    if a.soma then v = v + (t[a.soma] or 0) end
    if a.ou then v = math.max(v, t[a.ou] or 0) end
    r[a.chave] = v
  end
  return r
end
RC.atributosItem = atributos

local function pontuacao(at)
  local s = 0
  for _, a in ipairs(ATRIBUTOS) do s = s + (at[a.chave] or 0) * a.peso end
  return s
end
RC.pontuacaoItem = function(link) return pontuacao(atributos(link)) end

--- Serve para Sacerdote? true / false / nil (não é equipamento)
function RC.servePraSacerdote(info)
  if not info or info.equip == "" or info.equip == "INVTYPE_BAG" or info.equip == "INVTYPE_AMMO" or info.equip == "INVTYPE_QUIVER" then return nil end
  if info.classe == CLASSE_ARMADURA then return ARMADURA_OK[info.subclasse] == true end
  if info.classe == CLASSE_ARMA then return ARMA_OK[info.subclasse] == true end
  return nil
end

--- Compara com o item vestido no mesmo lugar (anéis/berloques: com o mais fraco)
function RC.compararComVestido(link, info)
  local slots = SLOTS[info.equip]
  if not slots or not GetInventoryItemLink then return nil end
  local novo = atributos(link)
  local pior, piorLink, piorPont
  for _, s in ipairs(slots) do
    local vestido = GetInventoryItemLink("player", s)
    if vestido == link then return { mesmo = true } end
    local pont = vestido and pontuacao(atributos(vestido)) or -1
    if not piorPont or pont < piorPont then piorPont, piorLink, pior = pont, vestido, s end
  end
  if not piorLink then return { vazio = true, slot = pior } end
  local antigo = atributos(piorLink)
  local deltas = {}
  for _, a in ipairs(ATRIBUTOS) do
    local d = (novo[a.chave] or 0) - (antigo[a.chave] or 0)
    if d ~= 0 then deltas[#deltas + 1] = { nome = a.nome, d = d } end
  end
  return { diferenca = pontuacao(novo) - piorPont, deltas = deltas }
end

function RC.tooltipItem(tooltip, link)
  local info = infoItem(link)
  if not info then return end
  if info.classe == CLASSE_MISSAO then
    tooltip:AddLine(ATENCAO .. RC.COR .. "Item de missão: não venda nem destrua.|r")
    tooltip:Show()
    return
  end
  if RC.outraClasse then return end -- a análise "serve / não serve" é de Sacerdote
  local serve = RC.servePraSacerdote(info)
  if serve == nil then return end
  if not serve then
    tooltip:AddLine(NAO .. RC.VERMELHO .. "Não serve para Sacerdote. Venda no vendedor.|r")
    tooltip:Show()
    return
  end
  local nivel = UnitLevel("player") or 1
  local c = RC.compararComVestido(link, info)
  local linha
  if c and c.mesmo then
    linha = RC.CINZA .. "Rafon: você está usando este.|r"
  elseif c and c.vazio then
    linha = OK .. RC.VERDE .. "Serve para Sacerdote. Lugar vazio: equipe!|r"
  elseif c then
    local partes = {}
    for _, d in ipairs(c.deltas) do
      partes[#partes + 1] = (d.d > 0 and RC.VERDE .. "+" or RC.VERMELHO) .. d.d .. " " .. d.nome .. "|r"
    end
    local resumo = #partes > 0 and (" (" .. table.concat(partes, ", ") .. ")") or ""
    if c.diferenca > 0.01 then
      linha = OK .. RC.VERDE .. "Melhor que o seu" .. "|r" .. resumo
    elseif c.diferenca < -0.01 then
      linha = NAO .. RC.CINZA .. "Pior que o seu" .. "|r" .. resumo
    else
      linha = RC.CINZA .. "Igual ao seu" .. "|r" .. resumo
    end
  else
    linha = OK .. RC.VERDE .. "Serve para Sacerdote.|r"
  end
  if info.nivelReq > nivel then linha = linha .. RC.COR .. " - precisa do nível " .. info.nivelReq .. "|r" end
  tooltip:AddLine(linha)
  tooltip:Show()
end

-- ---------- NPCs: quests do roteiro ----------
local indiceNpc
local function montarIndice()
  indiceNpc = {}
  local d = RafonCompanionDados
  if not d then return end
  local function add(nome, tipo, valor)
    if not nome then return end
    indiceNpc[nome] = indiceNpc[nome] or { da = {}, recebe = {}, extra = {} }
    table.insert(indiceNpc[nome][tipo], valor)
  end
  for id, q in pairs(d.quests or {}) do
    add(q.da and q.da.n, "da", id)
    add(q.rc and q.rc.n, "recebe", id)
  end
  for _, e in ipairs(d.estalagens or {}) do add(e.npc and e.npc.n, "extra", "Estalagem: vincule a Pedra de Regresso aqui") end
  for _, v in ipairs(d.voos or {}) do add(v.npc and v.npc.n, "extra", "Mestre de voo: pegue este ponto de voo") end
  for _, t in ipairs(d.treinadores or {}) do add(t.n, "extra", "Treinador de Sacerdote: aprenda suas magias") end
end

function RC.tooltipNpc(tooltip, nome)
  if not nome then return end
  if not indiceNpc then montarIndice() end
  local e = indiceNpc[nome]
  if not e then return end
  local feitas = RC.concluidas()
  local noDiario = {}
  for _, x in ipairs(RC.roteiroNoDiario()) do noDiario[x.id] = x end
  local algo = false
  for _, id in ipairs(e.recebe) do
    local x = noDiario[id]
    if x then
      tooltip:AddLine((x.diario.completa and (OK .. RC.VERDE .. "Entregar: ") or (RC.COR .. "Recebe: ")) .. x.q.n .. "|r")
      algo = true
    end
  end
  for _, id in ipairs(e.da) do
    local q = RC.questDoRoteiro(id)
    local liberada = true
    for _, pre in ipairs(q.pre or {}) do
      if RC.questDoRoteiro(pre) and not feitas[pre] then liberada = false break end
    end
    if liberada and not feitas[id] and not noDiario[id] then
      tooltip:AddLine(RC.COR .. "Dá: |r" .. q.n .. RC.CINZA .. " [" .. (q.nv or "?") .. "]|r")
      algo = true
    end
  end
  for _, txt in ipairs(e.extra) do
    tooltip:AddLine(RC.AZUL .. txt .. "|r")
    algo = true
  end
  if algo then tooltip:Show() end
end

--- Mob que conta para uma quest do diário: "Quest: A ameaça dos troggs (3/8)"
function RC.tooltipMobQuest(tooltip, nome)
  if not nome or not RC.opcao("mobQuest") then return end
  local alvo = nome:lower()
  local semPlural = alvo:gsub("s$", "")
  local achou = false
  for _, q in ipairs(RC.diarioDeQuests()) do
    if not q.completa then
      for _, o in ipairs(q.objetivos or {}) do
        local t = (o.texto or ""):lower()
        if not o.feito and (t:find(alvo, 1, true) or (#semPlural >= 4 and t:find(semPlural, 1, true))) then
          local a, total = RC.contagemObjetivo(o)
          tooltip:AddLine(RC.COR .. "Quest: |r" .. q.titulo .. ((a and total) and (RC.CINZA .. " (" .. a .. "/" .. total .. ")|r") or ""))
          achou = true
          break
        end
      end
    end
  end
  if achou then tooltip:Show() end
end

-- ---------- Ganchos ----------
local function linkDoTooltip(tooltip, dados)
  if dados and dados.hyperlink then return dados.hyperlink end
  if tooltip.GetItem then
    local _, link = tooltip:GetItem()
    return link
  end
end

local function nomeDoTooltip(tooltip)
  if tooltip.GetUnit then
    local nome, unidade = tooltip:GetUnit()
    if unidade and UnitIsPlayer and UnitIsPlayer(unidade) then return nil end
    return nome
  end
  return UnitName and UnitName("mouseover")
end

RC.ouvir("PLAYER_LOGIN", function()
  if TooltipDataProcessor and TooltipDataProcessor.AddTooltipPostCall and Enum and Enum.TooltipDataType then
    TooltipDataProcessor.AddTooltipPostCall(Enum.TooltipDataType.Item, function(tooltip, dados)
      seguro("tooltip item", RC.tooltipItem, tooltip, linkDoTooltip(tooltip, dados))
    end)
    TooltipDataProcessor.AddTooltipPostCall(Enum.TooltipDataType.Unit, function(tooltip)
      local nome = nomeDoTooltip(tooltip)
      seguro("tooltip npc", RC.tooltipNpc, tooltip, nome)
      seguro("tooltip mob quest", RC.tooltipMobQuest, tooltip, nome)
    end)
  else
    for _, tt in ipairs({ GameTooltip, ItemRefTooltip }) do
      if tt and tt.HookScript then
        tt:HookScript("OnTooltipSetItem", function(self) seguro("tooltip item", RC.tooltipItem, self, linkDoTooltip(self)) end)
      end
    end
    if GameTooltip and GameTooltip.HookScript then
      GameTooltip:HookScript("OnTooltipSetUnit", function(self)
        local nome = nomeDoTooltip(self)
        seguro("tooltip npc", RC.tooltipNpc, self, nome)
        seguro("tooltip mob quest", RC.tooltipMobQuest, self, nome)
      end)
    end
  end
end)
