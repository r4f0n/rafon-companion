-- Rafon Companion: SESSÃO (XP/hora, quests e mortes da sessão; histórico de sessões)
-- Só ANOTA. Nada de automatizar.
local _, RC = ...
if not RC then return end

local sessao = { inicio = nil, xp = 0, quests = 0, mortes = 0, nivelInicial = nil }
RC.sessao = sessao

local ultimoXp, ultimoMax, ultimoNivel

local function agora() return (GetTime and GetTime()) or 0 end

function RC.xpPorHora()
  if not sessao.inicio then return 0 end
  local horas = (agora() - sessao.inicio) / 3600
  if horas < (1 / 60) then return 0 end -- menos de 1 min: ainda sem média
  return math.floor(sessao.xp / horas)
end

function RC.duracaoSessao()
  if not sessao.inicio then return 0 end
  return math.floor(agora() - sessao.inicio)
end

RC.ouvir("PLAYER_LOGIN", function()
  sessao.inicio = agora()
  sessao.comecouEm = time()
  ultimoXp, ultimoMax, ultimoNivel = UnitXP("player"), UnitXPMax("player"), UnitLevel("player")
  sessao.nivelInicial = ultimoNivel
end)

RC.ouvir("PLAYER_XP_UPDATE", function()
  local xp, max, nivel = UnitXP("player"), UnitXPMax("player"), UnitLevel("player")
  if ultimoXp then
    local ganho
    if nivel > (ultimoNivel or nivel) then
      ganho = (ultimoMax - ultimoXp) + xp -- passou de nível no meio
    else
      ganho = xp - ultimoXp
    end
    if ganho > 0 then sessao.xp = sessao.xp + ganho end
  end
  ultimoXp, ultimoMax, ultimoNivel = xp, max, nivel
end)

RC.ouvir("QUEST_TURNED_IN", function() sessao.quests = sessao.quests + 1 end)
RC.ouvir("PLAYER_DEAD", function() sessao.mortes = sessao.mortes + 1 end)
