# Roadmap

## Fase 1: esqueleto e mapa ✅
- Tema da Aliança, menu lateral, barra do personagem com XP
- Mapa mental até **Cerveja Tremeluz** (Vale Cristalgida → Dun Morogh → Altaforja): 41 quests, todas com nome, objetivo e NPCs conferidos no Wowhead Classic PT-BR
- ⚠️ A confirmar se faltam: "The Lost Pilot" / "A Pilot's Revenge" (a pesquisa achou que começam em Loch Modan)
- Marcar status (⬜🟡✅⏭️), próximo passo, filtros, busca, minimapa
- Progresso salvo em `%APPDATA%`, com backup diário e migrações

## Fase 2: Coach + evolução ✅
- Painel "Rafon Coach" ao lado do mapa, com alertas 🔴🟡🟢:
  - 🔴 magias novas no treinador; pontos de talento sobrando, com a próxima escolha da build;
  - 🟡 Pedra de Regresso (onde está e quando trocar); pontos de voo; quests que ficaram cinzas;
  - 🟢 dicas: item de quest, combo de Sombra, comida/bebida, XP descansado, bolsas, tecido, varinha;
  - pausa de 2h.
- Tela Coach:
  - treinador (magias por nível);
  - build de Sombra ponto a ponto (guia do Wowhead Classic) e build de cura;
  - custo do reset de talentos;
  - Pedra de Regresso e voos;
  - avaliador "esse item serve?";
  - profissões, dicas de ouro e checklist de guild/grupo.
- Tela Hoje: meta do dia (quests até subir de nível), alertas importantes, feito hoje
- Tela Diário: anotações (aprendi, deu errado, nota)
- Personagem: tempo jogado e 🏆 conquistas
- Progresso migrado para a versão 2 sem perder nada
- ⚠️ Pendências:
  - preço das magias no treinador (os dados estão `null`);
  - 2 pontos da build (níveis 38–39);
  - coordenadas de alguns treinadores.

## Fase 3: desktop ✅
- Electron 45:
  - janela própria sem barra de navegador;
  - fechar manda para a bandeja, com 1 aviso na primeira vez;
  - uma instância só.
- Bandeja perto do relógio: Abrir, 🧭 Próximo passo, Modo HUD, ⏸️ Pausar lembretes 2h, Iniciar com o Windows, Sair.
- Atalho global `Ctrl+Alt+R` e notificações do Windows para alertas 🔴 novos.
- Modo HUD: janelinha sempre no topo, com XP, próximo passo (🟡/✅) e alerta principal, sincronizada com a janela principal.
- `npm run build:desktop` gera o instalador NSIS, com ícone na Área de Trabalho e no Menu Iniciar.
- ⚠️ Pendências:
  - sem assinatura digital, então aparece o aviso SmartScreen na 1ª vez;
  - o HUD não aparece com o WoW em tela cheia exclusiva.
- ✅ 08/12/2026 (app 0.8.13): **app do amigo**. O repositório ficou público e o instalador vai nas Releases do GitHub. App novo vira o personagem do jogo (nome, raça, classe); em outra classe o Coach esconde o que é só de Sacerdote; cartão **🚀 Nova versão** no menu atualiza o app pelo GitHub (confere o SHA-256)
- ✅ 09/12/2026 (app 0.8.14): **Fase 2 do amigo, etapa 1**. Treinador de Bruxo no Coach (152 magias do Wowhead Classic, alerta de magias novas) e as 17 missões de classe dos demônios no mapa (Diabrete do gnomo e do humano, Emissário do Caos, Súcubo e Caçador Vil), com as zonas Floresta de Elwynn, Ventobravo e Sertões só para o Bruxo
- Próximo (Fase 2, etapas 2 e 3): talentos e build de Bruxo (árvore lida do jogo dele) e, no addon, "botão certo", `/rafon barra` e `/rafon macros` de Bruxo

## Ligação com o jogo (addon) ✅
- O addon RafonCompanion 1.1.0 anota:
  - quests concluídas, diário com progresso, nível, XP e XP descansado;
  - dinheiro, zona, Pedra de Regresso;
  - talentos, magias conhecidas, profissões, pontos de voo e tempo jogado (/played).
