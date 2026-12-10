# Dados do jogo e do progresso

## Onde fica cada coisa
| Arquivo | Conteúdo |
|---|---|
| `data/meta/mundo.json` | Regiões, zonas (com `ordem` no roteiro) e cadeias extras |
| `data/meta/cadeias-<zona>.json` | Cadeias da zona. O 1º item pode ser `{ zonaInfo }` (e `pontosUteis` em Altaforja) |
| `data/quests/<zona>.json` | Lista de quests da zona (tipo `Quest`) |
| `data/meta/xp-cata.json` | XP necessário para passar de cada nível ao próximo (1 a 59 iguais ao Classic) |
| `data/meta/sacerdote-magias.json` | Magias do treinador por nível (`DadosMagias`). Os custos ainda estão `null` (⚠️ não confirmados) |
| `data/meta/bruxo-magias.json` | Magias do treinador de **Bruxo** (mesmo formato), para o app do amigo. Lista, nível e custo do treinador de Ventobravo no Wowhead Classic (`npc=461`, aba *Teaches*); nome e texto PT-BR do tooltip. Treinadores = pinos "Treinador de Bruxo" do `servicos-cidades.json`. As magias iniciais e os demônios das missões têm `naoTreinador: true` e `comoAprende` ("já começa sabendo", "missão de classe"); as de talento (Sombra Ardente, Sifão de Vida, Conflagrar, Pacto Sombrio) também, para não virarem alerta. Custos do WoW Forever podem ser outros |
| `data/meta/sacerdote-talentos.json` | Talentos **do WoW Forever** (lidos do jogo pelo addon 1.30: nó `no`, linha, coluna, máximo, o que libera e a descrição que o jogo mostrou), build solo de Sombra ponto a ponto (sugestão, ⚠️ sem guia oficial), build de cura e custo de reset (`DadosTalentos`). Os talentos do Forever **não são os do Classic** (ex.: Especialização em Varinha vai até 2) |
| `data/meta/guia-regiao.json` | Pontos de voo, estalagens (Pedra de Regresso), profissões e dicas de ouro (`GuiaRegiao`) |
| `data/meta/servicos-cidades.json` | **Serviços das cidades** (`ServicosCidades`): leilão, banco, correio, conserto, reagentes, varinhas, roupas de tecido, comida, vendedores, treinadores de classe e de profissão, mestre de armas, montaria, voo, estalagem, estábulo, guilda e mestre de batalha. Um item por pino: `categoria`, `grupo` (filtro do addon), `titulo` (o que é), `descricao` (o que faz), `npcs` (nomes PT-BR juntos no mesmo lugar), `uiMapId`, `coords` e `fonte`. **Gerado por `npm run servicos:buscar`** (veja abaixo). Itens com `manual: true` (posição de guia ou que o Rafa confirmou no jogo) a busca não apaga, a não ser que o Wowhead passe a trazer o mesmo serviço na mesma cidade (foi o que aconteceu com o Transmogrificador) |
| `data/meta/consumiveis.json` | **Lista de compras do leilão** (aba 🛒 Compras, tipo `DadosConsumiveis`): uma aba por menu do leilão (Consumíveis → Comida e Bebida, Poções, Elixires, Pergaminhos, Bandagens). Cada linha (ex.: "Poção de mana") tem as versões da mais fraca para a mais forte, com `id`, `nome`, `nivel` (ou `primeirosSocorros` nas bandagens) e `efeito` **copiados do tooltip do Wowhead Forever** (`nether.wowhead.com/forever/pt/tooltip/item/ID`), porque no Forever nomes e valores mudam (ex.: o "Elixir de Defesa" de nível 16 do Classic se chama "Elixir de Defesa Inferior"; o Elixir de Sabedoria dá só +3 de Intelecto). Elixires de Espírito, Clérigo e Sangue de Mago são itens próprios do Forever (ids 250xxx). `levar` (quantas na bolsa) e `quando` (`sempre`, `chefe`, `grupo`, `fuga`) são sugestão do app. `rotulo` (até 7 letras) e `cor` viram o nome em cima do botão no addon, e `naBarra: false` deixa a linha fora do `/rafon consumiveis` (comida e bebida). Fuga: Poção de Rapidez e de Invisibilidade. `classes` limita a linha (ex.: bebida e mana só para quem usa mana; Espírito e Clérigo só Sacerdote). O `classe:testar` confere ids repetidos e a ordem das versões |
| `data/meta/npcs-pt.json` | Cache do conferidor: nome EN do NPC → id do Wowhead + nome PT-BR oficial |
| `%APPDATA%\RafonCompanion\progresso.json` | Progresso do usuário (tipo `EstadoSalvo`) |
| `%APPDATA%\RafonCompanion\backups\` | Cópia diária automática (últimas 14) |

## Campos da quest (`shared/types.ts → Quest`)
| Campo | Uso |
|---|---|
| `id` | `"q"` + id do Wowhead **Classic** |
| `nomePt` / `nomeEn` | Nome no cliente PT-BR / em inglês |
| `nivel` / `nivelMin` | Nível da quest / nível mínimo para pegar |
| `zona` / `cadeia` / `ordem` | Onde aparece no mapa e a ordem sugerida |
| `tipo` | `matar`, `coletar`, `falar`, `explorar`, `masmorra`, `usar` (define o ícone) |
| `principal` | `true` só para as cadeias que contam a história da zona e levam adiante (ex.: cervejaria de Dun Morogh, escavação de Loch Modan). Quest avulsa, sem cadeia, é `false` (ex.: q267 foi corrigida). A **rota principal** (`shared/rota.ts`) = principais + os pré-requisitos delas, numerada por nível → zona → `ordem` |
| `classe` / `raca` | `null` = todos; `"sacerdote"` = só Sacerdote; `"bruxo"` = só Bruxo (o app do amigo). `raca`: `"gnomo"`, `"humano"`... Zona que não tem nenhuma quest para o personagem não aparece no mapa (as de Bruxo não aparecem para o Rafon) |
| `quemDa` / `quemRecebe` | NPC, zona, local e `coords` (`null` se não confirmadas) |
| `preRequisitos` / `proximas` | Ids que ligam as quests (podem apontar para outras zonas) |
| `xp` | XP no nível certo (`null` se não confirmado) |
| `objetivo`, `oQueFazer`, `dica`, `cuidado` | Textos curtos em PT-BR |
| `recompensas` | Dinheiro, `escolha` (escolher 1 ou receber todos) e itens com `bomParaSacerdote` |
| `equipamentoUtil` | Dá equipamento útil para Sacerdote (usado no filtro 🛡️) |
| `fonte` | URLs consultadas (obrigatório) |
| `verificado` | `true` = núcleo confirmado: existe no Classic, nome PT-BR oficial e NPCs certos. Se `false`, o nó mostra ⚠️ |
| `naoVerificado` | Detalhes pendentes (coordenadas, XP, itens). Aparecem com ⚠️ dentro do cartão |
| `objetivoOficial` | Texto do Wowhead PT-BR, preenchido pelo `conferir:wowhead` |

## Encaixar uma quest que o Rafa mandou por print
1. Rode `npm run achar -- "Nome no print"`. Ele mostra o id, o objetivo oficial e se a quest já está no mapa.
2. Se estiver fora, adicione-a ao JSON da zona certa, ligando `preRequisitos`/`proximas`.
3. Rode `npm run conferir:wowhead -- <zona>` e depois `npm run validar:dados`.

## Como adicionar o próximo trecho (ex.: Pantanal)
Zonas no mapa hoje: Vale Cristalgida, Dun Morogh, Altaforja, Loch Modan (Reinos do Leste), Costa Negra e Darnassus (Kalimdor) e Pantanal (Reinos do Leste). **Pantanal e Costa Negra estão completos** (todas as quests da Aliança do Wowhead Classic, menos as de outras classes, da Horda, de eventos e as do Season of Discovery), com as cadeias tiradas da série do Wowhead e as avulsas em `<zona>-avulsas`. Só para o Bruxo: Floresta de Elwynn, Ventobravo e Sertões, com as missões de classe dos demônios (cadeias `<zona>-bruxo`: Diabrete, Emissário do Caos, Súcubo e Caçador Vil). Uma corrente que passa por várias zonas usa uma cadeia por zona (ex.: `costa-negra-prospector`, `darnassus-prospector`, `pantanal-prospector`), ligadas por `preRequisitos`/`proximas`.

1. Crie `data/quests/loch-modan.json` (lista de `Quest`) e `data/meta/cadeias-loch-modan.json`.
2. A zona já existe em `mundo.json`. Para uma zona nova, adicione-a lá com `ordem`.
3. Rode `npm run conferir:wowhead` para confirmar os nomes PT-BR.
4. Rode `npm run validar:dados`. Erros (❌) param o build; avisos (⚠️) só informam.
5. `npm start`. O progresso do usuário não é tocado.

## Serviços das cidades (`npm run servicos:buscar`)
- Zonas: Altaforja, Ventobravo, Darnassus, Dun Morogh (Kharanos), Loch Modan (Thelsamar), Pantanal (Menethil), Floresta de Elwynn e Teldrassil. Para incluir outra, acrescente em `ZONAS` no `scripts/buscar-servicos.ts` (id da zona no Wowhead Classic).
- De onde vem cada coisa (nada inventado):
  - a **função** vem da etiqueta do NPC na lista da zona do Wowhead Classic PT-BR (ex.: "Caixa do Banco", "Treinamento de Sacerdotes"); leiloeiros pelo nome ("Leiloeiro ...");
  - as **coordenadas** vêm do tooltip do NPC (`nether.wowhead.com`, campo `map`); só entra NPC que está na própria zona;
  - **"Pode consertar"** vem da página do NPC (só é aberta para vendedores);
  - o **uiMapID** vem do mapa das caixas de correio (objeto 32349), que traz o número que o jogo usa.
- **Ventobravo usa a seção WoW Forever do Wowhead** (`secao: 'forever'` em `ZONAS`). O mapa de Ventobravo do servidor tem outro tamanho, então as coordenadas do Classic ficam deslocadas no jogo (banco: 57,72 no Classic e 64,80 no Forever). O Wowhead Forever ainda guarda pontos velhos do Classic junto com os novos: o script tira os pontos iguais aos do Classic e fica só com o que foi visto no Forever. NPC que o Forever não conhece fica de fora. As outras zonas foram conferidas e são iguais nas duas seções. O `validar:dados` dá erro se um pino de Ventobravo não tiver fonte `/forever/`.
- **Qualquer coordenada em Ventobravo** (quest, voo, guia) tem que vir do Wowhead Forever (`nether.wowhead.com/forever/pt/tooltip/npc/ID`), não do Classic.
- NPCs do mesmo serviço a menos de 3% do mapa viram **um pino só** (ex.: os 3 leiloeiros lado a lado).
- O Wowhead bloqueia quem pede rápido demais: o script vai devagar e guarda tudo em `%TEMP%
afon-wowhead-cache`. Se parar no meio, é só rodar de novo.

## Regras de verificação
- **Nunca inventar.** Na dúvida, use `null` e liste em `naoVerificado`.
- Fontes, em ordem de preferência:
  1. `https://www.wowhead.com/classic/pt/quest=ID`
  2. A API de tooltip `https://nether.wowhead.com/classic/pt/tooltip/quest/ID`
  3. warcraft.wiki.gg
