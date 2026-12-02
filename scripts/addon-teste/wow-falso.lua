-- Imitação mínima da API do WoW (Classic) para testar o addon fora do jogo.
-- Só para testes: valores fixos de um Gnomo Sacerdote nível 11 em Thelsamar.

_SAIDA = {}
print = function(...)
  local partes = {}
  for i = 1, select("#", ...) do partes[#partes + 1] = tostring(select(i, ...)) end
  _SAIDA[#_SAIDA + 1] = table.concat(partes, " ")
end
time = os.time
date = os.date
GetTime = function() return _AGORA or 1000 end
_AGORA = 1000
strtrim = function(s) return (s:gsub("^%s+", ""):gsub("%s+$", "")) end
format = string.format
floor = math.floor
wipe = function(t) for k in pairs(t) do t[k] = nil end return t end
tinsert = table.insert
unpack = table.unpack
SlashCmdList = {}
BOOKTYPE_SPELL = "spell"
SOUNDKIT = { RAID_WARNING = 8959, IG_QUEST_LOG_OPEN = 875 }
PlaySound = function() _SOM = (_SOM or 0) + 1 end
UIParent = nil

-- ---------- Quadros (frames) ----------
_FRAMES = {}
-- Simula um cliente que não conhece alguns eventos (no WoW isso gera erro)
_EVENTOS_DESCONHECIDOS = { QUEST_REMOVED = true }
local function novoObjeto(tipo, nome)
  local f = { _tipo = tipo, _nome = nome, _scripts = {}, _eventos = {}, _shown = true, _texto = "", _w = 200, _h = 100, _pontos = {} }
  local mt = {}
  mt.__index = function(t, k)
    if k == "SetScript" then return function(self, ev, fn) self._scripts[ev] = fn end end
    if k == "HookScript" then return function(self, ev, fn) self._scripts[ev] = fn end end
    if k == "GetScript" then return function(self, ev) return self._scripts[ev] end end
    if k == "RegisterEvent" then return function(self, ev) if _EVENTOS_DESCONHECIDOS[ev] then error('Attempt to register unknown event: ' .. ev) end self._eventos[ev] = true end end
    if k == "UnregisterEvent" then return function(self, ev) self._eventos[ev] = nil end end
    if k == "Show" then return function(self) self._shown = true end end
    if k == "Hide" then return function(self) self._shown = false end end
    if k == "IsShown" or k == "IsVisible" then return function(self) return self._shown end end
    if k == "SetShown" then return function(self, v) self._shown = v and true or false end end
    if k == "SetText" then return function(self, v) self._texto = v end end
    if k == "GetText" then return function(self) return self._texto end end
    if k == "SetFormattedText" then return function(self, fmt, ...) self._texto = string.format(fmt, ...) end end
    if k == "GetWidth" then return function(self) return self._w end end
    if k == "GetHeight" then return function(self) return self._h end end
    if k == "SetSize" then return function(self, w, h) self._w, self._h = w, h end end
    if k == "SetWidth" then return function(self, w) self._w = w end end
    if k == "SetHeight" then return function(self, h) self._h = h end end
    if k == "GetPoint" then return function(self) return "CENTER", nil, "CENTER", 0, 0 end end
    if k == "GetCenter" then return function(self) return 100, 100 end end
    if k == "GetEffectiveScale" or k == "GetScale" then return function() return 1 end end
    if k == "GetStringWidth" then return function(self) return #(self._texto or "") * 6 end end
    if k == "GetName" then return function(self) return self._nome end end
    if k == "GetParent" then return function(self) return self._pai end end
    if k == "CreateFontString" then return function(self, n) local o = novoObjeto("FontString", n); o._pai = self; return o end end
    if k == "CreateTexture" then return function(self, n) local o = novoObjeto("Texture", n); o._pai = self; return o end end
    if k == "GetNumLines" then return function() return 0 end end
    if k == "IsMouseOver" then return function() return false end end
    if k == "GetChildren" then return function() return nil end end
    if k == "GetZoom" then return function() return 0 end end
    if k == "SetAttribute" then return function(self, a, v) local t = rawget(self, "_attr") or {} rawset(self, "_attr", t) t[a] = v end end
    if k == "GetAttribute" then return function(self, a) local t = rawget(self, "_attr") return t and t[a] end end
    if k == "SetValue" then return function(self, v) self._valor = v end end
    if k == "SetMinMaxValues" then return function(self, a, b) self._min, self._max = a, b end end
    if k == "SetStatusBarColor" then return function(self, r, g, b) self._cor = { r, g, b } end end
    if k:match("^Get") or k:match("^Is") or k:match("^Has") then return function() return nil end end
    return function(self) return self end
  end
  return setmetatable(f, mt)
end

CreateFrame = function(tipo, nome, pai, modelo)
  local f = novoObjeto(tipo, nome)
  f._pai = pai
  f._modelo = modelo
  _FRAMES[#_FRAMES + 1] = f
  if nome then _G[nome] = f end
  return f
end
UIParent = novoObjeto("Frame", "UIParent")
Minimap = novoObjeto("Minimap", "Minimap")
WorldMapFrame = novoObjeto("Frame", "WorldMapFrame")
WorldMapFrame.ScrollContainer = novoObjeto("Frame", "ScrollContainer")
WorldMapFrame.ScrollContainer.Child = novoObjeto("Frame", "ScrollChild")
GameTooltip = novoObjeto("GameTooltip", "GameTooltip")
_TOOLTIP_LINHAS = {}
GameTooltip.AddLine = function(self, t) _TOOLTIP_LINHAS[#_TOOLTIP_LINHAS + 1] = t end
GameTooltip.AddDoubleLine = function(self, a, b) _TOOLTIP_LINHAS[#_TOOLTIP_LINHAS + 1] = a .. " " .. b end
ItemRefTooltip = novoObjeto("GameTooltip", "ItemRefTooltip")

_TIMERS = {}
C_Timer = {
  After = function(s, fn) _TIMERS[#_TIMERS + 1] = fn end,
  NewTicker = function(s, fn) _TICKERS = _TICKERS or {}; _TICKERS[#_TICKERS + 1] = fn; return { Cancel = function() end } end,
}
function _rodarTimers()
  local lista = _TIMERS
  _TIMERS = {}
  for _, fn in ipairs(lista) do fn() end
  for _, fn in ipairs(_TICKERS or {}) do fn() end
end
function _disparar(evento, ...)
  for _, f in ipairs(_FRAMES) do
    if f._eventos[evento] and f._scripts.OnEvent then f._scripts.OnEvent(f, evento, ...) end
  end
end

-- ---------- Personagem ----------
_NIVEL = 11
_XP = 2345
UnitName = function(u) if u == "player" then return "Rafon" end return _ALVO_NOME end
UnitExists = function(u) return u == "player" or (u == "mouseover" and _ALVO_NOME ~= nil) end
UnitIsPlayer = function(u) return u == "player" end
GetRealmName = function() return "Forever" end
GetBuildInfo = function() return "1.60.1", "71139", "Nov 1 2026", 16001 end
UnitClass = function() return "Sacerdote", "PRIEST" end
UnitRace = function() return "Gnomo", "Gnome" end
UnitFactionGroup = function() return "Alliance" end
UnitLevel = function() return _NIVEL end
UnitXP = function() return _XP end
UnitXPMax = function() return 8700 end
GetXPExhaustion = function() return 4200 end
GetMoney = function() return 15432 end
GetRealZoneText = function() return "Loch Modan" end
GetSubZoneText = function() return "Thelsamar" end
GetBindLocation = function() return "Kharanos" end
IsResting = function() return false end
UnitIsDeadOrGhost = function() return false end
InCombatLockdown = function() return false end
UnitAffectingCombat = function() return false end

-- ---------- Quests ----------
_CONCLUIDAS = { [179] = true, [170] = true, [233] = true, [413] = true, [414] = true }
GetQuestsCompleted = function() local t = {} for k, v in pairs(_CONCLUIDAS) do t[k] = v end return t end
C_QuestLog = { IsQuestFlaggedCompleted = function(id) return _CONCLUIDAS[id] == true end }
_DIARIO = {
  { "Loch Modan", 0, nil, true, false, nil, nil, nil },
  { "Caça ao rato", 11, nil, false, false, nil, nil, 416, objetivos = { { "Orelha de Ratatúnel: 7/12", "item", false } } },
  { "Uma tarefa do Montanhista Lançatroz", 15, nil, false, false, 1, nil, 1339, objetivos = {} },
}
GetNumQuestLogEntries = function() return #_DIARIO, #_DIARIO - 1 end
GetQuestLogTitle = function(i) local q = _DIARIO[i] if not q then return nil end return q[1], q[2], q[3], q[4], q[5], q[6], q[7], q[8] end
GetNumQuestLeaderBoards = function(i) local q = _DIARIO[i] return q and q.objetivos and #q.objetivos or 0 end
GetQuestLogLeaderBoard = function(j, i) local o = _DIARIO[i].objetivos[j] return o[1], o[2], o[3] end
GetQuestLogIndexByID = function(id) for i, q in ipairs(_DIARIO) do if q[8] == id then return i end end return 0 end
SelectQuestLogEntry = function() end

-- ---------- Talentos, magias, habilidades ----------
UnitCharacterPoints = function() return 1 end
GetNumTalentTabs = function() return 3 end
GetTalentTabInfo = function(i) return ({ "Disciplina", "Sagrado", "Magia Sombria" })[i], "", 0, "" end
GetNumTalents = function(aba) return aba == 1 and 1 or 0 end
GetTalentInfo = function(aba, t) return "Especialização em Varinha", "", 1, 2, 1, 5 end
_MAGIAS = { { 2050, "Cura Inferior", "Grau 1" }, { 1243, "Palavra de Poder: Fortitude", "Grau 1" }, { 589, "Palavra Sombria: Dor", "Grau 1" }, { 17, "Palavra de Poder: Escudo", "Grau 1" } }
GetNumSpellTabs = function() return 1 end
GetSpellTabInfo = function() return "Geral", "", 0, #_MAGIAS end
GetSpellBookItemName = function(slot) local m = _MAGIAS[slot] return m[2], m[3] end
GetSpellBookItemInfo = function(slot) return "SPELL", _MAGIAS[slot][1] end
IsSpellKnown = function(id) for _, m in ipairs(_MAGIAS) do if m[1] == id then return true end end return false end
GetNumSkillLines = function() return 2 end
GetSkillLineInfo = function(i) if i == 1 then return "Profissões", true end return "Primeiros Socorros", false, nil, 45, 0, 0, 75 end

-- ---------- Mapa e posição (Fase C) ----------
CreateVector2D = function(x, y) return { x = x, y = y, GetXY = function(self) return self.x, self.y end } end
_POS = { mapa = 1432, x = 0.30, y = 0.45 }
_FRENTE = 0
C_Map = {
  GetBestMapForUnit = function() return _POS.mapa end,
  GetPlayerMapPosition = function(m) return CreateVector2D(_POS.x, _POS.y) end,
  -- conversão simples: norte diminui quando y cresce; oeste diminui quando x cresce
  GetWorldPosFromMapPos = function(m, v) local x, y = v:GetXY() return 0, CreateVector2D((1 - y) * 3000, (1 - x) * 2000) end,
}
GetPlayerFacing = function() return _FRENTE end
GetCVar = function(k) return "0" end
hooksecurefunc = function(t, nome, fn) end
WorldMapFrame.GetMapID = function() return 1432 end
WorldMapFrame.IsShown = function() return true end
-- ---------- Itens (Fase D) ----------
_ITENS = {
  ["item:robeNova"] = { "Toga do Aprendiz", 1, 5, 3, "INVTYPE_ROBE", 4, 1, { ITEM_MOD_INTELLECT_SHORT = 5, ITEM_MOD_SPIRIT_SHORT = 2, RESISTANCE0_NAME = 20 } },
  ["item:robeVelha"] = { "Toga Gasta", 1, 1, 1, "INVTYPE_ROBE", 4, 1, { ITEM_MOD_INTELLECT_SHORT = 2, ITEM_MOD_SPIRIT_SHORT = 3, RESISTANCE0_NAME = 15 } },
  ["item:espada"] = { "Espada Enferrujada", 1, 5, 3, "INVTYPE_WEAPON", 2, 7, {} },
  ["item:orelha"] = { "Orelha de Ratatúnel", 1, 1, 1, "", 12, 0, {} },
  ["item:anel"] = { "Anel de Cobre", 2, 12, 12, "INVTYPE_FINGER", 4, 0, { ITEM_MOD_STAMINA_SHORT = 3 } },
}
GetItemInfo = function(link)
  local i = _ITENS[link]
  if not i then return nil end
  return i[1], link, i[2], i[3], i[4], "", "", 1, i[5], "", 0, i[6], i[7]
end
GetItemStats = function(link) return _ITENS[link] and _ITENS[link][8] or {} end
_VESTIDO = { [5] = "item:robeVelha" }
GetInventoryItemLink = function(u, slot) return _VESTIDO[slot] end
-- ---------- Bolsas (Fase E) ----------
_LIVRES = 10
_BOLSA = { [0] = { 4536, nil, 2672 } } -- pão (comida), vazio, item qualquer
GetContainerNumFreeSlots = function(b) if b == 0 then return _LIVRES end return 0 end
GetContainerNumSlots = function(b) return b == 0 and #_BOLSA[0] or 0 end
GetContainerItemID = function(b, s) return _BOLSA[b] and _BOLSA[b][s] end
GetItemSpell = function(id) if id == 4536 then return "Comer", 433 end return nil end
-- ---------- Fase F: bolsa com item de missão, reputações ----------
_ITENS[2672] = { "Carne Fibrosa de Lobo", 1, 5, 1, "", 7, 0, {} }
_ITENS[4536] = { "Maçã Brilhante", 1, 5, 1, "", 0, 0, {} }
_ITENS[9999] = { "Orelha de Ratatúnel", 1, 1, 1, "", 12, 0, {} }
_BOLSA[0][4] = 9999
GetContainerItemInfo = function(b, s) local id = _BOLSA[b] and _BOLSA[b][s] if not id then return nil end return "", (id == 9999 and 7 or 1) end
GetNumFactions = function() return 2 end
GetFactionInfo = function(i)
  if i == 1 then return "Aliança", "", 0, 0, 0, 0, false, false, true end
  return "Altaforja", "", 5, 3000, 9000, 4200, false, false, false
end
-- ---------- Barra de ações e cursor (/rafon barra) ----------
_BARRA = { [1] = { "spell", 585 }, [61] = { "macro", 5 } }
_CURSOR = nil
GetActionInfo = function(slot) local a = _BARRA[slot] if a then return a[1], a[2] end return nil end
PickupSpell = function(id) _CURSOR = { "spell", id } end
PickupItem = function(id) _CURSOR = { "item", id } end
PickupMacro = function(id) _CURSOR = { "macro", id } end
PickupAction = function(slot) _CURSOR = _BARRA[slot] _BARRA[slot] = nil end
PlaceAction = function(slot) local antigo = _BARRA[slot] _BARRA[slot] = _CURSOR _CURSOR = antigo end
ClearCursor = function() _CURSOR = nil end
C_Container = C_Container or {}
C_Container.PickupContainerItem = function(b, s) local id = _BOLSA[b] and _BOLSA[b][s] if id then _CURSOR = { "item", id } end end