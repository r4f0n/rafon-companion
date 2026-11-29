# API do servidor local

Base: `http://127.0.0.1:4747`. Só aceita o cabeçalho Host `127.0.0.1`/`localhost` (portas 4747 e 4748). Erros sempre vêm como `{ "erro": "mensagem em PT-BR" }`.

| Método e rota | Entrada | Saída | Quem chama |
|---|---|---|---|
| `GET /api/saude` | — | `{ ok, pasta }` | diagnóstico |
| `GET /api/dados` | — | `DadosJogo` (quests, zonas, cadeias, XP) | `store.carregar` |
| `POST /api/dados/recarregar` | — | `{ ok, quests }`: relê `data/` sem reiniciar | desenvolvimento |
| `GET /api/estado` | — | `EstadoSalvo` | `store.carregar` |
| `PATCH /api/config` | `{ tamanhoFonte?, sons?, iniciarComWindows? }` | `Config` | Tela Config |
| `PATCH /api/personagens/:id` | `{ nivel?, xpAtual? }` | `Personagem`. 400 se fora dos limites | Barra do personagem |
| `PUT /api/personagens/:id/quests/:questId` | `{ status, motivo? }` (`motivo` obrigatório se `pulada`) | `{ personagem, niveisGanhos }` | Cartão da quest |
| `POST /api/personagens/:id/quests/:questId/concluir-anteriores` | — | `{ personagem, marcadas }` | Cartão da quest |

## Regras
- Concluir uma quest soma `quest.xp`. Sair de "concluída" subtrai.
- "Concluir anteriores" não mexe no XP.
- Toda alteração grava em disco antes de responder.
