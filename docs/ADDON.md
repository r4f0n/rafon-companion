# Addon RafonCompanion (dentro do WoW)

Cliente: **WoW Forever 1.60.1** (API Classic, Lua 5.1). O `.toc` usa `## Interface: 16001` (⚠️ deduzido; confirmar com `/dump select(4, GetBuildInfo())`).

## Regras (não negociáveis)
- O addon só **mostra** e **anota**. Nada de automatizar movimento, ataque, magia, clique ou compra.
  - **Única exceção (aprovada pelo Rafa em 29/11/2026):** `/rafon barra` arruma a barra de ações. Só roda quando ele digita, só fora de combate e guarda uma cópia antes; `/rafon barra desfazer` volta tudo. É arrumação visual, permitida pela API (`PlaceAction`).
  - **`/rafon visual` (pedido do Rafa em 03/12/2026) não é exceção:** o addon só **lê** o layout do Modo de Edição do jogo e mostra o texto de um layout novo ("Rafon Pro") numa caixinha. Quem importa e aplica é o Rafa, no Modo de Edição do próprio jogo. O addon não move nem redimensiona nenhum quadro da Blizzard.
- Usa só a API oficial de addons.
- Os dados de jogo (coordenadas, NPCs, magias, build) vêm do arquivo gerado pelo app, a partir dos JSON conferidos. O que não foi verificado aparece com ⚠️.
- Visual da Aliança (azul + dourado), discreto, sem atrapalhar o combate.
- Escreva em Lua 5.1: nada de `//`, `goto` nem operadores de bits. Use `math.floor` antes de `%d`.

## Arquivos (`addon/RafonCompanion/`)
| Arquivo | Conteúdo |
|---|---|
| `RafonCompanion.toc` | Versão, `SavedVariables: RafonCompanionDB` e a ordem de carga |
| `RafonCompanion_Dados.lua` | **Gerado** (fora do git) por `server/dadosAddon.ts`. Tem `RafonCompanionDados` com quests, magias, build, estalagens, voos, treinadores e mapas |
| `RafonCompanion.lua` | **Núcleo**: `RC` (namespace), `RC.ouvir` (eventos protegidos), `RC.seguro`, `RC.erro`, anotações e `/rafon` |
| `Sessao.lua` | XP/hora, quests e mortes da sessão. Desde a 1.24: ficha do personagem e acontecimentos (Linha do Tempo) |
| `Painel.lua` | Painel no jogo e `RC.proximoPasso()` (roteiro) |
| `Navegacao.lua`, `Tooltips.lua`, `Coach.lua` | Fases C, D e E. Desde a 1.26, `Navegacao.lua` também monta a Rota do dia |
| `Ajudas.lua` | Ajudas na tela (1.20): vida e mana baixa, buffs, botão certo acende, por que morri, lixo, checklist de nível, resumo da sessão, ouro/h, dicas nas magias |
| `Visual.lua` | `/rafon visual` (1.33): lê o layout ativo do Modo de Edição (`EditModeManagerFrame:GetActiveLayoutInfo` ou `C_EditMode.GetLayouts`), monta a cópia "Rafon Pro" e gera o texto com `C_EditMode.ConvertLayoutInfoToString` para o Rafa importar |
| `Servicos.lua` | Serviços das cidades (1.32): pinos no mapa (M) de leilão, banco, correio, treinadores etc., filtros da aba Opções e `/rafon ir` |
| `Dupla.lua` | Dupla no jogo (1.20): troca nível e quests do diário com o parceiro pela API de mensagens de addon (canal do grupo). Desde a 1.25: quadrinho "Bicho do amigo" |
| `Bindings.xml` | Atalhos de teclado |

### `RafonCompanionDados` (gerado)
- `quests[idWowhead]`, com os campos:
  - `n` nome, `nv` nível, `min` nível mínimo, `z` zona, `oz` ordem da zona, `o` ordem, `cl` classe da quest (só se for de classe), `p` faz parte da rota principal, `r` número do passo na rota, `t` tipo, `ob` objetivo, `qf` como fazer, `cu` cuidado;
  - `da` (quem dá) e `rc` (quem recebe), cada um com `{n, zn, m, x, y, l}`, onde `m` é o uiMapID;
  - `pre` e `prox` (listas de ids), `xp`, `item` (melhor item para Sacerdote), `din` (dinheiro), `esc` (escolha 1), `rw` (itens: `{n, t, b}`) e `v` (verificado).
- `magias[]`: `{nv, n, g, id, e}`.
- `build[]`: `{nv, t, p, m}`.
- `estalagens[]` e `voos[]`: `{id, n, npc}`.
- `treinadores[]`.
- `servicos[]` (1.32): `{c, g, t, d, n, zn, m, x, y, v}`, ou seja categoria, grupo do filtro, o que é, o que faz, nomes dos NPCs, cidade, uiMapID, coordenadas e verificado.
- `mapas`: nome da zona → uiMapID. Dun Morogh 1426, Altaforja 1455, Loch Modan 1432, Pantanal 1437, Ventobravo 1453.

