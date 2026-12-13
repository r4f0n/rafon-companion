-- Bússola de Azeroth: SERVIÇOS DAS CIDADES (versão 1.32)
-- Pinos no mapa (M) para leilão, banco, correio, conserto, treinadores, voo, estalagem...
-- Passe o mouse para ver o nome do NPC e o que ele faz. Clique no pino (ou use /rafon ir leilao)
-- e a seta aponta para lá. Dados do Wowhead Classic (data/meta/servicos-cidades.json).
-- Só mostra informação: não mexe em nada no jogo.
local _, RC = ...
if not RC then return end

local seguro = RC.seguro

-- Ícone e palavras do /rafon ir de cada tipo de serviço
local CATEGORIAS = {
  leilao = { icone = "Interface\\Minimap\\Tracking\\Auctioneer", palavras = { "leilao", "ah", "leiloeiro" } },
  banco = { icone = "Interface\\Minimap\\Tracking\\Banker", palavras = { "banco", "banqueiro" } },
  correio = { icone = "Interface\\Minimap\\Tracking\\Mailbox", palavras = { "correio", "carta", "cartas", "caixa" } },
  conserto = { icone = "Interface\\Minimap\\Tracking\\Repair", palavras = { "conserto", "consertar", "reparo", "reparar" } },
  reagentes = { icone = "Interface\\Minimap\\Tracking\\Reagents", palavras = { "reagentes", "reagente" } },
  varinhas = { icone = "Interface\\GossipFrame\\VendorGossipIcon", palavras = { "varinha", "varinhas" } },
  tecido = { icone = "Interface\\GossipFrame\\VendorGossipIcon", palavras = { "tecido", "roupa", "roupas" } },
  comida = { icone = "Interface\\Minimap\\Tracking\\Food", palavras = { "comida", "agua", "bebida" } },
  vendedor = { icone = "Interface\\GossipFrame\\VendorGossipIcon", palavras = { "vendedor", "bolsa", "bolsas", "loja" } },
  transmog = { icone = "Interface\\GossipFrame\\VendorGossipIcon", palavras = { "transmog", "transmogrificador", "skin", "skins", "aparencia", "visual" } },
  classe = { icone = "Interface\\Minimap\\Tracking\\Class", palavras = { "treinador", "classe" } },
  profissao = { icone = "Interface\\Minimap\\Tracking\\Profession", palavras = { "profissao", "profissoes" } },
  armas = { icone = "Interface\\GossipFrame\\TrainerGossipIcon", palavras = { "armas", "arma" } },
  montaria = { icone = "Interface\\GossipFrame\\TrainerGossipIcon", palavras = { "montaria", "montarias" } },
  voo = { icone = "Interface\\Minimap\\Tracking\\FlightMaster", palavras = { "voo", "grifo", "voar" } },
  estalagem = { icone = "Interface\\Minimap\\Tracking\\Innkeeper", palavras = { "estalagem", "taberna", "pedra" } },
  estabulo = { icone = "Interface\\Minimap\\Tracking\\StableMaster", palavras = { "estabulo" } },
  guilda = { icone = "Interface\\GossipFrame\\TabardGossipIcon", palavras = { "guilda", "tabardo" } },
  batalha = { icone = "Interface\\Minimap\\Tracking\\BattleMaster", palavras = { "batalha", "pvp" } },
}
RC.CATEGORIAS_SERVICO = CATEGORIAS

-- Caixinha da aba Opções que liga cada grupo
local OPCAO_DO_GRUPO = { comercio = "servComercio", treino = "servTreino", viagem = "servViagem", outros = "servViagem" }

--- Tira acentos e deixa minúsculo (para "leilão" achar "leilao")
local ACENTOS = {
  ["á"] = "a", ["à"] = "a", ["ã"] = "a", ["â"] = "a", ["é"] = "e", ["ê"] = "e", ["í"] = "i",
  ["ó"] = "o", ["õ"] = "o", ["ô"] = "o", ["ú"] = "u", ["ç"] = "c",
  ["Á"] = "a", ["À"] = "a", ["Ã"] = "a", ["Â"] = "a", ["É"] = "e", ["Ê"] = "e", ["Í"] = "i",
  ["Ó"] = "o", ["Õ"] = "o", ["Ô"] = "o", ["Ú"] = "u", ["Ç"] = "c",
}
function RC.semAcento(s)
  s = tostring(s or "")
  s = s:gsub("[\195][\128-\191]", function(c) return ACENTOS[c] or c end)
  return (s:lower():gsub("^%s+", ""):gsub("%s+$", ""))
end

function RC.servicos()
  return (RafonCompanionDados and RafonCompanionDados.servicos) or {}
end

-- Pinos prontos (montados uma vez; os textos não mudam)
local prontos
function RC.recarregarServicos() prontos = nil end
local function pinosProntos()
  if prontos then return prontos end
  prontos = {}
  for _, s in ipairs(RC.servicos()) do
    if s.m and s.x and s.y then
      local cat = CATEGORIAS[s.c] or {}
      prontos[#prontos + 1] = {
        tipo = "servico",
        icone = cat.icone or "Interface\\GossipFrame\\VendorGossipIcon",
        l = s,
        titulo = s.t .. (s.v == false and (RC.CINZA .. " (não confirmado)|r") or ""),
        sub = s.n,
        desc = s.d,
        servico = s,
        grupo = s.g,
      }
    end
  end
  return prontos
end

