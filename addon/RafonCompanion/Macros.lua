-- Rafon Companion: /rafon macros (1.37.0; 1.38.0 com ícones, nomes e barras 4, 5 e 7)
-- Pedido do Rafa em 06/12/2026. Cria macros e põe nas barras de ação 6 (dia a dia),
-- 4 (conversa), 5 (utilidades) e 7 (engraçadas).
-- Só roda quando o Rafa digita, só fora de combate e guarda uma cópia das barras antes.
-- Macro do Rafa com o mesmo nome não é apagada nem trocada: só vai para a barra.
-- Só as macros criadas por nós (mesmo texto) ganham ícone novo.
-- /rafon macros desfazer volta as barras como estavam (as macros ficam no /macro).
local _, RC = ...

local ICONE = 134400 -- ponto de interrogação: com #showtooltip o jogo mostra o ícone da magia

-- magia = ícone tirado da própria magia (o jogo informa). icone = nome do ícone do jogo:
-- conferido com GetFileIDFromPath; se o jogo não reconhecer, fica o "?".
-- rotulo (até 7 letras) e cat = nome colorido em cima do botão, igual ao das magias.
local BARRAS = {
  {
    nome = "barra 6", botao = "MultiBar5Button", inicio = 145,
    macros = {
      { nome = "Seguir", corpo = "/follow party1", rotulo = "Seguir", cat = "util", icone = "Ability_Rogue_Sprint" },
      { nome = "Ajudar", corpo = "/assist party1", rotulo = "Ajudar", cat = "dano", icone = "Ability_DualWield" },
      { nome = "EscudoAmigo", corpo = "#showtooltip Palavra de Poder: Escudo\n/cast [@party1,help,nodead] Palavra de Poder: Escudo", rotulo = "Esc>Am", cat = "def", magia = "Palavra de Poder: Escudo" },
      { nome = "RenovarAmigo", corpo = "#showtooltip Renovar\n/cast [@party1,help,nodead] Renovar", rotulo = "Ren>Am", cat = "cura", magia = "Renovar" },
      { nome = "CuraAmigo", corpo = "#showtooltip Cura\n/cast [@party1,help,nodead] Cura", rotulo = "Cur>Am", cat = "cura", magia = "Cura" },
      { nome = "FortAmigo", corpo = "#showtooltip Palavra de Poder: Fortitude\n/cast [@party1,help,nodead] Palavra de Poder: Fortitude", rotulo = "Vid>Am", cat = "buff", magia = "Palavra de Poder: Fortitude" },
      { nome = "DissiparAmigo", corpo = "#showtooltip Dissipar Magia\n/cast [@party1,help,nodead] Dissipar Magia", rotulo = "Dis>Am", cat = "cura", magia = "Dissipar Magia" },
      { nome = "CuraMouse", corpo = "#showtooltip Cura Inferior\n/cast [@mouseover,help,nodead][help,nodead][@player] Cura Inferior", rotulo = "Mouse", cat = "cura", magia = "Cura Inferior" },
      { nome = "Caveira", corpo = '/run SetRaidTarget("target", 8)', rotulo = "Caveira", cat = "ctrl", icone = "INV_Misc_Bone_HumanSkull_01" },
      { nome = "SemMana", corpo = "/oom\n/p Estou sem mana, vou beber!", rotulo = "SemMana", cat = "fala", icone = "Spell_Shadow_ManaBurn" },
      { nome = "Espera", corpo = "/wait\n/p Espera um pouco, vou beber.", rotulo = "Espera", cat = "fala", icone = "INV_Drink_07" },
      { nome = "Socorro", corpo = "/helpme\n/p Socorro! Me ajuda!", rotulo = "Socorro", cat = "fala", icone = "Spell_Holy_Heal02" },
    },
  },
  {
    nome = "barra 4", botao = "MultiBarRightButton", inicio = 25, dentro = true,
    macros = {
      { nome = "Vamos", corpo = "/followme\n/p Vamos! Me segue.", rotulo = "Vamos", cat = "fala", icone = "Spell_Nature_Swiftness" },
      { nome = "Pronto", corpo = "/ready\n/p Pronto!", rotulo = "Pronto", cat = "fala", icone = "Ability_Warrior_BattleShout" },
      { nome = "Cuidado", corpo = "/incoming\n/p Cuidado, vem mais monstro!", rotulo = "Cuidado", cat = "fala", icone = "Ability_Warrior_Challange" },
      { nome = "Paz", corpo = "/wave\n/s Hi! We are new here and we come in peace :)", rotulo = "Paz", cat = "fala", icone = "INV_Misc_Gift_01" },
      { nome = "Valeu", corpo = "/thank\n/s Thanks!", rotulo = "Valeu", cat = "fala", icone = "Spell_Holy_HolyBolt" },
      { nome = "Oi", corpo = "/hello\n/s Hello!", rotulo = "Oi", cat = "fala", icone = "INV_Misc_Head_Human_01" },
      { nome = "Tchau", corpo = "/bye\n/s Bye, good luck!", rotulo = "Tchau", cat = "fala", icone = "INV_Misc_Rune_01" },
      { nome = "Desculpa", corpo = "/sorry\n/s Sorry!", rotulo = "Descul", cat = "fala", icone = "Spell_Holy_Restoration" },
      { nome = "Puxa", corpo = "/p Pode puxar o próximo!", rotulo = "Puxa", cat = "fala", icone = "Ability_Warrior_Charge" },
      { nome = "Loot", corpo = "/p Pode pegar o item, é seu!", rotulo = "Loot", cat = "fala", icone = "INV_Misc_Bag_08" },
      { nome = "Buff", corpo = "/p Espera, vou passar buff!", rotulo = "Buff", cat = "fala", magia = "Palavra de Poder: Fortitude" },
      { nome = "Dado", corpo = "/roll", rotulo = "Dado", cat = "util", icone = "INV_Misc_Dice_01" },
    },
  },
  {
    nome = "barra 5", botao = "MultiBarLeftButton", inicio = 37, dentro = true,
    macros = {
      { nome = "Recarregar", corpo = "/reload", rotulo = "Recarr", cat = "util", icone = "Trade_Engineering" },
      { nome = "Inimigo", corpo = "/targetenemy", rotulo = "Inimigo", cat = "dano", icone = "Ability_Hunter_SniperShot" },
      { nome = "LimparAlvo", corpo = "/cleartarget", rotulo = "Limpar", cat = "util", icone = "Ability_Vanish" },
      { nome = "Convidar", corpo = "/invite", rotulo = "Convida", cat = "util", icone = "INV_Scroll_03" },
      { nome = "Inspecionar", corpo = "/inspect", rotulo = "Inspec", cat = "util", icone = "Spell_Holy_MindVision" },
      { nome = "Trocar", corpo = "/trade", rotulo = "Trocar", cat = "util", icone = "INV_Misc_Coin_01" },
      { nome = "SeguirAlvo", corpo = "/follow", rotulo = "SegAlvo", cat = "util", icone = "Ability_Tracking" },
      { nome = "TempoJogado", corpo = "/played", rotulo = "Tempo", cat = "util", icone = "INV_Misc_PocketWatch_01" },
      { nome = "AFK", corpo = "/afk", rotulo = "AFK", cat = "util", icone = "Spell_Nature_Sleep" },
      { nome = "Questie", corpo = "/questie", rotulo = "Questie", cat = "util", icone = "INV_Misc_Book_09" },
      { nome = "PainelRafon", corpo = "/rafon", rotulo = "Painel", cat = "util", icone = "INV_Misc_Map_01" },
      { nome = "ArrumarBarra", corpo = "/rafon barra", rotulo = "Barra", cat = "util", icone = "Trade_BlackSmithing" },
    },
  },
  {
    nome = "barra 7", botao = "MultiBar6Button", inicio = 157,
    macros = {
      { nome = "Dancar", corpo = "/dance", rotulo = "Dançar", cat = "fun", icone = "Spell_Holy_PowerInfusion" },
      { nome = "Rir", corpo = "/lol", rotulo = "Rir", cat = "fun", icone = "Spell_Nature_Polymorph" },
      { nome = "Aplaudir", corpo = "/cheer", rotulo = "Aplaus", cat = "fun", icone = "Spell_Holy_SealOfMight" },
      { nome = "Dedo", corpo = "/rude", rotulo = "Dedo", cat = "fun", icone = "Ability_Warrior_Disarm" },
      { nome = "Galinha", corpo = "/chicken", rotulo = "Galinha", cat = "fun", icone = "Spell_Magic_PolymorphChicken" },
      { nome = "Beijo", corpo = "/kiss", rotulo = "Beijo", cat = "fun", icone = "INV_Misc_Gift_02" },
      { nome = "Musculo", corpo = "/flex", rotulo = "Músculo", cat = "fun", icone = "Ability_Warrior_Revenge" },
      { nome = "Pum", corpo = "/fart", rotulo = "Pum", cat = "fun", icone = "Spell_Nature_Cyclone" },
      { nome = "Chorar", corpo = "/cry", rotulo = "Chorar", cat = "fun", icone = "Spell_Frost_FrostBolt02" },
      { nome = "Amor", corpo = "/love\n/s <3 {rt1} <3", rotulo = "Amor", cat = "fun", icone = "Spell_Holy_Heal" },
      { nome = "Emojis", corpo = "/s {rt1} {rt2} {rt3} {rt4} {rt5} {rt6} {rt7} {rt8}", rotulo = "Emojis", cat = "fun", icone = "INV_Misc_Gem_Variety_01" },
      { nome = "Piada", corpo = "/silly", rotulo = "Piada", cat = "fun", icone = "INV_Misc_Note_01" },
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
  if m.icone then
    if GetFileIDFromPath then return GetFileIDFromPath("Interface\\Icons\\" .. m.icone) or ICONE end
    return m.icone
  end
  return ICONE
end
RC.iconeDaMacro = iconeDe

--- Cria as macros que faltam, dá ícone às nossas e põe tudo nas barras 6, 4, 5 e 7.
--- Devolve um resumo ou nil + motivo.
function RC.criarMacros()
  if InCombatLockdown and InCombatLockdown() then return nil, "Saia do combate primeiro." end
  if not (CreateMacro and GetMacroIndexByName and PickupMacro and PlaceAction and GetActionInfo) then
    return nil, "Este cliente não permite criar macros por addon."
  end
  local db = RafonCompanionDB
  db.ui = db.ui or {}

  -- cópia das 3 barras antes de mexer
  local copia, inicios, semBarra = {}, {}, {}
  for i, b in ipairs(BARRAS) do
    local inicio, tem = inicioDaBarra(b)
    inicios[i] = inicio
    if not tem then semBarra[#semBarra + 1] = b.nome end
    for k = 0, #b.macros - 1 do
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
      local icone = iconeDe(m)
      local idx = indiceDaMacro(m.nome)
      if idx then
        local corpo
        if GetMacroInfo then corpo = select(3, GetMacroInfo(idx)) end
        if corpo and EditMacro and semEspacoNoFim(corpo) == semEspacoNoFim(m.corpo) then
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
      if idx then
        PickupMacro(idx)
        PlaceAction(inicios[i] + k - 1)
        if ClearCursor then ClearCursor() end -- o que estava no lugar volta para o cursor: descarta
        r.postas = r.postas + 1
      else
        r.semEspaco[#r.semEspaco + 1] = m.nome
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
    if not n then print(RC.COR .. "Rafon Companion|r: " .. erro) return end
    print(RC.COR .. "Rafon Companion|r: barras 6, 4, 5 e 7 voltaram como estavam (" .. n .. " lugares). As macros continuam no /macro.")
    return
  end
  local r, erro = RC.criarMacros()
  if not r then print(RC.COR .. "Rafon Companion|r: " .. erro) return end
  print(RC.COR .. "Rafon Companion|r: " .. r.postas .. " macros nas barras (" .. r.criadas .. " novas, " .. r.atualizadas .. " com ícone novo"
    .. (r.suas > 0 and (", " .. r.suas .. " suas mantidas") or "") .. "). Barra 6: dia a dia. Barra 4: conversa. Barra 5: utilidades. Barra 7: engraçadas.")
  if r.daConta > 0 then
    print(RC.CINZA .. r.daConta .. " foram como macros da conta (as do personagem já estavam no limite).|r")
  end
  if #r.semEspaco > 0 then
    print(RC.CINZA .. "Sem espaço para: " .. table.concat(r.semEspaco, ", ") .. ". Apague macros velhas no /macro e rode de novo.|r")
  end
  if #r.semBarra > 0 then
    print(RC.CINZA .. "Não achei na tela: " .. table.concat(r.semBarra, ", ") .. ". Ligue em Esc > Opções > Barras de ação.|r")
  end
  print(RC.CINZA .. "As do amigo (Seguir, Ajudar, Esc>Am...) usam quem está no grupo com você. Não gostou? /rafon macros desfazer|r")
end
RC.ajudaExtra = (RC.ajudaExtra or "") .. ", /rafon macros (barras 6, 4 e 5), /rafon macros desfazer"