## Comandos no jogo
- `/rafon`: abre/fecha o **painel** (atalho configurável em Esc > Opções > Teclas de atalho > Rafon Companion).
- `/rafon nomes`: liga/desliga o nomezinho em cima dos botões da barra.
- `/rafon opcoes`: abre a aba **Opções** (uma caixinha para cada ajuda; fica salvo em `RafonCompanionDB.ui.opcoes`).
- `/rafon boneco`: liga/desliga o bonequinho do equipamento (arraste para mudar de lugar).
- `/rafon bicho`: liga/desliga o quadrinho com a vida do bicho do amigo (clique = selecionar; botão direito e arraste = mover).
- `/rafon apelido <nome>`: nome em cima do bonequinho.
- `/rafon minimapa` (liga/desliga), `/rafon minimapa maior` / `menor`: minimapa quadrado e o tamanho.
- `/rafon sessao`: resumo desta sessão (tempo, XP, quests, mortes, ouro).
- `/rafon coach` / `/rafon quest` / `/rafon termos`: abre o painel direto na aba (Termos = glossário: Vigor, Intelecto, crítico, aggro...).
- `/rafon barra`: organiza as 3 barras de baixo. Barra de baixo (1 a =): cura, defesa e buffs. Barra do meio (61 a 72): dano e controle, com Varinha, Dor e Reviver nos botões onde o Rafa pôs as teclas Q, E e R. Barra de cima (49 a 51): poção de vida, poção de mana e bandagem (pelo nome do efeito do item). O resto da barra de cima é do Rafa: só sai dela magia repetida de outra barra. `/rafon barra desfazer` volta como estava.
- `/rafon visual`: tela de pro player. Mostra o texto do layout "Rafon Pro" para importar em Esc → Modo de Edição → Importar. Ele centraliza e alinha as 3 barras de baixo, deixa as 3 do mesmo tamanho, tira a arte de fundo e as setinhas de página e espelha o seu retrato com o do alvo. Para voltar, escolha o layout antigo no Modo de Edição.
- `/rafon resumo`: resumo no chat e grava as anotações.
- `/rafon reset`: painel volta para a posição inicial.
- Clicar numa quest na **lista de missões do jogo** (quest acompanhada) faz a seta apontar para ela (1.35.0). Clicar de novo, deixando de acompanhar, volta à rota.
- `/rafon seta`: liga/desliga a seta (também tem atalho de teclado). `/rafon seta maior` / `menor`: tamanho da seta (80% a 260%).
- `/rafon ir <serviço>`: a seta aponta para o serviço **mais perto** (ex.: `/rafon ir leilao`, `banco`, `correio`, `conserto`, `reagentes`, `varinha`, `treinador`, `sacerdote`, `alquimia`, `voo`, `estalagem`, `guilda`). Aceita acento. `/rafon ir` sozinho volta a seta para a rota. Também dá para **clicar no pino** do serviço no mapa.
- `/rafon rota`: abre o painel na aba **Rota** (rota do dia em paradas; clique numa parada = a seta vai para ela).
- `/rafon silenciar`: avisos do Coach calados por 2h · `/rafon avisos`: volta · `/rafon som`: liga/desliga o som.
- `/rafon dados`: mostra quantos dados do app o addon recebeu.

## Como o app instala
`POST /api/jogo/instalar-addon` faz três coisas: gera `RafonCompanion_Dados.lua`, confere o arquivo lendo de volta e copia o resto do addon para `_forever_\Interface\AddOns\RafonCompanion`.

**Addon novo ou arquivo novo só aparece depois de fechar e abrir o WoW de novo.** O `/reload` não basta.

## Testes fora do jogo
`npm run addon:testar`, que também roda dentro do `npm run check`:
- roda os arquivos na ordem do `.toc` no **fengari** (Lua em JS), com a imitação da API em `scripts/addon-teste/wow-falso.lua`;
- dispara eventos e confere as anotações e cada fase;
- para testar coisa nova, acrescente na imitação a função da API que falta e as conferências em `scripts/testar-addon.ts`.

