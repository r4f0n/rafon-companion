# Componentes

> Antes de criar um componente novo, procure aqui.

| Componente | Caminho | Para que serve | Props |
|---|---|---|---|
| `App` | `src/App.tsx` | Menu lateral + cabeçalho + troca de telas, carregando e erro | — |
| `TelaMapa` | `src/mapa/TelaMapa.tsx` | Mapa mental com busca, filtros, minimapa e botão Próximo passo | — |
| `NoQuest` | `src/mapa/nos.tsx` | Quadradinho da quest: verde quando feita, dourado com selo "Rota N" na rota principal, apagado quando secundária (ver DESIGN_SYSTEM). Mostra o tipo, o nome (2 linhas), o nível, o XP, o dinheiro, o item indicado para Sacerdote (`resumoRecompensa`) e 4 botões de status. Os botões não abrem o cartão; o clique no resto abre o `CartaoQuest` | dados do React Flow `{ quest, cor, ehProximo, passo }` |
| `NoZona` / `NoCadeia` / `NoRegiao` | `src/mapa/nos.tsx` | Fundo da zona com progresso, rótulo da faixa da cadeia, título da região | dados do React Flow |
| `CartaoQuest` | `src/mapa/CartaoQuest.tsx` | Quest aberta: 🎯📍⚔️🎁💡⚠️🔗, botões de status, "Já fiz todas as anteriores", fonte | `{ quest, cor }` |
| `BarraPersonagem` | `src/componentes/BarraPersonagem.tsx` | Ícone da classe, nome, nível e barra de XP animada. Clique no nome abre o `SeletorPersonagem`; clique na barra abre a edição de nível/XP | — |
| `SeletorPersonagem` | `src/componentes/SeletorPersonagem.tsx` | Lista dos personagens (ícone da classe, raça, classe, nível) para trocar quem a tela mostra, e o ✏️ para mudar o nome do perfil no app. Exporta `iconeDaClasse` | `onFechar` |
| `Avisos` | `src/componentes/Avisos.tsx` | Toasts (sucesso, erro, info). Use `useLoja.getState().avisar(tipo, texto)` | — |
| `ModalMotivo` | `src/componentes/ModalMotivo.tsx` | Pede o motivo ao pular uma quest. Abre com `setPedirMotivo(questId)` | — |
| `TelaPersonagem` | `src/telas/TelaPersonagem.tsx` | Cartões de resumo, progresso por zona, linha do tempo, mochila e leilão | — |
| `TelaEquipamento` | `src/telas/TelaEquipamento.tsx` | Aba 🧥 Equipamento: boneco desenhado (`Boneco`, SVG do gnomo com a túnica na cor da classe) e as peças em volta como a janela "C" (`Slot` com ícone do Wowhead via `/api/icone-item/:id` ou emoji de reserva, borda na cor da qualidade, nota colorida). Clique abre `DetalhePeca` (atributos, nível, tipo, durabilidade, link do Wowhead). Cartões: Análise, Onde melhorar, Ficha e totais, Últimas trocas. Aviso de addon antigo | — |
| `TelaCompras` | `src/telas/TelaCompras.tsx` | Aba 🛒 Compras: botões iguais aos menus do leilão (com bolinha de quantas linhas faltam), caminho no leilão e dica. Cada `CartaoLinha` mostra a melhor versão que o personagem já usa (ícone, nível, efeito), "Na bolsa X / levar Y" (verde completo, amarelo parcial, vermelho zero), quanto comprar e o preço do Auctionator, as versões mais fracas que ainda estão na bolsa ("use primeiro") e a próxima troca. Avisos: sem bolsa do addon, sem preços do Auctionator, varredura velha | — |
| `MochilaLeilao` | `src/componentes/MochilaLeilao.tsx` | Card "Mochila e leilão" (Personagem): última varredura do Auctionator (aviso se tiver mais de 3 dias), cada item com preço no leilão x vendedor e a dica "💰 Vale leiloar" / "🏪 Vende no vendedor", depósito com ⚠️ (estimado). Regra em `shared/leilao.ts` | — |
| `NovaVersao` | `src/componentes/NovaVersao.tsx` | Cartão "🚀 Nova versão" no menu lateral (só no app desktop): pergunta ao GitHub ao abrir e mostra o botão **Atualizar** (baixa, confere o SHA-256 e abre o instalador). Some se não houver versão nova | — |
| `ContadorXp` | `src/componentes/ContadorXp.tsx` | Card "🧮 Contador de XP" (Personagem): última leitura do `/rafon xp` do jogo (addon 1.42+): XP/h caçando, XP por bicho e ritmo, bichos e tempo para subir, saque por bicho, lixo na bolsa e descanso. Some quando não há leitura | — |
| `TelaAddons` | `src/telas/TelaAddons.tsx` | Aba Addons: versão do jogo, aviso de WoW aberto, instalar .zip (com resultado), lista de ativos e desativados (amarelo = outra Interface ou sem .toc), Abrir pasta, Desativar, Reativar, Remover com confirmação, card de onde baixar o Auctionator. `LinhaAddon` fica no mesmo arquivo | — |
| `TelaConfig` | `src/telas/TelaConfig.tsx` | Tamanho do texto, sons, informações dos dados | — |
| `EmBreve` | `src/telas/EmBreve.tsx` | Tela temporária para as fases futuras | `{ nome, icone, fase }` |
| `PainelCoach` | `src/componentes/PainelCoach.tsx` | Coluna "Rafon Coach" ao lado do mapa, com alertas, botão de recolher (lembrado no navegador) e pausa de 2h | — |
| `ListaAlertas` | `src/componentes/ListaAlertas.tsx` | Lista de alertas 🔴🟡🟢 com botões de ação. A 1ª ação fica em dourado | `{ alertas, compacto? }` |
| `TelaCoach` | `src/telas/TelaCoach.tsx` | Alertas, treinador, build de talentos, Pedra/voos, avaliador de item, profissões, ouro, checklist de guild | — |
| `TelaHoje` | `src/telas/TelaHoje.tsx` | Meta do dia (quests até subir de nível), alertas importantes, feito hoje | — |
| `TelaDiario` | `src/telas/TelaDiario.tsx` | Anotações com tipo (aprendi, deu errado, nota), filtro e apagar com confirmação | — |
| `TelaLinhaDoTempo` | `src/telas/TelaLinhaDoTempo.tsx` | Diário da vida do personagem: ficha de hoje, gráfico "Evolução desde a criação", nível, nota de força, atributos, comparar duas datas e a linha do tempo por dia/semana/mês | — |
| `FichaHoje` | `src/componentes/FichaHoje.tsx` | Topo da Linha do Tempo: carinha, nível, XP, ouro, evolução até o 60, nota de força com a variação e os 9 atributos (⚠️ quando não lido) | — |
| `CartaoDia` | `src/componentes/CartaoDia.tsx` | Um dia jogado: chips (tempo, níveis, XP, quests, evolução, ouro), marcos em destaque, quests, peças trocadas com o ganho, magias, talentos, reputação | `{ d: DiaLinha }` |
| `ComparadorDatas` | `src/componentes/ComparadorDatas.tsx` | "Como eu estava × como estou": duas datas, o que subiu (▲ verde), o que caiu (▼ vermelho) e o % | `{ fotos }` |
| `GraficoLinha` | `src/componentes/GraficoLinha.tsx` | Gráfico de linha em SVG, sem biblioteca: grade discreta, um eixo, legenda com 2+ séries, nome na ponta da linha, cruz + balão no mouse e nas setas do teclado, botão "Ver tabela" | `{ titulo, series, pontos, formatar, minimo?, altura? }` |