-- Já existe pino do roteiro (estalagem / voo / treinador de Sacerdote) no mesmo lugar?
local MESMO_LUGAR = 2 -- % do mapa
local TIPO_ROTEIRO = { estalagem = "estalagem", voo = "voo" }
local function repetido(m, lista)
  local s = m.servico
  local tipo = TIPO_ROTEIRO[s.c] or (s.c == "classe" and s.t == "Treinador de Sacerdote" and "treinador") or nil
  if not tipo then return false end
  for _, o in ipairs(lista) do
    if o.tipo == tipo and o.l and o.l.m == s.m and o.l.x and math.abs(o.l.x - s.x) < MESMO_LUGAR and math.abs(o.l.y - s.y) < MESMO_LUGAR then
      return true
    end
  end
  return false
end

--- Põe os serviços na lista de marcadores do mapa-múndi (respeitando as caixinhas da aba Opções)
function RC.marcadoresServicos(lista)
  if not RC.opcao("servicos") then return end
  local n = #lista
  for _, m in ipairs(pinosProntos()) do
    if RC.opcao(OPCAO_DO_GRUPO[m.grupo] or "servViagem") and not repetido(m, lista) then
      n = n + 1
      lista[n] = m
    end
  end
end

-- ---------- /rafon ir <serviço> ----------
local function categoriaDaPalavra(p)
  for chave, cat in pairs(CATEGORIAS) do
    if p == chave then return chave end
    for _, w in ipairs(cat.palavras) do
      if p == w then return chave end
    end
  end
  return nil
end

--- Serviços que combinam com o que foi digitado: tipo ("leilao"), título ("sacerdote", "alquimia") ou nome do NPC
function RC.servicosQueCombinam(texto)
  local p = RC.semAcento(texto)
  if p == "" then return {}, nil end
  local cat = categoriaDaPalavra(p)
  local achados = {}
  for _, s in ipairs(RC.servicos()) do
    local combina
    if cat then
      combina = s.c == cat
    else
      combina = RC.semAcento(s.t):find(p, 1, true) ~= nil or RC.semAcento(s.n):find(p, 1, true) ~= nil
    end
    if combina and s.m and s.x then achados[#achados + 1] = s end
  end
  return achados, cat
end

--- O mais perto de você (mesmo continente). Se o jogo não der a distância, o primeiro do seu mapa.
function RC.servicoMaisPerto(lista)
  local melhor, melhorDist
  for _, s in ipairs(lista) do
    local d = RC.direcaoPara and RC.direcaoPara(s)
    if d and (not melhorDist or d < melhorDist) then melhor, melhorDist = s, d end
  end
  if melhor then return melhor, melhorDist end
  local mapa = C_Map and C_Map.GetBestMapForUnit and C_Map.GetBestMapForUnit("player")
  for _, s in ipairs(lista) do
    if s.m == mapa then return s end
  end
  return lista[1]
end

local function listaDePalavras()
  return "leilao, banco, correio, conserto, reagentes, varinha, tecido, comida, vendedor, treinador, sacerdote, " ..
    "profissao (ou o nome: alquimia, mineracao...), armas, montaria, voo, estalagem, guilda, batalha, transmog"
end

RC.comandos.ir = function(resto)
  local p = RC.semAcento(resto)
  if p == "" then
    if RC.alvoServico and RC.alvoServico() then
      RC.definirAlvoServico(nil)
      print(RC.COR .. "Bússola de Azeroth|r: a seta voltou para a rota.")
    else
      print(RC.COR .. "Bússola de Azeroth|r: /rafon ir <serviço> aponta a seta para o mais perto. Ex.: /rafon ir leilao")
      print(RC.CINZA .. "Serviços: " .. listaDePalavras() .. ".|r")
    end
    return
  end
  local lista, cat = RC.servicosQueCombinam(p)
  if #lista == 0 then
    if cat == "transmog" then
      print(RC.COR .. "Bússola de Azeroth|r: o Transmogrificador é do WoW Forever e ainda não está no mapa do app. " ..
        "Abra o mapa (M), passe o mouse no ícone dele e mande o nome e as coordenadas (\"Cursor\") para o Claude.")
    else
      print(RC.COR .. "Bússola de Azeroth|r: não achei \"" .. (resto or "") .. "\" nas cidades do app. Serviços: " .. listaDePalavras() .. ".")
    end
    return
  end
  local s, dist = RC.servicoMaisPerto(lista)
  local cat2 = CATEGORIAS[s.c] or {}
  if RC.alvoServico and RC.alvoServico() == s then RC.definirAlvoServico(nil) end -- não desliga ao repetir o comando
  RC.definirAlvoServico(s, cat2.icone)
  print(RC.COR .. "Bússola de Azeroth|r: seta apontando para " .. s.t .. " (" .. (s.n or "?") .. "), em " .. (s.zn or "?") ..
    (dist and (", a " .. math.floor(dist) .. " jardas") or "") .. ". /rafon ir sozinho volta para a rota.")
end
RC.ajudaExtra = (RC.ajudaExtra or "") .. ", /rafon ir <leilao|banco|correio|...>"

-- Ao mudar as caixinhas, o mapa aberto se atualiza na hora
for _, chave in ipairs({ "servicos", "servComercio", "servTreino", "servViagem" }) do
  RC.aoMudarOpcao[chave] = function()
    if WorldMapFrame and WorldMapFrame.IsShown and WorldMapFrame:IsShown() and RC.atualizarMapaMundi then
      seguro("mapa", RC.atualizarMapaMundi)
    end
  end
end