## Histórico
| Versão | O que mudou |
|---|---|
| 1.0.0 | Anotações: quests, diário, nível, XP, dinheiro, pedra, talentos, magias, profissões |
| 1.1.0 | Pontos de voo (ao abrir o mapa do grifo) e tempo jogado (/played) |
| 1.2.0 | **Fase A:** dados do app no addon (`RafonCompanion_Dados.lua`), `/rafon dados` |
| 1.2.1 | Núcleo à prova de falhas: eventos protegidos, erros anotados em `RafonCompanionDB.erros` e `diagnostico` com a versão do jogo. Os arquivos das próximas fases já ficam declarados no .toc (depois disso, só `/reload`). Atalhos de teclado (Bindings.xml). `npm run addon:instalar` |
| 1.3.0 | **Fase B:** painel arrastável e redimensionável (lembra posição, tamanho, minimizado e fixo). Mostra o próximo passo com o progresso ao vivo, o XP que falta, o XP/hora da sessão e o alerta do Coach, mais a lista do diário clicável (muda o alvo da seta). Fica transparente em combate. `Sessao.lua` mede XP, quests e mortes da sessão |
| 1.4.0 | **Fase C:** a seta aponta o próximo alvo (pegar ou entregar), com a distância em jardas, e avisa "Chegou!". Ela pode ser arrastada. Quando você está fazendo o objetivo, mostra "Faça o objetivo", porque os dados não têm a coordenada dele. Clicar numa quest do painel troca o alvo, e clicar de novo volta ao automático. O mapa-múndi ganha pinos de pegar, entregar, estalagem, voo e treinador da zona aberta. O minimapa mostra até 15 pinos por perto. A conversão usa `C_Map.GetWorldPosFromMapPos` e `GetPlayerFacing` |
| 1.5.0 | **Fase D:** tooltips. Itens: "não serve, venda" (Sacerdote usa tecido, diversos, cajado, varinha, maça de 1 mão e adaga) ou a comparação com o que você veste (Int, Esp, Vig e armadura; anéis e berloques contra o mais fraco). Também avisa "lugar vazio", o nível exigido e "item de missão: não venda". NPCs: "Dá" (só as quests liberadas), "Recebe" ou "Entregar", e se é estalagem, voo ou treinador. Usa `TooltipDataProcessor` quando existe; se não, `HookScript` |
| 1.6.0 | **Fase E:** Coach no jogo. Avisos discretos no topo da tela (8s, em fila, esperam o fim do combate, som opcional). Avisa:
  - magias que faltam no treinador (`IsSpellKnown` contra `Dados.magias`);
  - ponto de talento, com o passo certo da build;
  - bolsa com 2 ou menos espaços livres;
  - Pedra de Regresso longe das quests, sugerindo a estalagem da zona;
  - mestre de voo novo a menos de 150 jardas;
  - sem comida ou água a partir do nível 5.

`RC.alertaPrincipal()` alimenta o painel. O botão "silenciar 2h" fica no próprio aviso |
| 1.7.0 | **Fase F:** novas anotações:
  - equipamento vestido (slot, nome, Int, Esp, Vig, armadura);
  - bolsas (espaço livre e itens de missão com quantidade);
  - reputações;
  - mortes (sessão e total);
  - as últimas 30 sessões (XP, quests, mortes, nível e zona).

No app: relatório de sessões e reputações (Personagem), coach de equipamento (próximas recompensas contra o que você veste, na tela Coach) e aviso de bolsa cheia. Corrigido nos dados: maça de duas mãos não serve para Sacerdote |
| 1.8.0 | **Fase G:** o mapa cresce sozinho (no app).
  - Personagem → "O mapa pode crescer" lista as quests do diário e as concluídas no jogo que o mapa não tem.
  - O botão de busca traz os nomes do Wowhead Classic PT-BR, com cache em `%APPDATA%\RafonCompanion\cache-quests.json`.
  - "Copiar pedido para o Claude" gera o pedido do próximo trecho.
  - A tela Hoje avisa quando há quests do diário fora do mapa. |
| 1.8.1 | **Correção do 1º teste real:** neste cliente, ao sair do jogo, os dados vêm zerados (XP máx. 0). O addon mantém a última anotação boa, e o app ignora anotações com `xpMax` 0. A chave do personagem passa a ser só o nome, porque o reino vem vazio. Confirmado no jogo: toc 16001, e o cliente não conhece o evento `LEARNED_SPELL_IN_TAB` |
| 1.9.0 | **Cliente 1.60 usa API moderna:** diário via `C_QuestLog` (GetInfo, GetQuestObjectives, IsComplete), magias via `C_SpellBook` e `IsPlayerSpell`, reputações via `C_Reputation`, profissões via `GetProfessions`. Todos ficam como alternativa à API antiga. Novo `diagnostico.api`, que lista quais funções existem no cliente |
| 1.10.0 | **Seta corrigida (relato do Rafa):**
  - o próximo passo prioriza as quests da **zona onde você está**;
  - nas quests em andamento, a seta vai à **área do objetivo marcada pelo próprio jogo** (`C_QuestLog.GetQuestsOnMap` / `GetNextWaypoint`); sem área marcada, mostra "Faça o objetivo";
  - clicar numa quest do painel: pronta = entrega, em andamento = objetivo.

**Talentos** pelo sistema novo (`C_ClassTalents` + `C_Traits`), com os pontos livres. O Coach usa esses pontos quando `UnitCharacterPoints` não existe |
| 1.11.0 | **Relato do Rafa:**
  - a lista do painel mostrava "0/1" (objetivos terminados) em vez de "2/4" (itens). Agora usa `numFulfilled/numRequired` do jogo ou tira a contagem do texto (`RC.contagemObjetivo` e `RC.progressoTexto`);
  - o painel ganhou "**Como fazer:**" curto (`qf`) e "**Cuidado:**" (`cu`) vindos dos dados conferidos, com os objetivos no formato `[2/4] Item` |