| `Hud` | `src/hud/Hud.tsx` | Modo HUD (desktop). Mostra a barra de arrastar, o XP, o próximo passo com 🟡/✅ e o alerta principal. É aberto quando a URL tem `#hud` | — |

| `NuvemDupla` | `src/componentes/NuvemDupla.tsx` | Config: liga o projeto Supabase, login, envio, criar/entrar em dupla por código e lista dos personagens da dupla | — |
| `LigacaoJogo` | `src/componentes/LigacaoJogo.tsx` | Seção da Config: status da pasta, do addon e do arquivo; instalar ou atualizar o addon; sincronizar; ligar a sincronização automática; pasta do WoW com Procurar (app desktop) e Salvar | — |
| `BotaoTradutor` | `src/componentes/BotaoTradutor.tsx` | Botão 🗣️ **Tradutor** no menu lateral, com bolinha verde (ligado) ou cinza (desligado). Liga e desliga o Tradutor de Call (programa separado em `C:\dev\tradutor-call`, janela própria por cima do jogo) pelas rotas `/api/tradutor*`. Confere o estado a cada 5 s. Some quando o tradutor não está instalado no PC (ex.: no PC do amigo) | — |
| `AvisoAddon` | `src/componentes/AvisoAddon.tsx` | Faixa amarela embaixo do topo, em todas as telas, quando o addon que está no WoW é mais velho que o do app (`statusJogo`: `versaoAddonInstalada` ≠ `versaoAddonApp`). Botão **⬆️ Atualizar addon agora** (o mesmo `instalarAddon` da Config; só escreve quando o Rafa clica) e lembrete do `/reload`. Confere ao abrir, a cada sincronização e a cada 1 min; some sozinha depois de atualizar | — |
| `IndicadorJogo` | `src/componentes/LigacaoJogo.tsx` | Botão no topo com "🎮 há X min" e o dinheiro. Clique sincroniza (ou leva à Config se ainda não ligou) | — |

