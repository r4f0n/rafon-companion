-- Rafon Companion: /rafon macros (1.37.0, pedido do Rafa em 06/12/2026)
-- Cria 12 macros só deste personagem e põe na barra de ações 6.
-- Só roda quando o Rafa digita, só fora de combate e guarda uma cópia da barra antes.
-- Macro que já existe com o mesmo nome não é apagada nem trocada: só vai para a barra.
-- /rafon macros desfazer volta a barra 6 como estava (as macros ficam no /macro).
local _, RC = ...

local ICONE = 134400 -- ponto de interrogação: com #showtooltip o jogo mostra o ícone da magia

local MACROS = {
  { nome = "Seguir", corpo = "/follow party1" },
  { nome = "Ajudar", corpo = "/assist party1" },
  { nome = "EscudoAmigo", corpo = "#showtooltip Palavra de Poder: Escudo\n/cast [@party1,help,nodead] Palavra de Poder: Escudo" },
  { nome = "RenovarAmigo", corpo = "#showtooltip Renovar\n/cast [@party1,help,nodead] Renovar" },
  { nome = "CuraMouse", corpo = "#showtooltip Cura Inferior\n/cast [@mouseover,help,nodead][help,nodead][@player] Cura Inferior" },
  { nome = "Caveira", corpo = '/run SetRaidTarget("target", 8)' },
  { nome = "SemMana", corpo = "/oom\n/p Estou sem mana, vou beber!" },
  { nome = "Socorro", corpo = "/helpme\n/p Socorro! Me ajuda!" },
  { nome = "Vamos", corpo = "/followme\n/p Vamos! Me segue." },
  { nome = "Paz", corpo = "/wave\n/s Hi! We are new here and we come in peace :)" },
  { nome = "Valeu", corpo = "/thank\n/s Thanks!" },
  { nome = "Recarregar", corpo = "/reload" },
}
RC.MACROS = MACROS

--- Primeiro lugar (action slot) da barra 6. No cliente novo é a MultiBar5 (145 a 156).
local function inicioDaBarra6()
  local b = _G["MultiBar5Button1"]
  local slot = b and (tonumber(b.action) or (b.GetAttribute and tonumber(b:GetAttribute("action"))))
  return slot or 145, b ~= nil
end

local function indiceDaMacro(nome)
  local i = GetMacroIndexByName and GetMacroIndexByName(nome)
  if i and i > 0 then return i end
end

--- Cria as macros que faltam e põe as 12 na barra 6. Devolve um resumo ou nil + motivo.
function RC.criarMacros()
  if InCombatLockdown and InCombatLockdown() then return nil, "Saia do combate primeiro." end
  if not (CreateMacro and GetMacroIndexByName and PickupMacro and PlaceAction and GetActionInfo) then
    return nil, "Este cliente não permite criar macros por addon."
  end
  local db = RafonCompanionDB
  db.ui = db.ui or {}
  local inicio, temBarra = inicioDaBarra6()

  -- cópia da barra 6 antes de mexer
  local copia = {}
  for i = 0, #MACROS - 1 do
    local tipo, id = GetActionInfo(inicio + i)
    copia[inicio + i] = { tipo = tipo or "vazio", id = id }
  end
  db.ui.macrosCopia = { quando = time(), acoes = copia }

  local doPersonagem = 0
  if GetNumMacros then
    local _, n = GetNumMacros()
    doPersonagem = tonumber(n) or 0
  end
  local limite = MAX_CHARACTER_MACROS or 18

  local criadas, jaTinha, semEspaco, postas = 0, 0, {}, 0
  if ClearCursor then ClearCursor() end
  for i, m in ipairs(MACROS) do
    local idx = indiceDaMacro(m.nome)
    if idx then
      jaTinha = jaTinha + 1
    elseif doPersonagem < limite then
      local ok, novo = pcall(CreateMacro, m.nome, ICONE, m.corpo, true)
      if ok and novo and novo > 0 then
        idx = novo
        criadas = criadas + 1
        doPersonagem = doPersonagem + 1
      end
    end
    if idx then
      PickupMacro(idx)
      PlaceAction(inicio + i - 1)
      if ClearCursor then ClearCursor() end -- o que estava no lugar volta para o cursor: descarta
      postas = postas + 1
    else
      semEspaco[#semEspaco + 1] = m.nome
    end
  end
  if ClearCursor then ClearCursor() end
  return { criadas = criadas, jaTinha = jaTinha, postas = postas, semEspaco = semEspaco, temBarra = temBarra }
end

RC.comandos.macros = function(resto)
  if resto == "desfazer" then
    local n, erro = RC.desfazerBarra("macrosCopia")
    if not n then print(RC.COR .. "Rafon Companion|r: " .. erro) return end
    print(RC.COR .. "Rafon Companion|r: barra 6 voltou como estava (" .. n .. " lugares). As macros continuam no /macro.")
    return
  end
  local r, erro = RC.criarMacros()
  if not r then print(RC.COR .. "Rafon Companion|r: " .. erro) return end
  print(RC.COR .. "Rafon Companion|r: " .. r.postas .. " macros na barra 6 (" .. r.criadas .. " novas, " .. r.jaTinha .. " já existiam).")
  if #r.semEspaco > 0 then
    print(RC.CINZA .. "Sem espaço para: " .. table.concat(r.semEspaco, ", ") .. ". Apague macros velhas do personagem no /macro e rode de novo.|r")
  end
  if not r.temBarra then
    print(RC.CINZA .. "Não achei a barra 6 na tela. Ligue em Esc > Opções > Barras de ação.|r")
  end
  print(RC.CINZA .. "Seguir, Ajudar, EscudoAmigo e RenovarAmigo usam quem está no grupo com você. Não gostou? /rafon macros desfazer|r")
end
RC.ajudaExtra = (RC.ajudaExtra or "") .. ", /rafon macros (barra 6), /rafon macros desfazer"