| 1.12.0 | **Relato do Rafa ("tá embolado"):** o painel ganhou duas abas, e a escolhida fica lembrada.
  - **Quest:** blocos separados (status PRONTA, FAZENDO ou PEGAR; OBJETIVOS `[2/4]`; COMO FAZER; CUIDADO; recompensa; NO DIÁRIO clicável).
  - **Coach:** lista "AGORA FAÇA" (`RC.acoesAgora()`), com o que fazer e QUANDO, priorizada: entregar quest perto, talento, treinador (usando a Pedra de Regresso quando o treinador fica lá), bolsa, quest acima do nível, XP descansado, Pedra, voo, comida, seguir o roteiro.
  - O rodapé com XP e XP/h aparece nas duas abas.
  - Os títulos já vêm em maiúsculas, porque o Lua não converte letras acentuadas |
| 1.13.0 | `/rafon barra` (pedido do Rafa): organiza a barra por categoria.
  - **Dano:** 1 Dor, 2 Impacto Mental, 3 Punição, 4 varinha.
  - **Defesa e cura:** 5 Escudo, 6 Renovar, 7 Cura Inferior.
  - **Emergência:** 8 Grito Psíquico (ou Desvanecer), 9 Artista da Fuga.
  - **Fora de combate:** 0 Fortitude, - comida, = água.
  - **2ª barra:** Pedra de Regresso, Ressurreição, Fogo Interior e Desvanecer.

Usa sempre o grau mais alto conhecido, guarda uma cópia (`RafonCompanionDB.ui.barraCopia`) e não roda em combate |
| 1.13.1 | **Relato do Rafa:** o painel indicava uma quest secundária de Dun Morogh. Agora, sem quest do roteiro no diário, a escolha segue esta ordem: nível certo > na zona onde você está > **cadeia principal** > ordem das zonas. O app usa a mesma ideia, com a zona do addon. O painel mostra "* CADEIA PRINCIPAL" ou "secundária (opcional)". O XP/h só aparece depois de 5 min de sessão |
| 1.14.0 | **Pedido do Rafa:**
  - caixinha **Seta** no topo do painel, que liga e desliga a seta (`RC.setaAtiva`);
  - a **distância** aparece no painel, na linha de pegar, entregar ou objetivo;
  - bloco **RECOMPENSA** com XP, dinheiro e todos os itens ("Escolha 1", "boa p/ você"), vindo de `rw`, `din` e `esc` nos dados |