- Quest que não existe no Classic: o conferidor marca com `naoVerificado: ["existe no Classic?"]`.

## Dados vindos do jogo (`Personagem.jogo`, tipo `InfoJogo`)
Esses dados são preenchidos pela sincronização com o addon:
- dinheiro, XP descansado, zona, Pedra de Regresso e profissões;
- o diário do jogo, com o progresso dos objetivos;
- os talentos;
- as magias conhecidas;
- `concluidasForaDoMapa`: ids de quests concluídas no jogo que o mapa ainda não tem. Use essa lista para montar o próximo trecho do mapa, com `npm run achar` ou a API de tooltip do Wowhead. **Atenção:** o WoW Forever tem quests com ids altos (de ~86000 para cima) de dois tipos:
  - **Missões próprias do servidor** (ex.: q98245 "Costura Rasgaqueixo", no Pantanal): têm página na seção **Forever** do Wowhead (`nether.wowhead.com/forever/pt/tooltip/quest/ID`). Desde 09/12/2026, a pedido do Rafa, entram no mapa na cadeia `<zona>-forever` ("Missões do WoW Forever"), com `verificado: false`. Quem dá e quem recebe só entram quando o texto oficial diz; o resto fica em `naoVerificado`. A página da quest e a lista da zona no Forever bloqueiam acesso automático, então a fonte é a API de tooltip.
  - **Marcadores invisíveis** (sem página, ou variantes repetidas que o jogo marca sozinho, como "Vida ao ar livre", "Introdução ao Acampamento: Cozinha" de cidades da Horda e as várias "Clarão desconcertante"/"Plano de contingência"): ficam fora do mapa. O app marca os sem página como `semPagina`.

