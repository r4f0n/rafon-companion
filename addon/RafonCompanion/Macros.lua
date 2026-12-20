-- Bússola de Azeroth: /rafon macros (1.37.0; 1.38.0 com ícones, nomes e barras 4, 5 e 7)
-- Pedido do Rafa em 06/12/2026. Cria macros e põe nas barras de ação 4 (conversa),
-- 5 (utilidades) e 7 (engraçadas). 1.45.0: as de grupo (antiga barra 6) só ficam no /macro,
-- porque a barra 6 agora é dos consumíveis (/rafon consumiveis).
-- Só roda quando o Rafa digita, só fora de combate e guarda uma cópia das barras antes.
-- Macro do Rafa com o mesmo nome não é apagada nem trocada: só vai para a barra.
-- Só as macros criadas por nós (mesmo texto) ganham ícone novo.
-- /rafon macros desfazer volta as barras como estavam (as macros ficam no /macro).
-- 1.49.0: barra 5 em duas metades (grupo | sistema) e masmorra no fim da barra 8 (lugares 8 a 12).
local _, RC = ...

local ICONE = 134400 -- ponto de interrogação: com #showtooltip o jogo mostra o ícone da magia

-- magia = ícone tirado da própria magia (o jogo informa). icone = nome do ícone do jogo:
-- conferido com GetFileIDFromPath; se o jogo não reconhecer, fica o "?".
-- rotulo (até 7 letras) e cat = nome colorido em cima do botão, igual ao das magias.
-- 1.45.0 (pedido do Rafa, 10/12/2026): conversa em inglês e português (com animação, que todo
-- mundo entende), utilidades sem o que o teclado já faz e animações úteis no lugar das bobas.
-- antes = textos de versões antigas: macro nossa com texto velho ganha o texto novo.
local BARRAS = {
  {
    nome = "grupo", soCriar = true, -- 1.45.0: só cria (fica no /macro); a barra 6 é dos consumíveis
    macros = {
      { nome = "Seguir", corpo = "/follow party1", rotulo = "Seguir", cat = "util", icone = "Ability_Rogue_Sprint" },
      { nome = "Ajudar", corpo = "/assist party1", rotulo = "Ajudar", cat = "dano", icone = "Ability_DualWield" },
      { nome = "EscudoAmigo", corpo = "#showtooltip Palavra de Poder: Escudo\n/cast [@party1,help,nodead] Palavra de Poder: Escudo", rotulo = "Esc>Am", cat = "def", magia = "Palavra de Poder: Escudo" },
      { nome = "RenovarAmigo", corpo = "#showtooltip Renovar\n/cast [@party1,help,nodead] Renovar", rotulo = "Ren>Am", cat = "cura", magia = "Renovar" },
      { nome = "CuraAmigo", corpo = "#showtooltip Cura\n/cast [@party1,help,nodead] Cura", rotulo = "Cur>Am", cat = "cura", magia = "Cura" },
      { nome = "FortAmigo", corpo = "#showtooltip Palavra de Poder: Fortitude\n/cast [@party1,help,nodead] Palavra de Poder: Fortitude", rotulo = "Vid>Am", cat = "buff", magia = "Palavra de Poder: Fortitude" },
      { nome = "DissiparAmigo", corpo = "#showtooltip Dissipar Magia\n/cast [@party1,help,nodead] Dissipar Magia", rotulo = "Dis>Am", cat = "cura", magia = "Dissipar Magia" },
      { nome = "CuraMouse", corpo = "#showtooltip Cura Inferior\n/cast [@mouseover,help,nodead][help,nodead][@player] Cura Inferior", rotulo = "Mouse", cat = "cura", magia = "Cura Inferior" },
    },
  },
  {
    nome = "barra 4", botao = "MultiBarRightButton", inicio = 25, dentro = true,
    macros = {
      { nome = "Oi", corpo = "/wave\n/s Hi! / Oi! / Hola!", antes = { "/hello\n/s Hello!" }, rotulo = "Oi", cat = "fala", icone = "INV_Misc_Head_Human_01" },
      { nome = "Valeu", corpo = "/thank\n/s Thanks! / Valeu! / Gracias!", antes = { "/thank\n/s Thanks!" }, rotulo = "Valeu", cat = "fala", icone = "Spell_Holy_HolyBolt" },
      { nome = "Tchau", corpo = "/bye\n/s Bye, good luck! / Tchau, boa sorte!", antes = { "/bye\n/s Bye, good luck!" }, rotulo = "Tchau", cat = "fala", icone = "INV_Misc_Rune_01" },
      { nome = "Desculpa", corpo = "/sorry\n/s Sorry! / Foi mal!", antes = { "/sorry\n/s Sorry!" }, rotulo = "Descul", cat = "fala", icone = "Spell_Holy_Restoration" },
      { nome = "Grupo", corpo = "/s Want to group? / Bora fazer junto? :)", rotulo = "Grupo?", cat = "fala", icone = "Spell_Holy_PrayerOfHealing02" },
      { nome = "MeAjuda", corpo = "/beckon\n/s Can you help me? / Me ajuda? :)", rotulo = "MeAjuda", cat = "fala", icone = "INV_Misc_Bandage_15" },
      { nome = "Vamos", corpo = "/followme\n/p Follow me! / Me segue!", antes = { "/followme\n/p Vamos! Me segue." }, rotulo = "Vamos", cat = "fala", icone = "Spell_Nature_Swiftness" },
      { nome = "Pronto", corpo = "/ready\n/p Ready! / Pronto!", antes = { "/ready\n/p Pronto!" }, rotulo = "Pronto", cat = "fala", icone = "Ability_Warrior_BattleShout" },
      { nome = "Espera", corpo = "/wait\n/p Wait, drinking. / Espera, vou beber.", antes = { "/wait\n/p Espera um pouco, vou beber." }, rotulo = "Espera", cat = "fala", icone = "INV_Drink_07" },
      { nome = "SemMana", corpo = "/oom\n/p No mana! / Sem mana!", antes = { "/oom\n/p Estou sem mana, vou beber!" }, rotulo = "SemMana", cat = "fala", icone = "Spell_Shadow_ManaBurn" },
      { nome = "Socorro", corpo = "/helpme\n/p Help! / Socorro!", antes = { "/helpme\n/p Socorro! Me ajuda!" }, rotulo = "Socorro", cat = "fala", icone = "Spell_Holy_Heal02" },
      { nome = "GG", corpo = "/congratulate\n/s GG! Congrats! / Parabéns!", rotulo = "GG", cat = "fala", icone = "INV_Misc_Gift_01" },
    },
  },
  {
    -- 1.49.0 (pedido do Rafa, 19/12/2026): metade da esquerda = grupo, metade da direita = sistema.
    -- A barra em pé mostra 3 por coluna: lugares 1 a 6 nas 2 colunas da esquerda.
    -- A Caveira foi para a barra 8 (masmorra); no lugar dela entra o Todos? (checagem de pronto).
    nome = "barra 5", botao = "MultiBarLeftButton", inicio = 37, dentro = true,
    macros = {
      { nome = "Convidar", corpo = "/invite", rotulo = "Convida", cat = "util", icone = "INV_Scroll_03" },
      { nome = "SairGrupo", corpo = "/run if C_PartyInfo and C_PartyInfo.LeaveParty then C_PartyInfo.LeaveParty() elseif LeaveParty then LeaveParty() end", rotulo = "SairGr", cat = "util", icone = "Ability_Vanish" },
      { nome = "Trocar", corpo = "/trade", rotulo = "Trocar", cat = "util", icone = "INV_Misc_Coin_01" },
      { nome = "SeguirAlvo", corpo = "/follow", rotulo = "SegAlvo", cat = "util", icone = "Ability_Tracking" },
      { nome = "Dado", corpo = "/roll", rotulo = "Dado", cat = "util", icone = "INV_Misc_Dice_01" },
      { nome = "Todos", corpo = "/readycheck", rotulo = "Todos?", cat = "util", icone = "INV_Misc_PocketWatch_01" },
      { nome = "Recarregar", corpo = "/reload", rotulo = "Recarr", cat = "util", icone = "Trade_Engineering" },
      { nome = "AFK", corpo = "/afk", rotulo = "AFK", cat = "util", icone = "Spell_Nature_Sleep" },
      { nome = "Questie", corpo = "/questie", rotulo = "Questie", cat = "util", icone = "INV_Misc_Book_09" },
      { nome = "PainelRafon", corpo = "/rafon", rotulo = "Painel", cat = "util", icone = "INV_Misc_Map_01" },
      { nome = "Consumiveis", corpo = "/rafon consumiveis", rotulo = "Consum", cat = "util", icone = "INV_Potion_51" },
      { nome = "ArrumarBarra", corpo = "/rafon barra", rotulo = "Barra", cat = "util", icone = "Trade_BlackSmithing" },
    },
  },
  {
    nome = "barra 7", botao = "MultiBar6Button", inicio = 157,
    macros = {
      { nome = "Acenar", corpo = "/wave", rotulo = "Acenar", cat = "fun", icone = "INV_Misc_Head_Human_01" },
      { nome = "Saudar", corpo = "/salute", rotulo = "Saudar", cat = "fun", icone = "Ability_Warrior_BattleShout" },
      { nome = "Curvar", corpo = "/bow", rotulo = "Curvar", cat = "fun", icone = "Spell_Holy_Restoration" },
      { nome = "Aplaudir", corpo = "/cheer", rotulo = "Aplaus", cat = "fun", icone = "Spell_Holy_SealOfMight" },
      { nome = "Dancar", corpo = "/dance", rotulo = "Dançar", cat = "fun", icone = "Spell_Holy_PowerInfusion" },
      { nome = "Rir", corpo = "/lol", rotulo = "Rir", cat = "fun", icone = "Spell_Nature_Polymorph" },
      { nome = "Sim", corpo = "/nod", rotulo = "Sim", cat = "fun", icone = "Spell_ChargePositive" },
      { nome = "Nao", corpo = "/no", rotulo = "Não", cat = "fun", icone = "Spell_ChargeNegative" },
      { nome = "SeiLa", corpo = "/shrug", rotulo = "SeiLá", cat = "fun", icone = "INV_Misc_QuestionMark" },
      { nome = "VemCa", corpo = "/beckon", rotulo = "VemCá", cat = "fun", icone = "Ability_Warrior_Charge" },
      { nome = "Apontar", corpo = "/point", rotulo = "Apontar", cat = "fun", icone = "Ability_Hunter_SniperShot" },
      { nome = "Vitoria", corpo = "/victory", rotulo = "Vitória", cat = "fun", icone = "INV_BannerPVP_02" },
    },
  },
  {
    -- 1.49.0 (pedido do Rafa, 19/12/2026): masmorra no fim da barra 8. Os lugares 1 a 7 são
    -- magias que o Rafa pôs: não mexe (desde = 8).
    -- 1.49.1: marcas com o comando do jogo /tm (Ctrl+clique = /tm 0 tira). O /run com
    -- GetRaidTargetIndex dava erro em masmorra: lá o jogo esconde a marca do alvo (valor secreto).
    -- Escudo e Cura vão no foco (o tanque); sem foco, no mouse, no alvo amigo ou em você.
    nome = "barra 8", botao = "MultiBar7Button", inicio = 169, desde = 8,
    macros = {
      { nome = "MarcaTanque", corpo = "/focus\n/tm [mod:ctrl] 0; 4", antes = { '/focus\n/run local u="target" if GetRaidTargetIndex(u)==4 then SetRaidTarget(u,0) else SetRaidTarget(u,4) end' }, rotulo = "Tanque", cat = "def", arquivo = "Interface\\TargetingFrame\\UI-RaidTargetingIcon_4", icone = "Ability_Warrior_DefensiveStance" },
      { nome = "Caveira", corpo = "/tm [mod:ctrl] 0; 8", antes = { '/run SetRaidTarget("target", 8)', '/run local u="target" if GetRaidTargetIndex(u)==8 then SetRaidTarget(u,0) else SetRaidTarget(u,8) end' }, rotulo = "Caveira", cat = "ctrl", icone = "INV_Misc_Bone_HumanSkull_01" },
      { nome = "MarcaX", corpo = "/tm [mod:ctrl] 0; 7", antes = { '/run local u="target" if GetRaidTargetIndex(u)==7 then SetRaidTarget(u,0) else SetRaidTarget(u,7) end' }, rotulo = "X", cat = "ctrl", arquivo = "Interface\\TargetingFrame\\UI-RaidTargetingIcon_7" },
      { nome = "EscudoTanque", corpo = "#showtooltip Palavra de Poder: Escudo\n/cast [@focus,help,nodead][@mouseover,help,nodead][help,nodead][@player] Palavra de Poder: Escudo", rotulo = "Esc>Tnq", cat = "def", magia = "Palavra de Poder: Escudo", sacerdote = true },
      { nome = "CuraTanque", corpo = "#showtooltip Cura\n/cast [@focus,help,nodead][@mouseover,help,nodead][help,nodead][@player] Cura", rotulo = "Cur>Tnq", cat = "cura", magia = "Cura", sacerdote = true },
    },
  },
}
RC.BARRAS_MACROS = BARRAS