| 1.15.0 | **Relato do Rafa:** "A ameaça dos troggs" (q267) aparecia como principal, mas é avulsa. Corrigido nos dados. Agora `p` vem da **rota principal** (`shared/rota.ts`): as principais mais tudo o que elas exigem antes, numeradas em `r`. O painel mostra "* ROTA PRINCIPAL - passo N" e, entre quests da rota, escolhe pelo número do passo |
| 1.16.0 | **Pedido do Rafa:** 3ª aba **Termos** no painel (`/rafon termos`): glossário em 5 páginas (atributos, combate e defesa, itens, gírias de luta, grupo e XP), trocadas com `<` `>` ou a rodinha do mouse (`RC.paginaTermos`). Página salva em `db.paginaTermos`. Largura mínima do painel passou para 300 |
| 1.17.0 | **Pedido do Rafa:** dificuldade de 1 a 10 no painel da Quest (`RC.dificuldade`): mesmo nível = 5, cada nível acima +1, abaixo −1, masmorra +2. Igual ao app (`dificuldade` em `src/logica/quests.ts`) |
| 1.18.0 | **Pedido do Rafa:** `/rafon barra` com **cura embaixo** (1 a =: Escudo, Renovar, Cura Inferior, Cura, Cura Célere, Dissipar Magia, Curar Doença, Desvanecer, Artista da Fuga, Fortitude, comida, água) e **dano em cima** (61+: Dor, Impacto Mental, Punição, varinha, Açoite Mental, Fogo Sagrado, Grito Psíquico; 69 Fogo Interior, 70 Ressurreição, 72 Pedra). Lugar de magia ainda não aprendida fica vazio, e o aviso só lista o que já dá para aprender no treinador |
| 1.19.0 | **Pedido do Rafa:** barra de cima completa, sem buraco: 67 **Eureca!** (racial de gnomo do Forever, spell 1259823) e 68 **Clarão Desconcertante** (spell 1277455), as duas conferidas no Wowhead Forever; Grito Psíquico 69, Fogo Interior 70, Ressurreição 71, Pedra 72. Comida e água usam `C_Item.GetItemSpell` no cliente novo. **Nomezinho em cima de cada botão** (`RC.atualizarNomesBarra`), colorido por tipo (cura verde, defesa azul, buff amarelo, dano laranja, controle roxo), lido do que está no lugar. `/rafon nomes` liga/desliga |
| 1.20.0 | **Pedido do Rafa (todas as 15 ideias):** aba **Opções** com caixinhas (`RC.OPCOES`, `RC.opcao`, `RC.definirOpcao`). Novos arquivos `Ajudas.lua` e `Dupla.lua` (precisa fechar e abrir o jogo). Combate: borda vermelha + "SE CURA!" com vida < 35%, "CURE <AMIGO>!" com o parceiro < 40%, mana < 30% fora de combate, lembrete de Fortitude (em você e no amigo) e Fogo Interior, **botão certo acende** (só uma luz: Escudo se a vida cair, Dor se o alvo não tem, Impacto Mental pronto, varinha no fim ou sem mana), **por que eu morri?** (quem bateu nos últimos 10 s e uma dica). Quests: mob da quest no balão do mouse, **JUNTO NA ÁREA** no painel (até 2 quests a ~12% do mapa), lixo cinza e valor ao abrir o vendedor, checklist ao subir de nível. Sessão: resumo da sessão anterior no login e ouro da sessão (e por hora) no rodapé. Dupla: troca de dados pelo canal do grupo (prefixo `RafonComp`), bloco **DUPLA** no painel e aviso quando o parceiro termina uma quest. Nomes da barra: dentro do botão e maiores. Dicas em PT nas magias (balão). Painel com largura mínima 320 |
| 1.20.1 | **Para o amigo (Bruxo):** os dados levam `classe = "PRIEST"` e `cl` nas quests de classe. Em outra classe, `RC.ajustarDadosDaClasse` tira as quests de Sacerdote e desliga magias, build e treinadores (`RC.outraClasse`). `/rafon barra` não mexe na barra, o balão do item não julga "serve/não serve" e o painel não marca "boa p/ você". Zip para o amigo: pasta `RafonCompanion` + `COMO-INSTALAR.txt` |
| 1.20.2 | **Relato do Rafa:** janela "ação bloqueada, só disponível para a interface da Blizzard" ao entrar. Causa: o cliente proíbe addons de registrar `COMBAT_LOG_EVENT_UNFILTERED`. "Por que eu morri?" agora usa só os alvos da luta e a mana. O addon anota em `erros` qualquer `ADDON_ACTION_FORBIDDEN/BLOCKED` com o nome da função. Vida/mana com "valor escondido" pelo jogo não geram erro (devolve 100% e anota uma vez); o botão certo se desliga na sessão se não conseguir ler. Nomes da barra não mudam em combate |
| 1.21.0 | **Pedido do Rafa:** **bonequinho do equipamento** (`RafonBoneco`, embaixo do minimapa, arrastável): modelo 3D do personagem e as 17 peças com **nota de 0 a 100** para o seu nível (`RC.notaItem`: nível do item ÷ (seu nível + 3) × 50, até 60; qualidade cinza −15, branco 0, verde +20, azul +35, roxo +50; Int/Esp/Vig de Sacerdote até +15). Nota geral (`RC.notaEquipamento`): peças vazias contam 0; colar, anéis e berloques só contam se estiver usando; mão secundária não conta com arma de 2 mãos. Mostra "Trocar primeiro". Caixinha "Bonequinho do equip." e `/rafon boneco` |
| 1.21.1 | **Achado no jogo:** o cliente devolve vida e mana como **valor secreto** ("attempt to perform arithmetic on a secret number value"). Alertas de vida/mana e o botão certo não conseguem ler: agora checam `issecretvalue` e ficam quietos (sem erro). A sondagem da API anota `issecretvalue`, `UnitHealthPercent`, `UnitPowerPercent`, `C_CurveUtil` para refazer o alerta de vida do jeito permitido |
| 1.22.0 | **Pedido do Rafa:** nome discreto + carinha (`SetPortraitTexture`) em cima do bonequinho; o nome é o apelido (`/rafon apelido <nome>`; padrão "Rafon Bruxo" quando o personagem é "Rafon", senão o nome dele). Boneco nasce logo abaixo do minimapa. **Minimapa quadrado e maior** (caixinha "Minimapa quadrado"): máscara quadrada, borda dourada, sem o contorno redondo, escala 120% (`/rafon minimapa maior|menor`), zoom mais aberto ao entrar e rodinha para zoom se o jogo não tiver. Não mexe em combate. Desligar volta ao redondo |
| 1.22.1 | **Pedido do Rafa:** nome do bonequinho em dourado (#E3BD5C, o mesmo das mensagens do addon) com sombra preta. O nome em cima da cabeça do personagem é do jogo: ligar em Opções → Interface → Nomes → "Meu nome" (`/console UnitNameOwn 1`); a cor e o texto dele o addon não muda |
| 1.32.4 | **Correção (print do Rafa): os pinos de Ventobravo estavam fora do lugar.** O WoW Forever usa um mapa de Ventobravo de outro tamanho e as coordenadas do Wowhead Classic ficavam deslocadas (banco 57,72 → 64,80 no Forever). Agora Ventobravo vem da seção Forever do Wowhead (só dados, o código do addon não mudou): 59 pinos, Transmogrificador confirmado (48, 84,5), ponto de voo (71,1, 72,5) e Furen Barbalonga da quest "Ordens dos Lançatroz" (64,5, 37,4) |
| 1.33.0 | **Pedido do Rafa (print): barras mais estilosas, profissionais e funcionais.** `/rafon barra` com a ordem que ele já usava (Cura, Cura+, Escudo, Renova…), Varinha/Dor/Reviver nas teclas Q/E/R dele, barra de cima só de consumíveis (vida, mana, bandagem), magia repetida sai da barra de cima, poção que acabou continua no botão. **Nomes curtos** (até 7 letras: Cura+, Dissipa, -Aggro, Dano+, Tonto, Casa…) para não encavalarem, e a barra de cima também ganha nomes. **`/rafon visual`** (novo `Visual.lua`): layout "Rafon Pro" do Modo de Edição para o Rafa importar (o addon só lê o layout e gera o texto) |
| 1.33.1 | **Correção (print do Rafa):** a seta "→" aparecia como quadradinho na caixinha do `/rafon visual` (a fonte do jogo não tem esse símbolo). Agora usa ">". Teste novo: nenhum texto do addon usa "→" |
| 1.34.0 | **Mochila inteira para o leilão (aba Addons, Fase 2):** `bolsas.itens` anota todos os itens das bolsas somados por id, com `venda` (preço de vendedor de 1 unidade, do `GetItemInfo`), `qualidade` e `preso` (item preso ao personagem pelo `isBound` do slot, ou de missão). Só leitura |
| 1.35.0 | **Seta segue o clique na lista de missões do jogo (print do Rafa):** ao clicar numa quest na lista "Missões", o jogo a marca como acompanhada (`SUPER_TRACKING_CHANGED` + `C_SuperTrack.GetSuperTrackedQuestID`) e a seta passa a apontar para ela: objetivo, ou entrega se estiver pronta. Parar de acompanhar volta à rota automática. Nos 5 s depois de entrar no jogo e nos 2 s depois de aceitar uma quest, a troca automática do jogo é ignorada. Quest **fora do roteiro** usa só o que o jogo informa (`GetQuestsOnMap`/`GetNextWaypoint`); se o jogo não informa, a seta mostra "Fica em: <zona da lista> (masmorra)" e "O jogo não informa o caminho", sem apontar para outra quest. O diário guarda a `zona` (cabeçalho) de cada quest. Diagnóstico: `C_SuperTrack` e `C_QuestLog.GetQuestTagInfo`. ⚠️ Não confirmado se o cliente do WoW Forever dispara esse evento no clique |
| 1.32.3 | **Correção (print do Rafa):** o quadrinho "Vale a pena?" ficava preso na tela. O diário (`QuestMapFrame`) fica "ligado" dentro do mapa fechado e `IsShown` dizia que estava aberto. Agora `RC.visivel` usa `IsVisible` (olha os pais), e o quadrinho só fica enquanto a janela do NPC ou o diário aparecem de verdade. **Botão X** para fechar (`RafonValeAPena.fechar`) |
| 1.32.2 | **Correções (prints do Rafa):** a faixa de aviso do Coach ficava em cima da seta (as duas no topo). Agora, com a seta na tela, a faixa aparece logo abaixo dos textos dela (`RC.posicionarAviso`); sem a seta, no topo como antes. O guia de talentos dava "algo falhou em 'guia de talentos'" a cada 3 s: a procura da janela (`EnumerateFrames`) quebrava em janelas do jogo sem `IsShown`. Agora cada janela é conferida com `pcall` |
| 1.32.1 | **Transmogrificador no mapa:** Fyrenz Vishonar, Distrito dos Magos de Ventobravo (48, 84), entra em `servicos-cidades.json` com `manual: true` e `verificado: false` (posição de guia, não do Wowhead; o pino mostra "(não confirmado)"). Em Altaforja não tem Transmogrificador. `/rafon ir transmog` aponta a seta para ele |
| 1.32.0 | **Pedido do Rafa: NPCs importantes no mapa de todas as cidades.** `Servicos.lua` põe no mapa-múndi (só no M, o minimapa fica limpo) um pino por serviço de `RafonCompanionDados.servicos` (gerado de `data/meta/servicos-cidades.json`): leilão, banco, caixa de correio, conserto, reagentes, varinhas, roupas de tecido, comida, vendedores, treinadores de classe e de profissão, mestre de armas, montaria, voo, estalagem, estábulo, guilda e mestre de batalha. O balão mostra **o que é**, **o nome do NPC** e **o que ele faz**. Não repete o pino de estalagem, voo ou treinador de Sacerdote que já existia. **Clique no pino** = a seta aponta para lá (`RC.definirAlvoServico`). `/rafon ir <serviço>` aponta a seta para o mais perto (sem acento, por tipo, título ou nome do NPC). O Transmogrificador do WoW Forever não está no Classic: `/rafon ir transmog` explica e pede as coordenadas. Caixinhas "Serviços no mapa", "Mapa: comércio", "Mapa: treinadores" e "Mapa: viagem e outros" |
| 1.31.1 | **Pedido do Rafa (selos mais visíveis):** cada "Pegar" da Rota começa com uma **etiqueta grande** (ícone de 16 px + VALE / DEPOIS / PULAR colorido, `RC.etiquetaSelo`) e a faixa da esquerda do cartão fica verde (tem algo que vale) ou amarela (só "depois"). **Correção:** a Rota tirava só quests *mais de* 3 níveis acima, mas o selo "depois" vale a partir de 3; agora quest 3+ acima sai das paradas e vai para o bloco **PARA DEPOIS** ("volte no N"). O bloco "VALE POUCO XP" virou **PODE PULAR**. Linhas dos cartões com 15 px |
| 1.31.0 | **Pedido do Rafa: "Vale a pena?".** Quando um NPC oferece uma quest (`QUEST_DETAIL` + `GetQuestID`) ou você abre uma no diário (`C_QuestLog.GetSelectedQuest` / `GetQuestLogSelection`, conferido a cada 0,5 s), um quadrinho (`RafonValeAPena`) do lado da janela mostra o selo e os motivos. Regras combinadas com o Rafa: **VALE A PENA** = rota principal, ou de 2 abaixo a 2 acima do seu nível (XP cheio), ou recompensa boa para Sacerdote; **DEIXE PARA DEPOIS** = 3+ níveis acima (diz o nível para voltar: nível da quest − 2); **PODE PULAR** = 5+ abaixo e sem recompensa boa. Entre 3 e 4 abaixo fica "vale" com "XP um pouco menor". Quest fora do mapa: "o app ainda não conhece", sem selo. Motivos extras: opcional, XP, recompensa boa, "já está na sua Rota do dia". As paradas "Pegar" da aba Rota ganham o selo (vale / depois / pular). Caixinha "Vale a pena?" |
| 1.30.0 | **Pedido do Rafa: orientação de talentos.** Achado: a árvore do WoW Forever **não é a do Classic** (Especialização em Varinha 2/2, Disciplinas Gêmeas, Força Mental...), então a build antiga do Classic estava errada. O addon anota a **árvore inteira** (`arvoreTalentos`: nó, posição, pontos, máximo, magia, descrição, o que libera; via `C_Traits`, só leitura; relida quando os talentos mudam). A build nova (`data/meta/sacerdote-talentos.json`, 51 pontos, Sombra com Forma de Sombra no 46, sugestão ⚠️) leva o nó de cada talento. `RC.passoDaBuild()` escolhe o próximo ponto pelos **pontos de verdade** (não pela ordem gasta) e `RC.foraDaBuild()` lista o que passou da build. **Quadro na janela de Talentos** (`RafonGuiaTalentos`, do lado direito): "Ponha o ponto aqui", talento, pontos, árvore e linha, motivo, os 3 próximos e "Fora da build". **Brilho dourado** no ícone do talento (`RafonBrilhoTalento`, acha o botão pelo `nodeID`). A janela é achada pelos nomes conhecidos ou procurando uma janela aberta com "Talent" no nome; o nome achado fica em `diagnostico.janelaTalentos`. O aviso de ponto livre do Coach usa a build nova |
| 1.29.1 | **Correção (print do Rafa):** na 1.29.0 os cartões da Rota mostravam só a 1ª linha, porque `SetWordWrap(false)` numa FontString com várias linhas faz o jogo cortar tudo depois da primeira. Agora cada linha do cartão é uma FontString própria (`b.linhas`, sem quebra, termina em "..."), a altura é linhas × 13 e o texto inteiro fica guardado (escondido) em `b.texto` |
| 1.29.0 | **Pedido do Rafa (print no jogo):** seta mais alta, no topo da tela (padrão `TOP`, y −10; quem já tinha arrastado volta uma vez para o lugar novo, `dbSeta.posVersao = 2`). Medalha de parada com **entregar** fica 18 px acima e à direita (10 px no minimapa), ao lado do "?" amarelo que o próprio jogo põe no mapa, para os dois aparecerem. Cartões da aba Rota sem quebra torta (`SetWordWrap(false)`: a linha comprida termina em "...") e o balão do cartão mostra o texto inteiro (objetivo / como fazer). "(depois de entregar a anterior)" virou "(após entregar)" |
| 1.28.0 | **Pedido do Rafa (seta maior e mais ajudas visuais):** seta com o dobro do tamanho (`dbSeta.escala`, padrão 140%, `/rafon seta maior|menor`), letra maior e plaquinha escura atrás do texto. Dourada longe, **verde** a 30 jardas ou menos; ao chegar, "Chegou!" com brilho e som curto (respeita `/rafon som`). Ao lado: ícone da ação (! ? espada), tempo andando (`GetUnitSpeed` ou 7 jardas/s) e o progresso do objetivo (`RC.extrasDaSeta`). **Mapa (M):** paradas viram **medalhas numeradas** (anel dourado + miolo escuro, máscara redonda `TempPortraitAlphaMask` quando existe) e a parada 1 **pisca**; **tracejado** de você até a parada 1 (`CreateLine`); **quadro "Rota do dia"** no canto (`RafonQuadroRota`: paradas, XP e tempo; clique = a seta vai para a parada). O mapa aberto atualiza a cada 0,5 s. **Minimapa:** as mesmas medalhas, com a próxima parada piscando |
| 1.27.0 | **Relato do Rafa ("não vi nada demais na rota"):** cada **Pegar** mostra o plano completo ("Faça:" com o objetivo curto, "Entregue:" com o NPC e a zona, ou "aqui mesmo", e o XP). **Fazer** mostra o "como fazer" (`qf`) e para quem entregar. Quests 5+ níveis abaixo vão para o bloco **"VALE POUCO XP"** (fora das paradas). Ordem: distância ÷ (1 + XP da parada ÷ 1500), então perto **e** que vale XP vem antes. **Tempo estimado** ("rota de ~35 min") com o XP/h da sessão (5+ min) ou a média das sessões anteriores (10+ min cada, 30+ min no total) via `RC.ritmoXp`. **Linha dourada** ligando as paradas no mapa-múndi (`CreateLine`, só se o cliente tiver). Paradas viram **cartões** (fundo + faixa dourada, distância em dourado) e só aparecem as que cabem no painel ("+ N paradas: aumente o painel") |
| 1.26.0 | **Pedido do Rafa: Rota do dia.** `RC.montarRota()` junta em **paradas** (um lugar = várias ações) as quests do diário (entregar as prontas em `rc`; fazer as outras na área que o jogo marca, `RC.posicaoDoObjetivo`) e as liberadas no nível na zona atual (pegar em `da`). Ações a até 1,5% do mapa viram a mesma parada (objetivos: 4%). Ordem: a parada mais perto primeiro (jardas, `RC.mundoDe`), respeitando "pegar depois de entregar" (quest cujo pré-requisito vai ser entregue na rota). Dentro da parada: entregar → fazer → pegar. Quests mais de 3 níveis acima ficam de fora (contadas). `RC.rota()` tem cache de 1 s. **Aba Rota** no painel (largura mínima 360): "Se fizer tudo: +X XP" e se dá para subir de nível, até 8 paradas clicáveis (`RC.irParaParada` → `RC.definirAlvoDireto`; clicar de novo volta ao automático), "SEM MARCA NO MAPA" e as difíceis. **Seta segue a rota** (`RC.alvoDaRota`, mostra "Parada 1 de N"). Mapa-múndi e minimapa: paradas com **número** no lugar dos pinos soltos. Avisos "Parada feita! Próxima: ..." e "Rota feita!" com quests, XP, minutos e a dica da estalagem. Caixinhas "Rota do dia" e "Seta segue a rota", `/rafon rota`. **Boneco:** o quadradinho de cada peça fica **laranja** com 50% de durabilidade ou menos e **vermelho** com 20% ou menos ou quebrada (`GetInventoryItemDurability`, evento `UPDATE_INVENTORY_DURABILITY`); o balão mostra a durabilidade e o rodapé avisa "Conserte no ferreiro" |
| 1.25.0 | **Pedido do Rafa:** quadrinho **"Bicho do amigo"** (`RafonBichos` com `RafonBicho1..4`, unidades `partypet1..4`): nome, nível e barra de vida do mascote de quem está no grupo. Usa o modelo oficial `SecureUnitButtonTemplate` (`type1 = "target"`: o clique seleciona o bicho, igual aos quadros do jogo) e `RegisterUnitWatch` (o jogo mostra/esconde sozinho, até em combate). A barra recebe `UnitHealth`/`UnitHealthMax` direto, sem conta, então funciona com valor secreto; o número e a cor (verde > 50%, amarelo > 25%, vermelho) só aparecem quando dá para ler. Ligar/desligar e mover só fora de combate (quadro protegido). Caixinha "Bicho do amigo" e `/rafon bicho`. ⚠️ A confirmar no jogo: a barra mexendo em combate |
| 1.24.0 | **Pedido do Rafa (Linha do Tempo):** anota a **ficha** (`ficha`: `UnitStat` 1–5, `UnitArmor`, `UnitHealthMax`, `UnitPowerMax(0)`, maior `GetSpellBonusDamage` 2–7, `GetSpellBonusHealing`, `GetSpellCritChance(2)`), já com equipamento e buffs. Valor secreto (`issecretvalue`) ou função ausente = campo vazio. Anota **acontecimentos** com horário em `personagens[nome].eventos` (últimos 200): `nivel` (v), `quest` (id, xp, din), `peca` (s, de, para, q), `morte` (z) e `zona` nova (z; a 1ª zona com o addon é só guardada em `zonasVisitadas`). Camisa e tabardo não contam |
| 1.23.0 | **Pedido do Rafa:** aba **Termos** com letra maior (`GameFontHighlight`) e linha em branco entre os termos. Página 1 virou **"Atributos para Sacerdote"**: todos os atributos com **ícone do jogo** (`\|T...\|t`; o WoW não mostra emoji) e **estrelas** (ícone de marcar alvo) de 0 a 3, mais o bloco "Bônus nas peças" (dano e cura com magias, mana a cada 5 s, crítico com magias). Ordem igual à nota das peças em `Tooltips.lua`: Int = Esp > Vig > Armadura (antes a página dizia Int > Vig > Esp) |