São campos opcionais, então não precisaram de migração.

## Progresso e migrações
- `EstadoSalvo.versao` diz o formato do arquivo. A versão atual fica em `VERSAO_ESTADO` (`server/armazenamento.ts`).
- Para mudar o formato: suba `VERSAO_ESTADO` e adicione `MIGRACOES[versãoAntiga] = (e) => ({ ...e, versao: nova, ... })`.
- A gravação é atômica (`.tmp` + renomear). Um arquivo corrompido vira uma cópia `.corrompido-<data>.json`, e o original nunca é apagado.
- Status de quest: `nao_iniciada` (ausente do mapa `quests`), `andamento`, `concluida`, `pulada` (exige `motivo`).
- Histórico de versões:
  - **v1:** a Fase 1.
  - **v2:** a Fase 2, que adicionou `coach`, `diario` e `tempoJogadoMin` em cada personagem. A migração 1→2 só acrescenta campos.
- `coach` (`EstadoCoach`):
  - `nivelTreinado` e `talentosGastos` controlam os alertas 🔴.
  - `pedraRegresso` e `pontosDeVoo` guardam os ids de `guia-regiao.json`.
  - `feitos` registra avisos dispensados e itens do checklist de guild (`guild:*`, `dica:*`, `cinzas:<nível>`, `pedra:<zona>`).
  - `pausadoAte` é a pausa dos lembretes.

## ⚠️ A confirmar com Rafa
- Nível máximo e tabela de XP do WoW Forever. Hoje usamos a tabela do Classic/Cata (1 a 59 iguais).
- Se as quests de outras raças aparecem para o gnomo no servidor.
