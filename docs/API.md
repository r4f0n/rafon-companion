# API do servidor local

Base: `http://127.0.0.1:4747`. Só aceita o cabeçalho Host `127.0.0.1`/`localhost` (portas 4747 e 4748). Erros sempre vêm como `{ "erro": "mensagem em PT-BR" }`.

| Método e rota | Entrada | Saída | Quem chama |
|---|---|---|---|
| `GET /api/saude` | — | `{ ok, pasta }` | diagnóstico |
| `GET /api/dados` | — | `DadosJogo` (quests, zonas, cadeias, XP) | `store.carregar` |
| `POST /api/dados/recarregar` | — | `{ ok, quests }`: relê `data/` sem reiniciar | desenvolvimento |
| `GET /api/estado` | — | `EstadoSalvo` | `store.carregar` |
| `PATCH /api/config` | `{ tamanhoFonte?, sons?, iniciarComWindows? }` | `Config` | Tela Config |
| `PATCH /api/personagens/:id` | `{ nivel?, xpAtual?, tempoJogadoMin? }` | `Personagem`. 400 se fora dos limites | Barra do personagem, tela Personagem |
| `PATCH /api/personagens/:id/coach` | `{ nivelTreinado?, talentosGastos?, pedraRegresso?, pontoDeVoo?: {id, tem}, marcarFeito?, desmarcarFeito?, pausarHoras? }` | `Personagem` | Alertas do Coach, tela Coach |
| `POST /api/personagens/:id/diario` | `{ texto, tipo: 'aprendi' \| 'errei' \| 'nota' }` | `Personagem` | Tela Diário |
| `DELETE /api/personagens/:id/diario/:notaId` | — | `Personagem` | Tela Diário |
| `PUT /api/personagens/:id/quests/:questId` | `{ status, motivo? }` (`motivo` obrigatório se `pulada`) | `{ personagem, niveisGanhos }` | Cartão da quest |
| `POST /api/personagens/:id/quests/:questId/concluir-anteriores` | — | `{ personagem, marcadas }` | Cartão da quest |
| `GET /api/jogo/status` | — | `StatusJogo`: pasta do WoW, addon instalado (e versão) e arquivo do addon com a data | Config |
| `POST /api/jogo/sincronizar` | `{}` | `ResultadoSincronia` + `personagem` | Indicador 🎮 no topo, Config |
| `POST /api/jogo/instalar-addon` | `{}` | `{ ok, destino, status }`. Copia o addon para `Interface\AddOns` | Config |
| `GET /api/jogo/fora-do-mapa` | — | `{ lista, pedido }`: quests do jogo fora do mapa + pedido pronto para o Claude | Personagem |
| `POST /api/jogo/fora-do-mapa/nomes` | `{}` | busca até 40 nomes no Wowhead (internet só nesse clique) e devolve a lista | Personagem |

`PATCH /api/config` também aceita `pastaWow` (precisa ter `Wow.exe`) e `sincronizarAuto`.

## Regras
- Concluir uma quest soma `quest.xp`. Sair de "concluída" subtrai.
- "Concluir anteriores" não mexe no XP.
- Toda alteração grava em disco antes de responder.