-- nome da macro -> { rotulo, cat } (o Coach.lua usa para o nome em cima do botão)
RC.ROTULO_MACRO = {}
local TOTAL = 0
for _, b in ipairs(BARRAS) do
  for _, m in ipairs(b.macros) do
    RC.ROTULO_MACRO[m.nome] = { m.rotulo, m.cat }
    TOTAL = TOTAL + 1
  end
end

--- Primeiro lugar (action slot) de uma barra, lido do botão do jogo
local function inicioDaBarra(b)
  local botao = _G[b.botao .. "1"]
  local slot = botao and (tonumber(botao.action) or (botao.GetAttribute and tonumber(botao:GetAttribute("action"))))
  return slot or b.inicio, botao ~= nil
end
RC.inicioDaBarraDeMacros = inicioDaBarra

local function indiceDaMacro(nome)
  local i = GetMacroIndexByName and GetMacroIndexByName(nome)
  if i and i > 0 then return i end
end

local function semEspacoNoFim(t) return (tostring(t or ""):gsub("%s+$", "")) end

--- Ícone: o da magia (o jogo informa) ou o do nome conferido; senão o "?"
local function iconeDe(m)
  if m.magia then
    local t = (C_Spell and C_Spell.GetSpellTexture and C_Spell.GetSpellTexture(m.magia)) or (GetSpellTexture and GetSpellTexture(m.magia))
    if t then return t end
  end
  if m.arquivo and GetFileIDFromPath then
    local id = GetFileIDFromPath(m.arquivo)
    if id then return id end
  end
  if m.icone then
    if GetFileIDFromPath then return GetFileIDFromPath("Interface\\Icons\\" .. m.icone) or ICONE end
    return m.icone
  end
  return ICONE