- O app sincroniza sozinho a cada `/reload` ou logout e marca quests, nível, XP, pedra, talentos, treinador e voos.
- Mostra o progresso dos objetivos no cartão da quest, "Direto do jogo" no Personagem e as quests fora do mapa.
- ⚠️ A confirmar: o número `## Interface` do `.toc` (16001 foi deduzido). Peça ao Rafa o resultado de `/dump select(4, GetBuildInfo())`.

## Linha do Tempo ✅ (app 0.5.0, addon 1.24.0)
- Tela "⏳ Linha do Tempo": ficha de hoje, nota de força (+% desde a semana passada), **Evolução desde a criação** (0% no nível 1 → hoje, um ponto por dia), nível, nota e atributos ao longo do tempo, "como eu estava × como estou" e cartões por dia, semana e mês
- Addon anota a ficha (Int, Esp, Vig, armadura, vida, mana, dano/cura mágicos, crítico) e os acontecimentos com horário
- Progresso v3: fotos do dia, sessões acumuladas e acontecimentos. Aproveitou as cópias de segurança de 29/11, 30/11 e 01/12
- ⚠️ Pendências:
  - antes de 29/11 não há dados: o gráfico liga "Criação" direto ao 1º dia;
  - a nota e a ficha só começam depois do addon 1.24 no jogo;
  - vida e mana podem vir como "valor secreto" do jogo (ficam com ⚠️);
  - o teste do desktop (`npx electron . --porta=4750 --pasta-dados=.teste-dados`) fecha sozinho se o app instalado estiver aberto (trava de uma instância só).

## Vários personagens ✅ (app 0.8.23, addon 1.48.0)
- 13/12/2026: o Rafa criou o **Rafon Bugslayer** (Caçador Celonato Moldavento). Os dois se chamam "Rafon" no jogo, e o addon 1.47 gravou o Caçador por cima do Bruxo. O Bruxo foi recuperado da cópia de segurança do dia.
- Agora cada personagem tem o próprio perfil (progresso, mapa, Coach, Linha do Tempo). Seletor no topo (clique no nome) e troca automática quando você entra no jogo com outro.
- ⚠️ Falta: quests da área inicial do Celonato (raça nova do Forever, sem dados) e Coach de Caçador (magias e dicas só existem para Sacerdote e Bruxo).

## Nome novo e botão do Tradutor ✅ (app 0.8.22, addon 1.47.0)
- **Nome novo: Bússola de Azeroth** (pedido do Rafa em 13/12/2026). Mudou tudo que aparece: título da janela, menu, bandeja, avisos, atalho, instalador (`productName`, `shortcutName`), título e mensagens do addon no jogo e a lista de AddOns (`## Title`).
- **Nomes internos continuam `RafonCompanion`**, de propósito, para não perder nada: pasta do addon e `RafonCompanionDB` (dados salvos do jogo), `%APPDATA%\RafonCompanion` (progresso), `appId` e o nome do arquivo do instalador (`Rafon-Companion-Instalador-*.exe`, que a atualização automática do app do amigo procura).
- **Botão 🗣️ Tradutor** no menu lateral: liga e desliga o Tradutor de Call (`BotaoTradutor`, rotas `/api/tradutor*`). ⚠️ A conferir no PC: ligar, desligar e fechar junto com o app.

## Aviso de addon desatualizado ✅ (app 0.8.21)
- 10/12/2026, a pedido do Rafa: instalar o app novo não troca o addon do jogo (só o clique em Atualizar addon). Agora uma faixa em todas as telas avisa quando o addon do WoW está velho, com o botão para atualizar ali mesmo

## Painel novo e botão no minimapa ✅ (app 0.8.20, addon 1.46.0)
- 10/12/2026, a pedido do Rafa ("igual o painel do Questie"): moldura dourada com título e ícone, abas com destaque, aba Opções por assunto com uma linha explicando cada ajuda, rolagem e atalhos (barra, macros, consumíveis, visual). Botão redondo no minimapa (clique abre o painel, direito abre Opções, arraste muda de lugar)
- ⚠️ Pendência: conferir a aparência no jogo pelo print do Rafa

