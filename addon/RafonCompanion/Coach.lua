-- Bússola de Azeroth: COACH NO JOGO (Fase E)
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
  if aviso.SetClampedToScreen then aviso:SetClampedToScreen(true) end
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

-- 1.32.2: a faixa ficava em cima da seta (as duas no topo da tela). Com a seta na tela,
-- a faixa aparece logo abaixo dos textos dela; sem a seta, no topo como antes.
function RC.posicionarAviso()
  if not aviso then return end
  aviso:ClearAllPoints()
  local s = RC.seta
  if s and s.quadro and s.quadro.IsShown and s.quadro:IsShown() and s.info then
    aviso:SetPoint("TOP", s.info, "BOTTOM", 0, -12)
    RC.avisoAncora = "seta"
  else
    aviso:SetPoint("TOP", UIParent, "TOP", 0, -48)
    RC.avisoAncora = "topo"
  end
end

function RC.mostrarProximoAviso()
  local a = table.remove(fila, 1)
  if not a or not aviso then return end
  seguro("posição do aviso", RC.posicionarAviso)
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
  print(RC.COR .. "Bússola de Azeroth|r: avisos silenciados por " .. horas .. "h. /rafon avisos para voltar.")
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

--- Pontos de verdade em cada talento (nó do jogo -> pontos), lidos agora. nil se o cliente não tiver o sistema novo
function RC.pontosPorNo()
  local a = RC.lerArvoreTalentos and seguro("arvore", RC.lerArvoreTalentos)
  if not a or not a.nos or #a.nos == 0 then return nil end
  local m = {}
  for _, n in ipairs(a.nos) do m[n.id] = n.pontos or 0 end
  return m
end

--- Próximo passo da build olhando os pontos de verdade (não depende da ordem em que você gastou).
--- Devolve passo, índice, pontosPorNo. Sem nós na build (dados antigos) devolve nil.
function RC.passoDaBuild()
  local d = RafonCompanionDados
  if not d or not d.build or not d.build[1] or not d.build[1].no then return nil end
  local ranks = RC.pontosPorNo()
  if not ranks then return nil end
  for i, passo in ipairs(d.build) do
    if passo.no and (ranks[passo.no] or 0) < passo.p then return passo, i, ranks end
  end
  return nil, nil, ranks
end