end
RC.iconeDaMacro = iconeDe

--- Macro com magia de Sacerdote não é criada para o amigo de outra classe
local function serve(m) return not (m.sacerdote and RC.outraClasse) end

--- Primeiro lugar onde a barra recebe as macros (barra 8 começa no 8º botão)
local function primeiroLugar(inicio, b) return inicio + (b.desde or 1) - 1 end

--- Cria as macros que faltam, dá ícone às nossas e põe nas barras 4, 5, 7 e 8 (as de grupo só no /macro).
--- Devolve um resumo ou nil + motivo.
function RC.criarMacros()
  if InCombatLockdown and InCombatLockdown() then return nil, "Saia do combate primeiro." end
  if not (CreateMacro and GetMacroIndexByName and PickupMacro and PlaceAction and GetActionInfo) then
    return nil, "Este cliente não permite criar macros por addon."
  end
  local db = RafonCompanionDB
  db.ui = db.ui or {}

  -- cópia das barras antes de mexer (só os lugares que recebem macro)
  local copia, inicios, semBarra = {}, {}, {}
  for i, b in ipairs(BARRAS) do
    local inicio, tem = 0, true
    if not b.soCriar then inicio, tem = inicioDaBarra(b) end
    if not b.soCriar then inicio = primeiroLugar(inicio, b) end
    inicios[i] = inicio
    if not tem then semBarra[#semBarra + 1] = b.nome end
    for k = 0, (b.soCriar and -1 or #b.macros - 1) do
      local tipo, id = GetActionInfo(inicio + k)
      copia[inicio + k] = { tipo = tipo or "vazio", id = id }
    end
  end
  db.ui.macrosCopia = { quando = time(), acoes = copia }

  local daConta, doPersonagem = 0, 0
  if GetNumMacros then
    local g, n = GetNumMacros()
    daConta, doPersonagem = tonumber(g) or 0, tonumber(n) or 0
  end
  local limitePersonagem = MAX_CHARACTER_MACROS or 18
  local limiteConta = MAX_ACCOUNT_MACROS or 120

  local r = { criadas = 0, atualizadas = 0, suas = 0, postas = 0, daConta = 0, semEspaco = {}, semBarra = semBarra, total = TOTAL }
  if ClearCursor then ClearCursor() end
  for i, b in ipairs(BARRAS) do
    for k, m in ipairs(b.macros) do
      if serve(m) then
        local icone = iconeDe(m)
        local idx = indiceDaMacro(m.nome)
        if idx then
          local corpo
          if GetMacroInfo then corpo = select(3, GetMacroInfo(idx)) end
          local nossa = corpo and semEspacoNoFim(corpo) == semEspacoNoFim(m.corpo)
          for _, velho in ipairs(m.antes or {}) do
            if corpo and semEspacoNoFim(corpo) == semEspacoNoFim(velho) then nossa = true end
          end
          if nossa and EditMacro then
            if pcall(EditMacro, idx, m.nome, icone, m.corpo) then r.atualizadas = r.atualizadas + 1 end
            idx = indiceDaMacro(m.nome) or idx -- editar pode reordenar a lista
          else
            r.suas = r.suas + 1 -- macro do Rafa com esse nome: não mexe
          end
        else
          -- do personagem enquanto couber; depois, da conta
          local doPers = doPersonagem < limitePersonagem
          if doPers or daConta < limiteConta then
            local ok, novo = pcall(CreateMacro, m.nome, icone, m.corpo, doPers)
            if ok and novo and novo > 0 then
              idx = novo
              r.criadas = r.criadas + 1
              if doPers then doPersonagem = doPersonagem + 1 else daConta = daConta + 1 r.daConta = r.daConta + 1 end
            end
          end
        end
        if idx and b.soCriar then
          r.soNoMacro = (r.soNoMacro or 0) + 1
        elseif idx then
          PickupMacro(idx)
          PlaceAction(inicios[i] + k - 1)
          if ClearCursor then ClearCursor() end -- o que estava no lugar volta para o cursor: descarta
          r.postas = r.postas + 1
        else
          r.semEspaco[#r.semEspaco + 1] = m.nome
        end
      end
    end
  end
  if ClearCursor then ClearCursor() end
  if RC.atualizarNomesBarra then RC.seguro("nomes da barra", RC.atualizarNomesBarra) end
  return r
end

RC.comandos.macros = function(resto)
  if resto == "desfazer" then
    local n, erro = RC.desfazerBarra("macrosCopia")
    if not n then print(RC.COR .. "Bússola de Azeroth|r: " .. erro) return end
    print(RC.COR .. "Bússola de Azeroth|r: barras 4, 5, 7 e 8 voltaram como estavam (" .. n .. " lugares). As macros continuam no /macro.")
    return
  end
  local r, erro = RC.criarMacros()
  if not r then print(RC.COR .. "Bússola de Azeroth|r: " .. erro) return end
  print(RC.COR .. "Bússola de Azeroth|r: " .. r.postas .. " macros nas barras (" .. r.criadas .. " novas, " .. r.atualizadas .. " com ícone novo"
    .. (r.suas > 0 and (", " .. r.suas .. " suas mantidas") or "") .. "). Barra 4: conversa. Barra 5: grupo e sistema. Barra 7: animações. Barra 8: masmorra (do 8º botão em diante).")
  if r.daConta > 0 then
    print(RC.CINZA .. r.daConta .. " foram como macros da conta (as do personagem já estavam no limite).|r")
  end
  if #r.semEspaco > 0 then
    print(RC.CINZA .. "Sem espaço para: " .. table.concat(r.semEspaco, ", ") .. ". Apague macros velhas no /macro e rode de novo.|r")
  end
  if #r.semBarra > 0 then
    print(RC.CINZA .. "Não achei na tela: " .. table.concat(r.semBarra, ", ") .. ". Ligue em Esc > Opções > Barras de ação.|r")
  end
  print(RC.CINZA .. "As de grupo (Seguir, Ajudar, Esc>Am...) ficam no /macro: arraste para onde quiser. A barra 6 é dos consumíveis (/rafon consumiveis). Não gostou? /rafon macros desfazer|r")
end
RC.ajudaExtra = (RC.ajudaExtra or "") .. ", /rafon macros (barras 4, 5, 7 e 8), /rafon macros desfazer"