## Consumíveis na barra 6 e macros novos ✅ (app 0.8.19, addon 1.45.0)
- 10/12/2026, a pedido do Rafa: `/rafon consumiveis` põe na barra 6 as poções, fugas, elixires, pergaminhos e bandagem da bolsa (a melhor versão de cada um), com o nome do que faz em cima do botão (+Espír, Defesa, RegMana...). A aba Compras ganhou a linha Fuga (Rapidez e Invisibilidade)
- Barras de macro refeitas: 4 = conversa com animação e texto em inglês e português; 5 = utilidades úteis (com Consumíveis e Sair do grupo); 7 = animações que todo mundo entende. Os macros de grupo saíram da barra 6 e ficam no `/macro` (escolha do Rafa)
- ⚠️ Pendências: conferir no jogo os emotes novos e os ícones (se aparecer "?", trocar pelo print)

## Aba Compras ✅ (app 0.8.18)
- 10/12/2026, a pedido do Rafa: botão **🛒 Compras** no menu, com uma aba para cada menu do leilão (Comida e Bebida, Poções, Elixires, Pergaminhos, Bandagens), o que comprar para o nível, quantas levar e **quantas já tem na bolsa**, e o preço do Auctionator
- 69 itens conferidos no Wowhead Forever (nome, nível e efeito), do nível 1 ao 60. Bandagens seguem os pontos de Primeiros Socorros
- Vale para o Bruxo do amigo: some o que é só de Sacerdote (Espírito, Clérigo); guerreiro e ladino não veem bebida e mana
- Ícones de itens próprios do Forever agora vêm da seção Forever do Wowhead (antes ficava o emoji)
- ⚠️ Pendências: a quantidade para levar é sugestão do app; comida e bebida do Forever podem ter versões novas que ainda não estão na lista; o preço só aparece depois de uma varredura completa do Auctionator com `/reload`

## Pantanal e Costa Negra completos ✅ (app 0.8.16)
- 09/12/2026, a pedido do Rafa ("era pra aparecer todas as quests"): **Pantanal** foi de 1 para 64 quests e **Costa Negra** de 2 para 78. Entram todas as da Aliança do Wowhead Classic, menos as de outras classes, da Horda, de eventos, as do Season of Discovery e "Os Poderes de Baixo" (sem quem dá no Wowhead). Cadeias pela série do Wowhead; as soltas ficam em "Missões avulsas"
- **Missões do WoW Forever** (que não existem no Classic e o jogo do Rafa já mostrou) entram com ⚠️ na cadeia "Missões do WoW Forever" de cada zona: 12 no Pantanal, 2 na Costa Negra, 6 em Dun Morogh, 1 no Vale Cristalgida, 1 em Altaforja e 1 em Ventobravo. Fonte: API de tooltip do Wowhead Forever (as páginas bloqueiam acesso automático)
- ⚠️ Pendências: XP e recompensas dessas quests novas; quem dá/quem recebe e nível de várias do Forever; ficaram de fora "Faca na ferida" (q86758, zona desconhecida) e as missões de classe do Forever "Clarão desconcertante"/"Plano de contingência" (várias variantes, não dá para saber qual é a do gnomo)

## Tela Equipamento ✅ (app 0.8.15, addon 1.44.0)
- 09/12/2026, a pedido do Rafa: botão **🧥 Equipamento** no menu. Boneco desenhado (gnomo de túnica na cor da classe; não é o modelo 3D do jogo) com as peças em volta como a janela "C", borda na cor da qualidade e ícone do Wowhead (baixado uma vez e guardado no PC; sem internet vira emoji)
- Nota de 0 a 100 por peça e nota geral, a mesma régua do bonequinho do addon (o addon 1.44 manda a nota pronta). Análise: "Troque primeiro", lugares vazios, peça 10+ níveis abaixo, Força/Agilidade em quem usa magia, armadura que não é tecido e durabilidade gasta
- Também: detalhes da peça (atributos, nível, tipo, durabilidade, link do Wowhead), "Onde melhorar" (recompensas das próximas quests, ainda só para Sacerdote), ficha do jogo com os totais das peças e as últimas trocas
- Vale para Sacerdote e Bruxo (app do amigo)