--- Talentos com mais pontos do que a build manda (pontos "fora da build")
function RC.foraDaBuild(ranks)
  local d = RafonCompanionDados
  local plano, nomes = {}, {}
  for _, p in ipairs((d and d.build) or {}) do
    if p.no then
      plano[p.no] = math.max(plano[p.no] or 0, p.p)
      nomes[p.no] = p.t
    end
  end
  local fora = {}
  local a = RC.lerArvoreTalentos and seguro("arvore", RC.lerArvoreTalentos)
  for _, n in ipairs((a and a.nos) or {}) do
    local extra = (n.pontos or 0) - (plano[n.id] or 0)
    if extra > 0 then fora[#fora + 1] = { nome = n.nome or nomes[n.id] or "?", pontos = extra } end
  end
  return fora
end

local function proximoTalento()
  local d = RafonCompanionDados
  local livres = UnitCharacterPoints and UnitCharacterPoints("player")
  if livres == nil then
    -- cliente 1.60: pontos livres vêm do sistema novo de talentos
    local t = RC.talentos and RC.talentos()
    livres = t and t.livres or 0
  end
  if not d or livres <= 0 then return nil, livres end
  -- 1.30: com a árvore do jogo, o próximo passo vem dos pontos de verdade (build do WoW Forever)
  local passo = RC.passoDaBuild and RC.passoDaBuild()
  if passo then return passo, livres end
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

-- ---------- "Agora faça": o que fazer e QUANDO, em ordem de prioridade (aba Coach) ----------
local function treinadorMaisPerto()
  local d = RafonCompanionDados
  local melhor, melhorDist
  for _, t in ipairs((d and d.treinadores) or {}) do
    local dist = RC.direcaoPara and RC.direcaoPara(t)
    if dist and (not melhorDist or dist < melhorDist) then melhor, melhorDist = t, dist end
  end
  return melhor, melhorDist
end

--- Treinador na mesma zona da estalagem da sua Pedra de Regresso?
local function treinadorPelaPedra()
  local d = RafonCompanionDados
  local pedra = GetBindLocation and GetBindLocation() or ""
  if pedra == "" or not d then return nil end
  for _, e in ipairs(d.estalagens or {}) do
    if e.n and e.n:find(pedra, 1, true) and e.npc then
      for _, t in ipairs(d.treinadores or {}) do
        if t.m and t.m == e.npc.m then return t, pedra end
      end
    end
  end
end

function RC.acoesAgora()
  local acoes, vistos = {}, {}
  local function add(prio, texto, quando, chave)
    if chave then
      if vistos[chave] then return end
      vistos[chave] = true
    end
    acoes[#acoes + 1] = { p = prio, i = #acoes, texto = texto, quando = quando }
  end
  local nivel = UnitLevel("player") or 1

  -- Quests prontas: entregar agora se estiver perto; senão, quando passar por lá
  for _, e in ipairs(RC.roteiroNoDiario and RC.roteiroNoDiario() or {}) do
    if e.diario.completa and e.q.rc then
      local dist = RC.direcaoPara and RC.direcaoPara(e.q.rc)
      if dist and dist < 400 then
        add(1, "Entregue " .. e.q.n .. " para " .. (e.q.rc.n or "?") .. ".", "Agora: está a " .. math.floor(dist) .. " jardas.", "q" .. e.id)
      else
        add(6, "Entregue " .. e.q.n .. " para " .. (e.q.rc.n or "?") .. ".", "Quando passar por " .. (e.q.rc.zn or "lá") .. ". Não vale a viagem só por ela.", "q" .. e.id)
      end
    end
  end

  -- Talento
  local t, livres = proximoTalento()
  if livres and livres > 0 then
    add(2, "Gaste " .. livres .. " ponto(s) de talento" .. (t and (": " .. t.t .. " (" .. t.p .. ")") or "") .. ".", "Agora: abra os talentos (tecla N). É de graça e deixa você mais forte.")
  end

  -- Treinador
  local m = magiasPendentes()
  local usouPedraParaTreinar = false
  if #m > 0 then
    -- uma linha por magia (o grau mais alto que falta), essenciais primeiro
    local porNome, ordem, essencial = {}, {}, false
    for _, x in ipairs(m) do
      if x.e then essencial = true end
      if not porNome[x.n] then
        porNome[x.n] = x
        ordem[#ordem + 1] = x.n
      elseif (x.g or 0) > (porNome[x.n].g or 0) then
        porNome[x.n] = x
      end
    end
    local nomes = {}
    for i = 1, math.min(3, #ordem) do
      local x = porNome[ordem[i]]
      nomes[#nomes + 1] = x.n .. (x.g and (" " .. x.g) or "")
    end
    local resto = #ordem > 3 and (" e mais " .. (#ordem - 3)) or ""
    local tr, distTr = treinadorMaisPerto()
    local quando
    if distTr and distTr < 300 then
      quando = "Agora: o treinador " .. (tr.n or "") .. " está a " .. math.floor(distTr) .. " jardas."
    else
      local trPedra, pedra = treinadorPelaPedra()
      if trPedra then
        quando = "Ao terminar as quests daqui, use a Pedra de Regresso (" .. pedra .. "): o treinador " .. (trPedra.n or "") .. " fica lá."
        usouPedraParaTreinar = true
      else
        quando = "Na próxima vez que for a Kharanos ou Altaforja (Bairro Místico)."
      end
    end
    add(essencial and 2 or 4, "Aprenda magias no treinador: " .. table.concat(nomes, ", ") .. resto .. ".", quando)
  end

  -- Bolsa
  local livre = espacoLivre()
  if livre <= 2 then add(3, "Bolsa quase cheia (" .. livre .. " livres): venda os itens cinza.", "No próximo vendedor (estalagem ou ferreiro).") end

  -- Próxima quest difícil demais para o nível
  local passo = RC.proximoPasso and RC.proximoPasso()
  if passo and (passo.q.nv or 0) >= nivel + 3 then
    add(3, passo.q.n .. " é nível " .. passo.q.nv .. " e você está no " .. nivel .. ": arriscado sozinho.", "Faça antes as quests do seu nível, ou peça ajuda a alguém.")
  end

  -- XP descansado
  local descansado = GetXPExhaustion and GetXPExhaustion() or 0
  if descansado and descansado > 0 then
    add(5, "Você tem " .. RC.num(descansado) .. " de XP descansado: matar monstros dá XP em dobro.", "Agora: aproveite matando os monstros das quests.")
  end

  -- Pedra de Regresso
  local pedraTexto = verificarPedra()
  if pedraTexto then
    add(5, pedraTexto, usouPedraParaTreinar and "Primeiro use a Pedra para treinar (acima). Na volta, vincule aqui." or "Quando passar pela estalagem desta zona.")
  end

  -- Ponto de voo por perto
  local v, distV = voosPorPerto()
  if v then add(4, "Pegue o ponto de voo com " .. (v.npc.n or "o mestre de voo") .. ".", "Agora: fica a " .. math.floor(distV) .. " jardas.") end

  -- Comida e água
  if nivel >= 5 and not temComidaOuAgua() then
    add(5, "Compre comida e água com o estalajadeiro.", "Antes de sair para a próxima área.")
  end

  -- Base: seguir o roteiro
  if passo then
    local verbo = (passo.acao == "pegar" and "Pegue ") or (passo.acao == "entregar" and "Entregue ") or "Continue "
    add(7, verbo .. passo.q.n .. ".", "Siga a aba Quest e a seta.", "q" .. passo.id)
  end

  table.sort(acoes, function(a, b)
    if a.p ~= b.p then return a.p < b.p end
    return a.i < b.i
  end)
  return acoes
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
  print(RC.COR .. "Bússola de Azeroth|r: avisos ligados.")
end
RC.comandos.som = function()
  cfg.som = cfg.som == false
  print(RC.COR .. "Bússola de Azeroth|r: som dos avisos " .. (cfg.som and "ligado" or "desligado") .. ".")
end
RC.ajudaExtra = (RC.ajudaExtra or "") .. ", /rafon silenciar, /rafon avisos, /rafon som"

-- ---------- /rafon barra: organiza a barra de ações por categoria ----------
-- Aprovado pelo Rafa (29/11/2026): só roda quando ELE digita o comando, só fora de combate,
-- guarda a barra antes e /rafon barra desfazer volta tudo. É só arrumação visual:
-- o addon não usa magia, não ataca e não joga por você.

-- Pedido do Rafa: CURA embaixo (barra principal, teclas 1 a =) e DANO no meio
-- (barra inferior esquerda, ações 61 a 72). Lugares de magias que ainda não aprendeu ficam
-- vazios, já reservados para quando aprender.
-- 1.33.0 (pedido do Rafa, 03/12/2026): ordem que ele já usava na barra de baixo
-- (Cura, Cura forte, Escudo, Renovar), Varinha e Dor nos lugares onde ele pôs as teclas Q e E,
-- e a barra de cima (inferior direita, 49 a 60) só para consumíveis.
local LAYOUT = {
  -- Barra de baixo: cura, defesa, buffs e consumíveis
  { slot = 1, magia = "Cura Inferior" },
  { slot = 2, magia = "Cura" }, -- nível 16
  { slot = 3, magia = "Palavra de Poder: Escudo" },
  { slot = 4, magia = "Renovar" },
  { slot = 5, magia = "Cura Célere" }, -- nível 20
  { slot = 6, magia = "Dissipar Magia" }, -- nível 18
  { slot = 7, magia = "Curar Doença" }, -- nível 14
  { slot = 8, magia = "Desvanecer" },
  { slot = 9, magiaId = 20589 }, -- Artista da Fuga (racial de gnomo)
  { slot = 10, magia = "Palavra de Poder: Fortitude" },
  { slot = 11, consumivel = "comida" },
  { slot = 12, consumivel = "agua" },
  -- Barra do meio: dano e controle (+ fora de combate no fim)
  { slot = 61, magiaId = 5019 }, -- Disparar (varinha), tecla Q do Rafa
  { slot = 62, magia = "Palavra Sombria: Dor" }, -- tecla E do Rafa
  { slot = 63, magia = "Punição" },
  { slot = 64, magia = "Impacto Mental" },
  { slot = 65, magia = "Açoite Mental" }, -- nível 20 (talento de Sombra)
  { slot = 66, magia = "Fogo Sagrado" }, -- nível 20
  { slot = 67, magia = "Grito Psíquico" }, -- nível 14
  { slot = 68, magiaId = 1277455 }, -- Clarão Desconcertante (Forever, nível 10, conferida no Wowhead Forever)
  { slot = 69, magiaId = 1259823 }, -- Eureca! (racial de gnomo no Forever, conferida no Wowhead Forever)
  { slot = 70, magia = "Fogo Interior" },
  { slot = 71, magia = "Ressurreição" }, -- tecla R do Rafa
  { slot = 72, itemId = 6948 }, -- Pedra de Regresso
  -- Barra de cima: só consumíveis. Sem o item na bolsa, o lugar NÃO é apagado
  -- (o resto da barra de cima é seu; só some magia repetida de outra barra).
  { slot = 49, consumivel = "vida", manter = true },
  { slot = 50, consumivel = "mana", manter = true },
  { slot = 51, consumivel = "bandagem", manter = true },
}
-- Barra de cima inteira: só tira dela magia que já está em outra barra (repetida)
local BARRA_DE_CIMA = { 49, 60 }
RC.LAYOUT_BARRA = LAYOUT

local function nomeDaMagia(id)
  if C_Spell and C_Spell.GetSpellName then return C_Spell.GetSpellName(id) end
  if GetSpellInfo then return (GetSpellInfo(id)) end
end

local function grauNumero(g)
  return tonumber(tostring(g or ""):match("(%d+)")) or 0
end

--- Maior grau conhecido de cada magia, pelo nome (como o jogo mostra)
local function magiasPorNome()
  local r = {}
  for _, m in ipairs(RC.magiasConhecidas() or {}) do
    local atual = r[m.nome]
    if not atual or grauNumero(m.grau) > grauNumero(atual.grau) then r[m.nome] = m end
  end
  return r
end

local function pegarMagia(id)
  if C_Spell and C_Spell.PickupSpell then C_Spell.PickupSpell(id) return true end
  if PickupSpell then PickupSpell(id) return true end
  return false
end

local function pegarItemDaBolsa(bolsa, slot)
  if C_Container and C_Container.PickupContainerItem then C_Container.PickupContainerItem(bolsa, slot) return true end
  if PickupContainerItem then PickupContainerItem(bolsa, slot) return true end
  return false
end

local function pegarItemPorId(id)
  if C_Item and C_Item.PickupItem then C_Item.PickupItem(id) return true end
  if PickupItem then PickupItem(id) return true end
  return false
end

--- Acha na bolsa: comida, água ou um item específico
local function acharNaBolsa(filtro)
  for bolsa = 0, 4 do
    for slot = 1, (RC.slotsDaBolsa and RC.slotsDaBolsa(bolsa) or 0) do
      local id = RC.itemDaBolsa(bolsa, slot)
      if id and filtro(id) then return bolsa, slot, id end
    end
  end
end

local function tipoConsumivel(id)
  -- cliente novo: GetItemSpell mudou para C_Item.GetItemSpell
  local lerMagia = GetItemSpell or (C_Item and C_Item.GetItemSpell)
  local magia = lerMagia and lerMagia(id)
  magia = magia and magia:lower() or ""
  if magia:find("beb") or magia:find("drink") then return "agua" end
  -- 1.33.0: poções e bandagem, pelo nome do efeito do item (PT ou EN). Não achou? fica nil.
  if magia:find("mana") then return "mana" end
  if magia:find("socorro") or magia:find("first aid") or magia:find("bandag") then return "bandagem" end
  if magia:find("cura") or magia:find("heal") then return "vida" end
  if magia:find("com") or magia:find("food") then return "comida" end
  return nil
end

local function colocar(slot)
  if PlaceAction then PlaceAction(slot) end
  if ClearCursor then ClearCursor() end -- o que estava no lugar volta para o cursor: descarta
end

--- Organiza. Devolve quantos lugares foram preenchidos ou nil + motivo.
function RC.organizarBarra()
  if InCombatLockdown and InCombatLockdown() then return nil, "Saia do combate primeiro." end
  if not (PlaceAction and GetActionInfo) then return nil, "Este cliente não permite arrumar a barra por addon." end
  if RC.outraClasse then return nil, "o /rafon barra por enquanto só conhece as magias de Sacerdote. Sua barra não foi mexida." end
  local db = RafonCompanionDB
  db.ui = db.ui or {}
  -- cópia da barra atual (só dos lugares que vamos mexer)
  local copia = {}
  local function copiar(slot)
    local tipo, id = GetActionInfo(slot)
    copia[slot] = { tipo = tipo or "vazio", id = id }
  end
  for _, l in ipairs(LAYOUT) do copiar(l.slot) end
  for slot = BARRA_DE_CIMA[1], BARRA_DE_CIMA[2] do copiar(slot) end
  db.ui.barraCopia = { quando = time(), acoes = copia }

  local magias = magiasPorNome()
  -- nível em que cada magia sai no treinador (dados conferidos do app)
  local nivelDaMagia = {}
  for _, m in ipairs((RafonCompanionDados and RafonCompanionDados.magias) or {}) do
    if m.n and (not nivelDaMagia[m.n] or m.nv < nivelDaMagia[m.n]) then nivelDaMagia[m.n] = m.nv end
  end
  local nivel = UnitLevel("player") or 1
  local feitos, faltando = 0, {}
  local colocadas = {} -- nomes das magias que o layout pôs na barra (para achar repetidas)
  local mexidos = {}
  if ClearCursor then ClearCursor() end
  for _, l in ipairs(LAYOUT) do
    local ok = false
    if l.magiaId then
      if RC.conheceMagia(l.magiaId) and pegarMagia(l.magiaId) then
        ok = true
        colocadas[nomeDaMagia(l.magiaId) or ""] = true
      end
    elseif l.magia then
      local m = magias[l.magia]
      if m and m.id and m.id > 0 and pegarMagia(m.id) then ok = true colocadas[l.magia] = true end
      -- só avisa das que você JÁ pode aprender no treinador
      if not m and (nivelDaMagia[l.magia] or 99) <= nivel then faltando[#faltando + 1] = l.magia end
    elseif l.itemId then
      local b, s = acharNaBolsa(function(id) return id == l.itemId end)
      if b and pegarItemDaBolsa(b, s) then ok = true end
    elseif l.consumivel then
      local b, s = acharNaBolsa(function(id) return tipoConsumivel(id) == l.consumivel end)
      if b and pegarItemDaBolsa(b, s) then ok = true end
      -- sem nenhum na bolsa: se o lugar já tem um item do mesmo tipo (ex.: poção acabou), deixa lá
      if not ok then
        local tipo, id = GetActionInfo(l.slot)
        if tipo == "item" and id and tipoConsumivel(id) == l.consumivel then mexidos[l.slot] = true end
      end
    end
    if ok then
      colocar(l.slot)
      feitos = feitos + 1
      mexidos[l.slot] = true
    elseif not mexidos[l.slot] and not l.manter and PickupAction then
      -- lugar reservado e ainda sem nada: esvazia (não deixa ícone velho repetido)
      PickupAction(l.slot)
      if ClearCursor then ClearCursor() end
      mexidos[l.slot] = true
    end
  end
  -- barra de cima: tira só magia repetida (que já foi para outra barra). O resto é seu.
  for slot = BARRA_DE_CIMA[1], BARRA_DE_CIMA[2] do
    if not mexidos[slot] and PickupAction then
      local tipo, id = GetActionInfo(slot)
      if tipo == "spell" and id and colocadas[nomeDaMagia(id) or ""] then
        PickupAction(slot)
        if ClearCursor then ClearCursor() end
      end
    end
  end
  if ClearCursor then ClearCursor() end
  if RC.atualizarNomesBarra then RC.seguro("nomes da barra", RC.atualizarNomesBarra) end
  return feitos, faltando
end

--- Volta a barra como estava antes do último /rafon barra (ou de outra cópia, ex.: "macrosCopia")
function RC.desfazerBarra(chave)
  if InCombatLockdown and InCombatLockdown() then return nil, "Saia do combate primeiro." end
  local c = RafonCompanionDB.ui and RafonCompanionDB.ui[chave or "barraCopia"]
  if not c then return nil, "Não há cópia guardada." end
  if ClearCursor then ClearCursor() end
  local n = 0
  for slot, a in pairs(c.acoes) do
    slot = tonumber(slot)
    local ok = false
    if a.tipo == "spell" and a.id then ok = pegarMagia(a.id)
    elseif a.tipo == "item" and a.id then ok = pegarItemPorId(a.id)
    elseif a.tipo == "macro" and a.id and PickupMacro then PickupMacro(a.id) ok = true
    elseif a.tipo == "vazio" and PickupAction then PickupAction(slot) if ClearCursor then ClearCursor() end n = n + 1 end
    if ok then
      colocar(slot)
      n = n + 1
    end
  end
  if ClearCursor then ClearCursor() end
  return n
end

RC.comandos.barra = function(resto)
  if resto == "desfazer" then
    local n, erro = RC.desfazerBarra()
    if not n then print(RC.COR .. "Bússola de Azeroth|r: " .. erro) return end
    print(RC.COR .. "Bússola de Azeroth|r: barra voltou como estava (" .. n .. " lugares).")
    return
  end
  local n, faltando = RC.organizarBarra()
  if not n then print(RC.COR .. "Bússola de Azeroth|r: " .. faltando) return end
  print(RC.COR .. "Bússola de Azeroth|r: barra organizada (" .. n .. " lugares). Embaixo (1 a =): cura, defesa e buffs. No meio: dano e controle. Em cima: poções e bandagem.")
  if type(faltando) == "table" and #faltando > 0 then
    print(RC.CINZA .. "Ainda não aprendidas (já pode no treinador): " .. table.concat(faltando, ", ") .. ". Rode /rafon barra de novo depois do treinador.|r")
  end
  print(RC.CINZA .. "Lugares vazios já estão guardados para as magias dos próximos níveis.|r")
  print(RC.CINZA .. "Não gostou? /rafon barra desfazer|r")
end
RC.ajudaExtra = (RC.ajudaExtra or "") .. ", /rafon barra (organizar), /rafon barra desfazer"

-- ---------- Nomezinho em cima de cada botão da barra ----------
-- Só um texto em cima do botão dizendo o que a magia faz. Lê o que está no lugar
-- (GetActionInfo), então continua certo mesmo se você mudar a barra na mão.
local COR_CAT = {
  cura = "|cff5fd07a", def = "|cff6aa6ff", buff = "|cfff2d04b",
  dano = "|cffff7a5c", ctrl = "|cffc58fd1", util = "|cffe9edf5",
  fala = "|cff7fd8ff", -- 1.38.0: macros de conversa
  fun = "|cffff8fd0", -- 1.38.0: macros engraçadas
}
-- 1.33.0: nomes com no máximo 7 letras, para não encavalarem com o botão do lado
local ROTULOS = {
  ["Palavra de Poder: Escudo"] = { "Escudo", "def" },
  ["Renovar"] = { "Renova", "cura" },
  ["Cura Inferior"] = { "Cura", "cura" },
  ["Cura"] = { "Cura+", "cura" },
  ["Cura Célere"] = { "Rápida", "cura" },
  ["Dissipar Magia"] = { "Dissipa", "cura" },
  ["Curar Doença"] = { "Doença", "cura" },
  ["Desvanecer"] = { "-Aggro", "def" },
  ["Artista da Fuga"] = { "Soltar", "def" },
  ["Palavra de Poder: Fortitude"] = { "+Vida", "buff" },
  ["Fogo Interior"] = { "+Armad", "buff" },
  ["Eureca!"] = { "+10%", "buff" },
  ["Palavra Sombria: Dor"] = { "Dor", "dano" },
  ["Impacto Mental"] = { "Dano+", "dano" },
  ["Punição"] = { "Dano", "dano" },
  ["Disparar"] = { "Varinha", "dano" },
  ["Açoite Mental"] = { "Canal", "dano" },
  ["Fogo Sagrado"] = { "Fogo", "dano" },
  ["Atacar"] = { "Soco", "dano" },
  ["Clarão Desconcertante"] = { "Tonto", "ctrl" },
  ["Grito Psíquico"] = { "Medo", "ctrl" },
  ["Ressurreição"] = { "Reviver", "util" },
  -- 1.44.1: magias do treinador do nível 20 a 28 (nomes do print do treinador)
  ["Proteção contra Medo"] = { "SemMedo", "buff" },
  ["Exaurir Mana"] = { "-Mana", "dano" },
  ["Visão da Mente"] = { "Visão", "util" },
  ["Peste Devoradora"] = { "Peste", "dano" },
}

-- 1.44.1: o que não tem nome próprio na lista ganha um nome curto tirado do nome do jogo
-- ("Toque de Fraqueza" -> "Toque"), para nenhum botão ficar sem nome.
local PALAVRAS_FRACAS = { de = true, da = true, ["do"] = true, das = true, dos = true, contra = true, e = true, a = true, o = true, of = true, the = true }
function RC.nomeCurto(nome)
  if type(nome) ~= "string" or nome == "" then return "" end
  nome = nome:gsub("^[^:]*:%s*", "") -- "Palavra de Poder: Fortitude" -> "Fortitude"
  local palavra
  for p in nome:gmatch("[^%s%(%)%[%]%-,]+") do
    if not PALAVRAS_FRACAS[p:lower()] then palavra = p break end
  end
  palavra = palavra or nome
  -- corta em 7 letras sem quebrar letra com acento (UTF-8)
  local r, n = "", 0
  for letra in palavra:gmatch("[\1-\127\194-\244][\128-\191]*") do
    n = n + 1
    if n > 7 then break end
    r = r .. letra
  end
  return r
end

local function nomeDoItem(id)
  if C_Item and C_Item.GetItemNameByID then
    local n = C_Item.GetItemNameByID(id)
    if n then return n end
  end
  if GetItemInfo then return (GetItemInfo(id)) end
end

--- Nome da macro que está no lugar. 1.44.1: no cliente novo, macro com magia (#showtooltip)
--- devolve o id da MAGIA no GetActionInfo, então primeiro lê o nome pelo GetActionText.
local function nomeDaMacro(slot, id)
  if GetActionText then
    local t = GetActionText(slot)
    if type(t) == "string" and t ~= "" then return t end
  end
  if id and GetMacroInfo then return (GetMacroInfo(id)) end
end
local ROTULO_CONSUMIVEL = {
  comida = { "Comer", "util" }, agua = { "Beber", "util" },
  vida = { "Vida", "cura" }, mana = { "Mana", "def" }, bandagem = { "Bandag", "cura" },
}

local function rotuloDoLugar(slot)
  local tipo, id = GetActionInfo(slot)
  local generico
  if tipo == "spell" and id then
    local nome = nomeDaMagia(id)
    local r = ROTULOS[nome or ""]
    if r then return COR_CAT[r[2]] .. r[1] .. "|r" end
    generico = RC.nomeCurto(nome)
  elseif tipo == "item" and id then
    if id == 6948 then return COR_CAT.util .. "Casa|r" end
    -- 1.45.0: poção, elixir e pergaminho da aba Compras do app: nome do que faz (+Espír, Defesa...)
    local c = RafonCompanionDados and RafonCompanionDados.consumiveis and RafonCompanionDados.consumiveis[id]
    if c and c.r then return (COR_CAT[c.c] or COR_CAT.util) .. c.r .. "|r" end
    local r = ROTULO_CONSUMIVEL[tipoConsumivel(id) or ""]
    if r then return COR_CAT[r[2]] .. r[1] .. "|r" end
    generico = RC.nomeCurto(nomeDoItem(id))
  elseif tipo == "macro" then
    -- 1.38.0: macros do /rafon macros ganham nome igual ao das magias
    local nome = nomeDaMacro(slot, id)
    local r = RC.ROTULO_MACRO and RC.ROTULO_MACRO[nome or ""]
    if r then return COR_CAT[r[2]] .. r[1] .. "|r", true end
    -- macro sua: nome curto colorido no lugar do nome cinza do jogo
    local curto = RC.nomeCurto(nome)
    if curto ~= "" then return COR_CAT.util .. curto .. "|r", true end
  end
  if generico and generico ~= "" then return COR_CAT.util .. generico .. "|r" end
  return ""
end

-- Barras com nome: { primeiro lugar, último lugar, nome do botão, nome sempre dentro (barra em pé) }
local FAIXAS = {
  { 1, 12, "ActionButton" }, { 49, 60, "MultiBarBottomRightButton" }, { 61, 72, "MultiBarBottomLeftButton" },
  { 145, 156, "MultiBar5Button" }, { 157, 168, "MultiBar6Button" }, { 169, 180, "MultiBar7Button" }, { 25, 36, "MultiBarRightButton", true }, { 37, 48, "MultiBarLeftButton", true },
}

local function botaoDoLugar(slot)
  for _, f in ipairs(FAIXAS) do
    if slot >= f[1] and slot <= f[2] then return _G[f[3] .. (slot - f[1] + 1)], f[4] end
  end
end

local function nomesLigados() return RC.opcao("nomes") end

local nomesPendentes = false
function RC.atualizarNomesBarra()
  if not GetActionInfo then return end
  -- em combate não mexe em nada preso aos botões da barra: atualiza quando a luta acabar
  if InCombatLockdown and InCombatLockdown() then nomesPendentes = true return end
  nomesPendentes = false
  local ligado = nomesLigados()
  local dentro, grande = RC.opcao("nomesDentro"), RC.opcao("nomesGrandes")
  for _, faixa in ipairs(FAIXAS) do
    for slot = faixa[1], faixa[2] do
      local b, emPe = botaoDoLugar(slot)
      if b then
        local fs = rawget(b, "rafonNome") -- nosso texto (rawget: campo próprio do botão)
        if not fs and b.CreateFontString then
          fs = b:CreateFontString(nil, "OVERLAY")
          rawset(b, "rafonNome", fs)
        end
        if fs then
          -- tamanho e lugar seguem as caixinhas "Nomes maiores" e "Nomes dentro do botão"
          if not (STANDARD_TEXT_FONT and fs:SetFont(STANDARD_TEXT_FONT, grande and 11 or 9, "OUTLINE")) then
            fs:SetFontObject(grande and "GameFontHighlight" or "GameFontHighlightSmall")
          end
          fs:ClearAllPoints()
          -- barra em pé (4 e 5): nome sempre dentro, para não cobrir o botão de cima
          if dentro or emPe then fs:SetPoint("BOTTOM", b, "BOTTOM", 0, 2) else fs:SetPoint("BOTTOM", b, "TOP", 0, 1) end
          local texto, ehMacro = rotuloDoLugar(slot)
          fs:SetText(ligado and texto or "")
          fs:SetShown(ligado)
          -- 1.38.0: macro nossa com nome colorido esconde o nome cinza que o jogo escreve no botão
          local nomeJogo = rawget(b, "Name")
          if nomeJogo and nomeJogo.SetAlpha then
            local esconder = ligado and ehMacro == true
            if esconder then nomeJogo:SetAlpha(0) rawset(b, "rafonEscondeuNome", true)
            elseif rawget(b, "rafonEscondeuNome") then nomeJogo:SetAlpha(1) rawset(b, "rafonEscondeuNome", nil) end
          end
        end
      end
    end
  end
end

local function atualizarNomesSeguro() RC.seguro("nomes da barra", RC.atualizarNomesBarra) end
RC.ouvir("PLAYER_ENTERING_WORLD", function() RC.depois(2, "nomes da barra", RC.atualizarNomesBarra) end)
RC.ouvir("ACTIONBAR_SLOT_CHANGED", atualizarNomesSeguro)
RC.ouvir("SPELLS_CHANGED", atualizarNomesSeguro)
RC.ouvir("PLAYER_REGEN_ENABLED", function() if nomesPendentes then atualizarNomesSeguro() end end)

for _, chave in ipairs({ "nomes", "nomesDentro", "nomesGrandes" }) do RC.aoMudarOpcao[chave] = RC.atualizarNomesBarra end

RC.comandos.nomes = function()
  RC.definirOpcao("nomes", not nomesLigados())
  print(RC.COR .. "Bússola de Azeroth|r: nomes na barra " .. (nomesLigados() and "ligados." or "desligados. /rafon nomes liga de novo."))
end
RC.ajudaExtra = RC.ajudaExtra .. ", /rafon nomes (liga/desliga os nomes da barra)"

-- ---------- 1.45.0: /rafon consumiveis (pedido do Rafa, 10/12/2026) ----------
-- Põe na barra 6 as poções, fugas, elixires, pergaminhos e bandagens que estão na bolsa, na
-- ordem da aba Compras do app: a melhor versão de cada tipo que você já consegue usar.
-- A barra 6 inteira passa a ser dos consumíveis (os macros de grupo ficam só no /macro).
-- Só quando o Rafa digita, fora de combate, com cópia e /rafon consumiveis desfazer.
local function inicioBarra6()
  local b = _G.MultiBar5Button1
  local slot = b and (tonumber(b.action) or (b.GetAttribute and tonumber(b:GetAttribute("action"))))
  return slot or 145, b ~= nil
end

local function pontosSocorros()
  for _, p in ipairs((RC.profissoes and RC.profissoes()) or {}) do
    local n = tostring(p.nome or ""):lower()
    if n:find("primeiros socorros", 1, true) or n:find("first aid", 1, true) then return tonumber(p.nivel) or 0 end
  end
  return 0
end

--- Devolve quantos lugares preencheu e a lista do que não coube (ou nil + motivo)
function RC.organizarConsumiveis()
  if InCombatLockdown and InCombatLockdown() then return nil, "Saia do combate primeiro." end
  if not (PlaceAction and GetActionInfo and PickupAction) then return nil, "Este cliente não permite arrumar a barra por addon." end
  local lista = RafonCompanionDados and RafonCompanionDados.consumiveis
  if not lista then return nil, "faltam os dados do app. Atualize o addon pelo app (Config) e digite /reload." end
  local nivel = UnitLevel("player") or 1
  local socorros = pontosSocorros()
  -- melhor versão de cada tipo que está na bolsa e você já consegue usar
  local melhor = {}
  for bolsa = 0, 4 do
    for slot = 1, (RC.slotsDaBolsa and RC.slotsDaBolsa(bolsa) or 0) do
      local id = RC.itemDaBolsa(bolsa, slot)
      local c = id and lista[id]
      local usa = c and c.b and ((c.ps and socorros >= c.ps) or (not c.ps and (c.nv or 1) <= nivel))
      if usa then
        local forca = c.ps or c.nv or 0
        local atual = melhor[c.l]
        if not atual or forca > atual.forca then melhor[c.l] = { id = id, o = c.o or 99, forca = forca, bolsa = bolsa, slot = slot } end
      end
    end
  end
  local escolhidos = {}
  for _, m in pairs(melhor) do escolhidos[#escolhidos + 1] = m end
  table.sort(escolhidos, function(a, b) return a.o < b.o end)

  local inicio = inicioBarra6()
  local copia = {}
  for k = 0, 11 do
    local tipo, id = GetActionInfo(inicio + k)
    copia[inicio + k] = { tipo = tipo or "vazio", id = id }
  end
  RafonCompanionDB.ui = RafonCompanionDB.ui or {}
  RafonCompanionDB.ui.consumiveisCopia = { quando = time(), acoes = copia }

  local feitos, sobrou = 0, {}
  for i = 13, #escolhidos do sobrou[#sobrou + 1] = nomeDoItem(escolhidos[i].id) or ("item " .. escolhidos[i].id) end
  if ClearCursor then ClearCursor() end
  for k = 0, 11 do
    local e = escolhidos[k + 1]
    if e and pegarItemDaBolsa(e.bolsa, e.slot) then
      colocar(inicio + k)
      feitos = feitos + 1
    else
      PickupAction(inicio + k) -- lugar sem consumível: esvazia
      if ClearCursor then ClearCursor() end
    end
  end
  if ClearCursor then ClearCursor() end
  if RC.atualizarNomesBarra then RC.seguro("nomes da barra", RC.atualizarNomesBarra) end
  return feitos, sobrou
end

RC.comandos.consumiveis = function(resto)
  if resto == "desfazer" then
    local n, erro = RC.desfazerBarra("consumiveisCopia")
    if not n then print(RC.COR .. "Bússola de Azeroth|r: " .. erro) return end
    print(RC.COR .. "Bússola de Azeroth|r: barra 6 voltou como estava (" .. n .. " lugares).")
    return
  end
  local n, sobrou = RC.organizarConsumiveis()
  if not n then print(RC.COR .. "Bússola de Azeroth|r: " .. sobrou) return end
  if n == 0 then
    print(RC.COR .. "Bússola de Azeroth|r: não achei poção, elixir, pergaminho nem bandagem que você já use na bolsa. Veja o que comprar na aba Compras do app.")
  else
    print(RC.COR .. "Bússola de Azeroth|r: barra 6 com " .. n .. " consumíveis: poções, fuga, elixires, pergaminhos e bandagem (a melhor versão de cada um que está na bolsa).")
  end
  if #sobrou > 0 then print(RC.CINZA .. "Não couberam: " .. table.concat(sobrou, ", ") .. ".|r") end
  if not select(2, inicioBarra6()) then print(RC.CINZA .. "Não achei a barra 6 na tela: ligue em Esc > Opções > Barras de ação.|r") end
  print(RC.CINZA .. "Comprou mais? Rode /rafon consumiveis de novo. Não gostou? /rafon consumiveis desfazer|r")
end
RC.comandos["consumíveis"] = RC.comandos.consumiveis
RC.ajudaExtra = RC.ajudaExtra .. ", /rafon consumiveis (poções e elixires na barra 6)"


-- ---------- 1.30.0: GUIA DE TALENTOS na janela de Talentos ----------
-- Quando a janela de Talentos do jogo está aberta, mostra do lado: o próximo ponto da build
-- (com o motivo), os 3 seguintes e o que está fora da build. O ícone do talento ganha um brilho.
-- Só MOSTRA: quem clica e aplica é você.
local NOMES_ARVORE = { disciplina = "Disciplina", sagrado = "Sagrado", sombra = "Magia Sombria" }
local CANDIDATOS = { "PlayerTalentFrame", "ClassTalentFrame", "TalentFrame", "PlayerSpellsFrame", "ClassicTalentFrame", "TalentUIFrame" }
local janela, guia, brilhoTal, procuraEm = nil, nil, nil, -100

function RC.esquecerJanelaTalentos() janela, procuraEm = nil, -100 end -- (testes)

--- Acha a janela de Talentos do jogo: primeiro pelos nomes conhecidos; se não, procura uma janela aberta com "Talent" no nome
function RC.acharJanelaTalentos()
  if janela and janela.IsShown then return janela end
  for _, nome in ipairs(CANDIDATOS) do
    local f = _G[nome]
    if type(f) == "table" and f.IsShown then janela = f return f end
  end
  local t = (GetTime and GetTime()) or 0
  if EnumerateFrames and t - procuraEm > 3 then
    procuraEm = t
    local f = EnumerateFrames()
    while f do
      -- 1.32.2: algumas janelas do jogo não têm IsShown/GetName (dava erro a cada 3 s)
      local ok, achou = pcall(function()
        local nome = f.GetName and f:GetName()
        return type(nome) == "string" and nome:find("Talent") ~= nil and f.IsShown ~= nil and f:IsShown()
          and f.GetParent ~= nil and f:GetParent() == UIParent
      end)
      if ok and achou then
        janela = f
        break
      end
      f = EnumerateFrames(f)
    end
  end
  if janela then
    RafonCompanionDB.diagnostico = RafonCompanionDB.diagnostico or {}
    RafonCompanionDB.diagnostico.janelaTalentos = janela.GetName and janela:GetName() or "?"
  end
  return janela
end

--- Procura, dentro da janela, o botão do talento (os botões do sistema novo guardam o nodeID)
local function acharBotao(pai, no, prof)
  if not pai or prof > 9 or not pai.GetChildren then return nil end
  for _, filho in ipairs({ pai:GetChildren() }) do
    local id = filho.nodeID or (filho.GetNodeID and filho:GetNodeID())
    if id == no then return filho end
    local achou = acharBotao(filho, no, prof + 1)
    if achou then return achou end
  end
  return nil
end
RC.acharBotaoTalento = acharBotao

local function criarGuia()
  guia = CreateFrame("Frame", "RafonGuiaTalentos", UIParent, BackdropTemplateMixin and "BackdropTemplate" or nil)
  guia:SetSize(270, 120)
  guia:SetFrameStrata("DIALOG")
  if guia.SetBackdrop then
    guia:SetBackdrop({ bgFile = "Interface\\Buttons\\WHITE8x8", edgeFile = "Interface\\Buttons\\WHITE8x8", edgeSize = 1 })
    guia:SetBackdropColor(0.04, 0.07, 0.13, 0.95)
    guia:SetBackdropBorderColor(0.89, 0.74, 0.36, 0.9)
  end
  guia.texto = guia:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
  guia.texto:SetPoint("TOPLEFT", 10, -10)
  guia.texto:SetWidth(250)
  guia.texto:SetJustifyH("LEFT")
  guia.texto:SetJustifyV("TOP")
  if guia.texto.SetSpacing then guia.texto:SetSpacing(2) end
  guia:Hide()
  -- brilho dourado em cima do ícone do talento certo
  brilhoTal = CreateFrame("Frame", "RafonBrilhoTalento", UIParent)
  brilhoTal:SetFrameStrata("DIALOG")
  brilhoTal:SetSize(64, 64)
  brilhoTal.tex = brilhoTal:CreateTexture(nil, "OVERLAY")
  brilhoTal.tex:SetAllPoints()
  brilhoTal.tex:SetTexture("Interface\\Buttons\\UI-ActionButton-Border")
  if brilhoTal.tex.SetBlendMode then brilhoTal.tex:SetBlendMode("ADD") end
  brilhoTal.tex:SetVertexColor(1, 0.85, 0.3)
  brilhoTal:SetScript("OnUpdate", function(self)
    self.tex:SetAlpha(0.55 + 0.45 * math.abs(math.sin(((GetTime and GetTime()) or 0) * 3)))
  end)
  brilhoTal:Hide()
  RC.guiaTalentos = guia
  RC.brilhoTalento = brilhoTal
end

--- Texto do guia (testável sem janela)
function RC.textoGuiaTalentos()
  local d = RafonCompanionDados
  local passo, i, ranks = RC.passoDaBuild()
  if not ranks then return nil end
  local b = { RC.COR .. "BUILD VARINHA + DEFESA (para upar sozinho)|r" }
  local livres = (RC.talentos and RC.talentos() or {}).livres or 0
  if not passo then
    b[#b + 1] = RC.VERDE .. "Build completa!|r"
    return table.concat(b, "\n"), nil
  end
  b[#b + 1] = " "
  b[#b + 1] = (livres > 0 and (RC.VERDE .. "Ponha " .. (livres > 1 and (livres .. " pontos") or "o ponto") .. " aqui:|r") or (RC.CINZA .. "Próximo ponto (no nível " .. passo.nv .. "):|r"))
  b[#b + 1] = RC.COR .. passo.t .. "|r  " .. ((ranks[passo.no] or 0) + 1) .. "/" .. (passo.max or "?")
  b[#b + 1] = RC.CINZA .. (NOMES_ARVORE[passo.a] or "?") .. ", linha " .. (passo.l or "?") .. "|r"
  -- o motivo fica no 1º ponto daquele talento
  local motivo = passo.m
  if not motivo then
    for _, p in ipairs(d.build) do if p.no == passo.no and p.m then motivo = p.m break end end
  end
  if motivo then b[#b + 1] = motivo end
  local depois = {}
  for k = i + 1, #d.build do
    local p = d.build[k]
    local ultimo = depois[#depois]
    if ultimo and ultimo.no == p.no then ultimo.ate = p.p
    else
      if #depois >= 3 then break end
      depois[#depois + 1] = { no = p.no, t = p.t, de = p.p, ate = p.p, nv = p.nv }
    end
  end
  if #depois > 0 then
    b[#b + 1] = " "
    b[#b + 1] = RC.COR .. "DEPOIS|r"
    for _, p in ipairs(depois) do
      b[#b + 1] = "- " .. p.t .. RC.CINZA .. " (" .. (p.de == p.ate and p.de or (p.de .. " a " .. p.ate)) .. ", nível " .. p.nv .. ")|r"
    end
  end
  local fora = RC.foraDaBuild(ranks)
  if #fora > 0 then
    local nomes = {}
    for _, f in ipairs(fora) do nomes[#nomes + 1] = f.nome .. " (" .. f.pontos .. ")" end
    b[#b + 1] = " "
    b[#b + 1] = RC.VERMELHO .. "Fora da build: " .. table.concat(nomes, ", ") .. "|r"
  end
  b[#b + 1] = " "
  b[#b + 1] = RC.CINZA .. "Sugestão do app: o WoW Forever não tem guia oficial de Sacerdote.|r"
  return table.concat(b, "\n"), passo
end

function RC.atualizarGuiaTalentos()
  if not guia then criarGuia() end
  local j = RC.acharJanelaTalentos()
  if not (j and j:IsShown()) then
    guia:Hide()
    brilhoTal:Hide()
    return
  end
  local texto, passo = RC.textoGuiaTalentos()
  if not texto then guia:Hide() brilhoTal:Hide() return end
  guia.texto:SetText(texto)
  guia:SetHeight(((guia.texto.GetStringHeight and guia.texto:GetStringHeight()) or 160) + 20)
  guia:ClearAllPoints()
  guia:SetPoint("TOPLEFT", j, "TOPRIGHT", 6, 0)
  guia:Show()
  local botao = passo and passo.no and acharBotao(j, passo.no, 0)
  if botao and botao.IsVisible and botao:IsVisible() then
    brilhoTal:ClearAllPoints()
    brilhoTal:SetPoint("CENTER", botao, "CENTER")
    local w = (botao.GetWidth and botao:GetWidth()) or 40
    brilhoTal:SetSize(w * 1.7, w * 1.7)
    brilhoTal:Show()
  else
    brilhoTal:Hide()
  end
  RC.guiaAchouBotao = botao ~= nil
end

-- Confere a cada meio segundo (barato quando a janela está fechada)
RC.ouvir("PLAYER_LOGIN", function()
  if C_Timer and C_Timer.NewTicker then
    C_Timer.NewTicker(0.5, function() seguro("guia de talentos", RC.atualizarGuiaTalentos) end)
  end
end)
