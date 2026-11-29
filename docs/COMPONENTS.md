# Componentes

> Antes de criar um componente novo, procure aqui.

| Componente | Caminho | Para que serve | Props |
|---|---|---|---|
| `App` | `src/App.tsx` | Menu lateral + cabeçalho + troca de telas, carregando e erro | — |
| `TelaMapa` | `src/mapa/TelaMapa.tsx` | Mapa mental com busca, filtros, minimapa e botão Próximo passo | — |
| `NoQuest` | `src/mapa/nos.tsx` | Quadradinho da quest, com ⭐ e fundo dourado nas principais. Mostra o tipo, o nome (2 linhas), o nível, o XP, o dinheiro, o item indicado para Sacerdote (`resumoRecompensa`) e 4 botões de status. Os botões não abrem o cartão; o clique no resto abre o `CartaoQuest` | dados do React Flow `{ quest, cor, ehProximo }` |
| `NoZona` / `NoCadeia` / `NoRegiao` | `src/mapa/nos.tsx` | Fundo da zona com progresso, rótulo da faixa da cadeia, título da região | dados do React Flow |
| `CartaoQuest` | `src/mapa/CartaoQuest.tsx` | Quest aberta: 🎯📍⚔️🎁💡⚠️🔗, botões de status, "Já fiz todas as anteriores", fonte | `{ quest, cor }` |
| `BarraPersonagem` | `src/componentes/BarraPersonagem.tsx` | Nome, nível e barra de XP animada. Clique abre a edição de nível/XP | — |
| `Avisos` | `src/componentes/Avisos.tsx` | Toasts (sucesso, erro, info). Use `useLoja.getState().avisar(tipo, texto)` | — |
| `ModalMotivo` | `src/componentes/ModalMotivo.tsx` | Pede o motivo ao pular uma quest. Abre com `setPedirMotivo(questId)` | — |
| `TelaPersonagem` | `src/telas/TelaPersonagem.tsx` | Cartões de resumo, progresso por zona, linha do tempo | — |
| `TelaConfig` | `src/telas/TelaConfig.tsx` | Tamanho do texto, sons, informações dos dados | — |
| `EmBreve` | `src/telas/EmBreve.tsx` | Tela temporária para as fases futuras | `{ nome, icone, fase }` |

## Funções úteis (`src/logica/quests.ts`)
- `proximoPasso(dados, personagem)`: devolve a quest que o usuário deve fazer agora.
- `statusDe(personagem, questId)`, `questServe(quest, personagem)`, `questCinza`, `corDoNivel`, `formatarCoords`, `normalizar`.
- `ICONE_TIPO`, `NOME_TIPO`, `STATUS_INFO`: ícones e nomes em PT-BR.

## Efeitos (`src/efeitos.ts`)
- `comemorar('pequena' | 'grande')`: confete dourado e azul.
- `tocarSom('quest' | 'nivel')`: som curto gerado na hora, sem arquivos.