## Rota do dia no jogo ✅ (addon 1.29.1, app 0.5.6)
- Aba **Rota** no painel do addon: paradas na ordem (pegar → fazer → entregar), XP da rota, seta que segue a rota, números no mapa e avisos de parada feita / fim da rota
- 1.27: plano completo em cada parada (objetivo, onde entregar, XP), "vale pouco XP" separado, tempo estimado, linha no mapa-múndi e cartões
- 1.28: seta maior (ajustável) que fica verde perto e avisa "Chegou!"; no mapa, medalhas numeradas, tracejado até você e quadro da rota; minimapa com a próxima parada piscando
- ⚠️ O jogo não deixa addon desenhar no mundo 3D (bandeira em cima do NPC): as ajudas ficam na tela, no mapa e no minimapa
- ⚠️ A rota só usa as quests do mapa do app (o Pantanal e a Costa Negra estão completos desde o app 0.8.16)
- ⚠️ O objetivo de quest ainda não pega não tem local (o jogo só marca depois de pegar)

## Serviços das cidades no mapa ✅ (addon 1.32.0, app 0.6.3)
- Pinos de leilão, banco, correio, conserto, treinadores, voo, estalagem e mais em Altaforja, Ventobravo, Darnassus e nas vilas (Kharanos, Thelsamar, Menethil, Goldshire, Teldrassil), com nome do NPC e o que faz
- `/rafon ir leilao` (ou clique no pino): a seta leva até lá
- ✅ Transmogrificador (do WoW Forever): Fyrenz Vishonar em Ventobravo (48, 84,5), confirmada no Wowhead Forever (addon 1.32.4)
- ✅ Ventobravo com as coordenadas do WoW Forever, que tem o mapa da cidade diferente do Classic (addon 1.32.4, app 0.6.7). No Forever só aparecem 2 caixas de correio de Ventobravo (perto do leilão e da estalagem)
- ✅ Barras arrumadas: consumíveis em cima, nomes curtos sem encavalar, teclas Q/E/R mantidas; `/rafon visual` gera o layout "Rafon Pro" para importar no Modo de Edição (addon 1.33.0, app 0.6.8)

## Aba Addons
- ✅ Fase 1: gerenciador de addons (app 0.7.0): pasta do WoW com Procurar, versão do cliente, lista com Interface diferente em amarelo, instalar .zip com backup, desativar/reativar/remover sem apagar, aviso de WoW aberto, link do Auctionator (CurseForge, versão Forever)
- ✅ Fase 2 (addon 1.34.0, app 0.8.0): card "Mochila e leilão" na tela Personagem com os preços do Auctionator (só leitura), leilão x vendedor, "Vale leiloar" / "Vende no vendedor", última varredura com aviso de mais de 3 dias. Formato do arquivo conferido no código do Auctionator 358
- ✅ Seta segue a quest clicada na lista de missões do jogo, inclusive fora do roteiro, com aviso quando o jogo não informa o caminho (addon 1.35.0, app 0.8.1). ⚠️ Confirmar no jogo se o clique dispara o aviso de quest acompanhada
- ✅ Quest selecionada no Mapa e Registro de Missões: seta diz o mapa (e o continente) e depois o lugar; o mapa troca para o da quest com pino dourado; entrada de masmorra quando o jogo informa; corrigido o erro da velocidade "secreta" na seta (addon 1.36.0, app 0.8.2). ⚠️ Conferir no diagnóstico quais APIs de mapa o WoW Forever tem
- ✅ `/rafon macros`: 12 macros (seguir, ajudar, cura no amigo, caveira, avisos no grupo, paz, valeu, recarregar) na barra 6, com desfazer (addon 1.37.0)
- ✅ `/rafon macros` com ícones e nomes coloridos e 48 macros: barra 6 dia a dia, 4 conversa, 5 utilidades, 7 engraçadas (addon 1.38.0)
- ✅ Contador de XP no jogo (`/rafon xp`): média por bicho, ritmo, bichos e tempo para subir, descanso (addon 1.39.0, app 0.8.7)
- ✅ Moedas no contador: sessão e por hora, saque por bicho e lixo na bolsa (addon 1.40.0, app 0.8.8)
- ✅ Moedas e Moedas/h por sessão na tela Personagem; `/reload` não zera a sessão; contador com 40 bichos (addon 1.41.0, app 0.8.9)
- ✅ Card "Contador de XP" e coluna "XP/h caçando" na tela Personagem (addon 1.42.0, app 0.8.10)
- ⚠️ Pendente: confirmar no jogo a conta do depósito do leilão no WoW Forever (hoje é estimativa: 15% do vendedor, mínimo 1 prata)