## Desktop e sincronia
- `src/desktop.ts`: `desktop` (a API do preload, ou `undefined` no navegador) e `ehHud()`.
- `src/ganchos.ts`:
  - `useSincronizacao()`: busca o progresso de novo (4s, foco e aviso do app).
  - `useProximoPassoDaBandeja()`: atende o "Próximo passo" do menu do ícone perto do relógio.
  - `useNotificacoesCoach()`: avisa no Windows quando surge um alerta 🔴 novo.
- Classes CSS `.arrastavel` e `.nao-arrastavel` controlam a área de arrastar janela sem moldura.

## Lógica do Coach (`src/logica/coach.ts` e `evolucao.ts`)
- `calcularAlertas(dados, personagem)`: todos os alertas, em ordem de prioridade.
- `magiasPendentes`, `pontosDeTalento`, `proximosPassosBuild`, `checklistGrupo`, `formatarCobre`.
- `metaDoDia`: simula o "próximo passo" até subir 1 nível (de 3 a 8 quests).
- `calcularConquistas`, `avaliarItem`, `TIPOS_ITEM`, `ATRIBUTOS`.

## Equipamento (`src/logica/equipamento.ts`)
- `analisarEquipamento(personagem)`: lugares (`SLOTS_EQUIP`), nota geral, `trocarPrimeiro`, `dicas`, totais e qualidades; `null` sem addon.
- `notaPeca(peca, nivel, sacerdote)`: a nota do addon ou a mesma conta do `RC.notaItem`. `corDaNota` (verde ≥ 65, amarelo ≥ 35), `COR_QUALIDADE`, `NOME_QUALIDADE`, `ultimasTrocas`, `nomeDoSlot`.

## Compras (`src/logica/compras.ts`)
- `listaDeCompras(dadosConsumiveis, personagem)`: por aba, as linhas da classe com `recomendado` (melhor versão liberada pelo nível ou pelos pontos de Primeiros Socorros), `proximo`, `tenho`, `faltam` e `antigos`; `temBolsa` = o addon já anotou a bolsa.
- `pontosPrimeirosSocorros(personagem)`: lido das profissões do jogo (null se não aprendeu).

## Funções úteis (`src/logica/quests.ts`)
- `proximoPasso(dados, personagem)`: devolve a quest que o usuário deve fazer agora.
- `statusDe(personagem, questId)`, `questServe(quest, personagem)`, `questCinza`, `corDoNivel`, `formatarCoords`, `normalizar`.
- `ICONE_TIPO`, `NOME_TIPO`, `STATUS_INFO`: ícones e nomes em PT-BR.

## Linha do Tempo (`src/logica/linhaDoTempo.ts`)
- `montarDias(linha, dados)`: um `DiaLinha` por dia com foto, sessão ou acontecimento. O 1º dia com foto é o "começo do acompanhamento".
- `agrupar(dias, 'dia' | 'semana' | 'mes')`: grupos com resumo (nível, quests, nota, evolução, tempo, mortes).
- `serie(linha)`: pontos dos gráficos. `variacaoNota(linha)`: % da nota contra ~7 dias atrás.
- `notaForca(ficha)`, `evolucaoDaFoto(foto)`, `comparar(fotoA, fotoB)`, `formatarMinutos`, `tituloDoDia`, `diaCurto`.

## Efeitos (`src/efeitos.ts`)
- `comemorar('pequena' | 'grande')`: confete dourado e azul.
- `tocarSom('quest' | 'nivel')`: som curto gerado na hora, sem arquivos.
