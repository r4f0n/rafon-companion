-- Rafon Companion: DUPLA NO JOGO (versão 1.20)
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