## "Vale a pena?" ✅ (addon 1.31.0, app 0.6.1)
- Selo ao pegar ou abrir uma quest (vale a pena agora / deixe para depois / pode pular) com os motivos, e o mesmo selo nas paradas da Rota

## Talentos do WoW Forever ✅ (addon 1.30.0, app 0.6.0)
- Árvore real lida do jogo; build de Sombra nova (51 pontos) no app (tela Coach) e no addon
- ✅ 08/12/2026, a pedido do Rafa: build **Varinha + Defesa** sem reset. Até o nível 26 ficam os pontos já gastos (6 em Disciplina, 11 em Sombra); do 27 ao 60 tudo vai para Disciplina (Disciplinas Gêmeas, Força Mental, Escudo Aprimorado, Fogo Interior Aprimorado, Meditação, Penitência, Égide Divina, Infusão de Poder, Esperança Renovada...) (addon 1.43.0, app 0.8.11; título do quadro corrigido no addon 1.43.1)
- Na janela de Talentos: quadro com o próximo ponto e brilho no ícone
- ⚠️ A ordem é sugestão do app (sem guia oficial do Forever). 34 talentos vieram sem texto do jogo: os motivos deles vêm do Classic
- ⚠️ A confirmar no jogo: se o brilho acha o botão (depende do nome da janela e do `nodeID` dos botões)
- Pendente: build de cura (Sagrado/Disciplina) para jogar com o amigo

## Fase 5: dupla online (Supabase + Vercel)
- ✅ 5.1 Nuvem: SQL (`supabase/`), login por email e senha, envio automático da cópia, criar/entrar em dupla por código, lista dos personagens da dupla (Config)
- 5.2 Site na Vercel para ver a dupla de qualquer lugar (celular)
- 5.3 Tela Dupla: lado a lado, quests em comum, próximo passo da dupla
- 5.4 Dados de Bruxo (magias, talentos e quests de classe) conferidos no Wowhead
- ⚠️ A confirmar: o amigo é Bruxo **Anão**? Pelos guias, anão no Forever ganhou Xamã, não Bruxo

## Fase 4: extras
- (O "importar por print" foi substituído pelo addon.)
- Backup, exportar e importar em 1 clique; vários personagens (alts)
- Importar por print, polimento visual

## Trechos do mapa
- ✅ Vale Cristalgida, Dun Morogh e Altaforja (41 quests)
- ✅ Loch Modan (32 quests, Classic). Inclui "Caça ao rato" e "Uma tarefa do Montanhista Lançatroz"
  - ⚠️ A ordem das 7 partes de "Uma ameaça sombria à espreita" foi deduzida das descrições
- ✅ 08/12/2026 (print do Rafa): região **Kalimdor** e zonas **Costa Negra**, **Darnassus** e **Pantanal** criadas, com a corrente "O prospector distraído" (q729 → q731 → q741 → q942 → q943, app 0.8.12). XP das 5 partes ⚠️ a confirmar
- Próximo: o resto do Pantanal e da Costa Negra (prints do Rafa)

## Pendências de dados
- Coordenadas e detalhes que estão com ⚠️ dentro das quests
- Próximo trecho: o resto do Pantanal e da Costa Negra
