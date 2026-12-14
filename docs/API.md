# API do servidor local

Base: `http://127.0.0.1:4747`. Só aceita o cabeçalho Host `127.0.0.1`/`localhost` (portas 4747 e 4748). Erros sempre vêm como `{ "erro": "mensagem em PT-BR" }`.

| Método e rota | Entrada | Saída | Quem chama |
|---|---|---|---|
| `GET /api/saude` | — | `{ ok, pasta }` | diagnóstico |
| `GET /api/dados` | — | `DadosJogo` (quests, zonas, cadeias, XP) | `store.carregar` |
| `POST /api/dados/recarregar` | — | `{ ok, quests }`: relê `data/` sem reiniciar | desenvolvimento |
| `GET /api/estado` | — | `EstadoSalvo` (inclui `linhaDoTempo` de cada personagem, desde a versão 3) | `store.carregar`, tela Linha do Tempo |
| `PATCH /api/config` | `{ tamanhoFonte?, sons?, iniciarComWindows? }` | `Config` | Tela Config |
| `POST /api/personagem-ativo` | `{ id }` | `{ personagemAtivo }`. 404 se não existe | Seletor de personagem (topo) |
| `PATCH /api/personagens/:id` | `{ nivel?, xpAtual?, tempoJogadoMin?, nome? }` (`nome`: 2 a 40 letras, só no app) | `Personagem`. 400 se fora dos limites | Barra do personagem, seletor, tela Personagem |
| `PATCH /api/personagens/:id/coach` | `{ nivelTreinado?, talentosGastos?, pedraRegresso?, pontoDeVoo?: {id, tem}, marcarFeito?, desmarcarFeito?, pausarHoras? }` | `Personagem` | Alertas do Coach, tela Coach |
| `POST /api/personagens/:id/diario` | `{ texto, tipo: 'aprendi' \| 'errei' \| 'nota' }` | `Personagem` | Tela Diário |
| `DELETE /api/personagens/:id/diario/:notaId` | — | `Personagem` | Tela Diário |
| `PUT /api/personagens/:id/quests/:questId` | `{ status, motivo? }` (`motivo` obrigatório se `pulada`) | `{ personagem, niveisGanhos }` | Cartão da quest |
| `POST /api/personagens/:id/quests/:questId/concluir-anteriores` | — | `{ personagem, marcadas }` | Cartão da quest |
| `GET /api/jogo/status` | — | `StatusJogo`: pasta do WoW, addon instalado (e versão) e arquivo do addon com a data | Config |
| `POST /api/jogo/sincronizar` | `{}` | `ResultadoSincronia` + `personagem` | Indicador 🎮 no topo, Config |
| `POST /api/jogo/instalar-addon` | `{}` | `{ ok, destino, status }`. Copia o addon para `Interface\AddOns` | Config |
| `GET /api/addons` | — | `StatusAddons`: pasta, versão do cliente (`cliente.interface`, `versao`, `fonte`, `familia`), WoW aberto, addons ativos e desativados (Title, Version, Interface de cada .toc, `diferente`, `semToc`, `protegido`) | Addons |
| `POST /api/addons/instalar` | o `.zip` cru (`Content-Type: application/zip`, até 50 MB) | `{ resultados: ResultadoInstalacaoAddon[], status }`. Extrai numa pasta temporária, acha as pastas com `.toc` (corrige "Auctionator-main" → "Auctionator"), faz backup em `AddOns\_backup\<nome>_<data>` se já existir. Recusa zip com `..` ou caminho absoluto, zip sem `.toc` e o RafonCompanion | Addons |
| `POST /api/addons/acao` | `{ nome, acao: 'desativar' \| 'reativar' \| 'remover' }` | `{ mensagem, status }`. Desativar move para `AddOns\_desativados`; remover move para `AddOns\_backup` (nunca apaga). Recusa o RafonCompanion e nomes com `..`, barra ou `_` no começo | Addons |
| `GET /api/leilao` | — | `StatusLeilao`: `situacao` (`ok`, `sem-arquivo`, `sem-mochila`, `sem-wow`, `erro`), reino, `varreduraEm`, `velha` (mais de 3 dias), `itensConhecidos`, `analises` (item, leilão, taxa 5%, depósito estimado, líquido, vendedor, `dica`) e `semPreco`. Só lê o `Auctionator.lua` e a mochila do último /reload | Personagem |
| `POST /api/addons/abrir-pasta` | `{ nome?, onde?: 'ativos' \| 'desativados' \| 'backup' }` | `{ ok, pasta }`. Abre no Explorer (só pastas dentro de AddOns) | Addons |
| `GET /api/tradutor` | — | `StatusTradutor` `{ instalado, ligado, pasta }`. `instalado` = existe `C:\dev\tradutor-call\.venv\Scripts\pythonw.exe` e `app.py` (ou a pasta de `TRADUTOR_CALL_PASTA`) | Menu (Tradutor) |
| `POST /api/tradutor/ligar` | `{}` | `StatusTradutor`. Abre `pythonw app.py --pai <PID do app>`: o tradutor fecha sozinho quando o app fechar. Se já estiver aberto por fora, ele só traz a janela para a frente (mutex dele) | Menu (Tradutor) |
| `POST /api/tradutor/desligar` | `{}` | `StatusTradutor`. Fecha a árvore do processo que o app abriu (`taskkill /T /F`) | Menu (Tradutor) |
| `GET /api/compras/precos` | — | `PrecosCompras`: `situacao` (`ok`, `sem-arquivo`, `sem-wow`, `erro`), `mensagem`, `varreduraEm`, `velha` e `precos` (id do item → menor preço de 1 unidade, em cobre) dos itens de `data/meta/consumiveis.json`. Só lê o `Auctionator.lua`; item que o Auctionator nunca viu fica fora | Compras |
| `GET /api/icone-item/:id` | — | Imagem JPG do ícone do item (tela Equipamento). Na 1ª vez busca o nome do ícone no tooltip do Wowhead Classic (se o Classic não conhece o item, no do WoW Forever) e a imagem no CDN do Wowhead, e guarda em `%APPDATA%\RafonCompanion\icones\<id>.jpg`. Sem internet ou item desconhecido: 404 (a tela mostra um emoji) | Equipamento, Compras |
| `GET /api/jogo/fora-do-mapa` | — | `{ lista, pedido }`: quests do jogo fora do mapa + pedido pronto para o Claude | Personagem |
| `POST /api/jogo/fora-do-mapa/nomes` | `{}` | busca até 40 nomes no Wowhead (internet só nesse clique) e devolve a lista | Personagem |
| `GET /api/nuvem` | — | `StatusNuvem`: projeto ligado, logado, email, último envio, erro | Config (Nuvem e dupla) |
| `POST /api/nuvem/config` | `{ url, chave }` (Project URL `https://xxxx.supabase.co` + chave publishable/anon) | `StatusNuvem`. Grava `nuvem.json` e apaga a sessão antiga | Config |
| `POST /api/nuvem/entrar` | `{ email, senha, criarConta }` | `{ precisaConfirmar, status }`. Logou = envia o progresso na hora | Config |
| `POST /api/nuvem/sair` | `{}` | `StatusNuvem` | Config |
| `POST /api/nuvem/enviar` | `{}` | `StatusNuvem`. Envia já (normalmente vai sozinho 8 s depois de cada gravação) | Config |
| `GET /api/nuvem/dupla` | — | `{ grupos, personagens }` (o RLS só devolve você e quem está numa dupla com você) | Config |
| `POST /api/nuvem/dupla/criar` | `{ nome }` | `{ codigo }` (6 letras) | Config |
| `POST /api/nuvem/dupla/entrar` | `{ codigo }` | `{ nome }` | Config |
| `POST /api/nuvem/dupla/sair` | `{ grupoId }` | `{ ok }` | Config |

`PATCH /api/config` também aceita `pastaWow` (precisa ter `Wow.exe`) e `sincronizarAuto`.

## Regras
- Concluir uma quest soma `quest.xp`. Sair de "concluída" subtrai.
- "Concluir anteriores" não mexe no XP.
- Toda alteração grava em disco antes de responder.
- **Nuvem:** o servidor fala com o Supabase (`server/nuvem.ts`). O arquivo local é sempre o principal: a nuvem só recebe uma cópia (nível, XP, quests, o resumo do jogo e um resumo por dia da Linha do Tempo em `dados.linhaDoTempo`; diário, histórico, peças e acontecimentos ficam no PC). Não precisou de SQL novo: vai no campo `dados` (jsonb, até 500 KB) e nunca sobrescreve nada aqui. As tabelas e o RLS estão em `supabase/parte-*.sql`.
