# Arquitetura

## Visão geral
```
Navegador / (Fase 3: janela Electron)
        │  fetch /api/*
        ▼
server/index.ts (Fastify, 127.0.0.1:4747)
   ├── server/dados.ts          → lê data/ (quests, zonas, cadeias, XP)
   └── server/armazenamento.ts  → lê/grava %APPDATA%\RafonCompanion\progresso.json
```
O servidor também entrega as telas já construídas (`dist/`). Em desenvolvimento, o Vite roda em 4748 e repassa `/api` para 4747.

## App desktop (Electron)
```
Rafon Companion.exe (processo principal: electron/main.ts)
   ├── importa server/index.ts → iniciarServidor() em 127.0.0.1:4747
   │     (se já houver um Rafon Companion na porta, reaproveita)
   ├── Janela principal → http://127.0.0.1:4747/   (fechar = esconder na bandeja)
   ├── HUD (sem moldura, sempre no topo) → http://127.0.0.1:4747/#hud
   ├── Bandeja: Abrir, Próximo passo, Modo HUD, Pausar 2h, Iniciar com o Windows, Sair
   ├── Atalho global Ctrl+Alt+R (mostra/esconde a janela ou o HUD)
   └── Notificações do Windows (pedidas pelas telas via preload)
```
- `electron/ambiente.ts` define `RAFON_RAIZ` antes do servidor carregar.
  - Instalado: `resources/app` (com `dist/` e `data/` via `extraResources`).
  - Em teste: a pasta do projeto.
- `electron/preload.ts` expõe `window.rafonDesktop` com `info`, `definirIniciarComWindows`, `alternarHud`, `abrirPrincipal`, `notificar`, `aoPedirProximo` e `aoRecarregar`.
- Sincronia entre a janela e o HUD: cada uma busca `/api/estado` a cada 4s (quando visível), ao ganhar foco e quando o processo principal manda `rafon:recarregar` (`src/ganchos.ts`).
- "Iniciar com o Windows" usa `app.setLoginItemSettings({ args: ['--oculto'] })`. Só funciona instalado, e o valor fica salvo também em `config.iniciarComWindows`.
- Uma instância só (`requestSingleInstanceLock`). Abrir de novo traz a janela para frente.
- Instalador: `npm run build:desktop`. É NSIS one-click, por usuário, com atalho na Área de Trabalho e no Menu Iniciar e sem assinatura digital (o Windows mostra o aviso SmartScreen).

## Ligação com o jogo (addon RafonCompanion)
```
WoW (Interface\AddOns\RafonCompanion)  --/reload, logout-->  WTF\Account\<conta>\SavedVariables\RafonCompanion.lua
                                                                       │ (só leitura)
server/jogo.ts  ← verifica a cada 5s (iniciarObservador) ──────────────┘
   └── sincronizarComJogo(): quests concluídas/andamento, nível, XP, talentos gastos,
       magias conhecidas, Pedra de Regresso, pontos de voo, tempo jogado → Personagem.jogo
```
- **O addon só observa.** Ele usa APIs oficiais (GetQuestsCompleted, GetQuestLogTitle, UnitXP, GetBindLocation, GetTalentInfo, spellbook, skills, mapa de voo) e anota em `RafonCompanionDB`. Não automatiza nada.
- O WoW só grava o arquivo no `/reload`, no logout ou ao fechar o jogo.
- `server/luaSavedVariables.ts` lê a tabela Lua **sem executar Lua**.
- A pasta do WoW é detectada sozinha (`C:\Program Files (x86)\World of Warcraft\_forever_`) ou definida em `config.pastaWow`.
- **A única escrita na pasta do jogo** é dentro de `Interface\AddOns`, sempre por clique do usuário: `instalarAddon()` (copia `addon/RafonCompanion`) e o gerenciador de addons (`server/addons.ts`, ver abaixo).

## Gerenciador de addons (aba Addons, `server/addons.ts`)
```
Tela Addons ──zip──> POST /api/addons/instalar ──> pasta temporária ──> AddOns\<nome>
                                                     (antes: AddOns\<nome> → AddOns\_backup\<nome>_<data>)
Desativar: AddOns\<nome> → AddOns\_desativados\<nome>     Remover: → AddOns\_backup\<nome>_<data>
```
- **Nunca apaga** arquivo do usuário: substituir, remover e desativar só movem pastas. A única coisa apagada é a pasta temporária do próprio app.
- Zip: `fflate` (puro JS). Recusa caminhos com `..`, absolutos ou de disco (zip slip), zip acima de 50 MB ou que descompacta acima de 300 MB.
- Pasta do addon = nome do `.toc` sem o sufixo de versão (`_Vanilla`, `_Mainline`, `-Classic`, `_Forever`, `_Camelot`...). Se a pasta do zip já serve para o jogo (nome igual ao do `.toc`, com ou sem o sufixo), fica com o nome dela: `QuestieDB/QuestieDB_Forever.toc` continua `QuestieDB`, porque o Questie procura o QuestieDB por esse nome. `.toc` dentro de outro addon (bibliotecas) não vira addon separado.
- Título e versão vêm do `.toc` que o jogo carrega: o que tem a Interface do cliente (ex.: `Questie_Forever.toc`, `Details_Camelot.toc`); senão o sem sufixo.
- Versão do cliente: o que o addon anotou (`diagnostico.tocJogo`/`versaoJogo`) > `## Interface` do RafonCompanion instalado > versão do `Wow.exe` (PowerShell `VersionInfo`, sem abrir o jogo).
- "WoW aberto" = só a lista de programas do Windows (`tasklist`). Não toca no jogo.
- O RafonCompanion aparece na lista, mas não pode ser removido/desativado/substituído por lá (é da seção "Ligação com o jogo").
- **Preços do leilão (Fase 2, `server/auctionator.ts`, só leitura):** lê `WTF\Account\<conta>\SavedVariables\Auctionator.lua`. O arquivo é lido como `latin1` (1 letra = 1 byte) porque, depois do /reload, o Auctionator guarda cada reino em partes compactadas em **CBOR** (`C_EncodingUtil.SerializeCBOR`); o app tem um leitor de CBOR próprio. Chave do item = id (`"2589"`); `m` = menor preço visto; `h` = preço por dia (dias desde 01/01/2020, hora local). Hora da varredura: `AUCTIONATOR_SAVEDVARS.TimeOfLastReplicateScan`/`GetAllScan`/`BrowseScan`. Escolhe o reino que termina em "Alliance". Só relê quando o arquivo muda (cache pela data).
- Regra "Vale leiloar?" em `shared/leilao.ts`: leilão − 5% − depósito > vendedor (o monte inteiro num leilão). **Depósito ⚠️ estimado** (15% do vendedor, mínimo 1 prata, da Warcraft Wiki marcada como desatualizada): não confirmado no WoW Forever.
- O botão **Procurar** (só no app desktop) usa `dialog.showOpenDialog` pelo IPC `desktop:escolher-pasta`; quem valida a pasta é o servidor (`PATCH /api/config`), que aceita também a pasta "World of Warcraft" (usa a `_forever_` de dentro) e cria `Interface\AddOns` se faltar.
- Com `magiasConhecidas`, o alerta do treinador compara magia por magia (spellId), sem depender do nível.
- **Personagem do jogo (app 0.8.13):** um app que **nunca sincronizou** (`personagem.jogo` vazio, ex.: recém-instalado no PC do amigo) começa com o "Rafon Bruxo" padrão. Na 1ª sincronização com outro personagem, `adotarPersonagemDoJogo` (`server/jogo.ts`) copia do addon nome, classe (`WARLOCK` → Bruxo), raça (→ cidade) e facção, tira a quest "em andamento" do perfil padrão e anota no histórico. Quem já sincronizou com o próprio personagem nunca é trocado ("Rafon" no jogo conta como o mesmo "Rafon Bruxo" do app). Se o app sincronizou com outro personagem sem trocar o nome (app 0.8.12 do amigo), troca na próxima sincronização. Sem mudança no formato do progresso.
- **Vários personagens (app 0.8.23, arquivo v4, addon 1.48):** cada personagem do jogo tem o próprio perfil em `personagens`. A sincronização usa a foto **mais nova** do arquivo do addon (quem está jogando agora) e acha o perfil dela em `perfilDoJogo` (`server/jogo.ts`): pelo `idJogo` (GUID do addon 1.48+) ou, sem ele, por nome + classe + raça (dois "Rafon" de classes diferentes nunca se misturam). Não achou: cria um perfil novo (`Nome (Classe)`). Um perfil que já leu o jogo nunca é adotado por outro personagem. Quando o personagem no jogo muda, o app troca o `personagemAtivo` sozinho; o Rafa também troca pelo seletor no topo (`POST /api/personagem-ativo`).
- **Coach por classe:** o treinador vem de `magiasDaClasse` (`src/logica/coach.ts`): Sacerdote usa `sacerdote-magias.json`, Bruxo usa `bruxo-magias.json` (`DadosCoach.magiasBruxo`), outra classe fica sem. Build, "esse item serve?", equipamento das recompensas, checklist de grupo e as dicas "só tecido"/"combo de Sombra" são só de Sacerdote (`ehSacerdote` em `src/logica/quests.ts`). Em outra classe somem, a tela Coach mostra o cartão "Coach de <classe>", o filtro "Dão equipamento" some do mapa ("Da minha classe" vale para qualquer classe) e as recompensas ficam neutras (sem ✅). As quests de classe já eram filtradas por `questServe`.
- **Atualização pelo GitHub (`electron/atualizacao.ts`):** ao abrir, a tela pede `desktop:verificar-atualizacao` e o processo principal consulta `api.github.com/repos/r4f0n/rafon-companion/releases/latest` (sem internet, ignora; o outro acesso que o app faz sozinho são os ícones da tela Equipamento). Versão maior → cartão **🚀 Nova versão** no menu lateral (`NovaVersao`). O botão pede `desktop:atualizar`: o principal busca a versão de novo (endereços fixos, nada vem da tela), baixa `Rafon-Companion-Instalador-<versão>.exe` só de `github.com/r4f0n/rafon-companion/releases/download/`, confere o **SHA-256** com o `digest` que o GitHub informa, abre o instalador e fecha o app. Sem `digest`, com nome estranho ou pre-release: não atualiza. **Para lançar:** subir a versão, `npm run build:desktop` e `gh release create v<versão> release/Rafon-Companion-Instalador-<versão>.exe --repo r4f0n/rafon-companion --title "Rafon Companion <versão>" --notes "..."` (GitHub CLI logado como r4f0n).
- O cliente é o 1.60.1, e o `.toc` usa `## Interface: 16001` (dedução pelo padrão de versão). Se aparecer "desatualizado", marque "Carregar addons desatualizados".

- **Tela Equipamento (app 0.8.15, addon 1.44):** `src/logica/equipamento.ts` dá a nota de 0 a 100 de cada peça e a nota geral com a **mesma régua do bonequinho do addon** (`RC.notaItem`/`RC.notaEquipamento`). Com o addon 1.44 a nota já vem pronta em `PecaEquipada.nota`; sem ela, `notaPeca` faz a mesma conta. A análise (`analisarEquipamento`) aponta "Troque primeiro", lugares vazios, peça 10+ níveis abaixo, Força/Agilidade em Sacerdote/Bruxo, armadura que não é tecido e durabilidade gasta. Os ícones vêm de `GET /api/icone-item/:id` (`server/icones.ts`): o servidor busca o nome do ícone no tooltip do Wowhead Classic e a imagem no CDN do Wowhead **uma vez por item** e guarda em `%APPDATA%\RafonCompanion\icones\`; sem internet a tela usa emoji. Sem mudança no formato do progresso (campos novos opcionais).
- **Aba Compras (app 0.8.18):** `data/meta/consumiveis.json` vai junto em `DadosJogo.consumiveis`; `src/logica/compras.ts` cruza com a bolsa que o addon já anota (`InfoJogo.bolsas.itens`, sem mudança no addon) e com as profissões (Primeiros Socorros). Os preços vêm de `GET /api/compras/precos` (`precosDeCompras` em `server/auctionator.ts`, a mesma leitura do Auctionator da tela Personagem). A bolsa só muda no app depois de `/reload` ou ao sair do jogo. Sem mudança no formato do progresso.

## Pastas
| Pasta | Responsabilidade |
|---|---|
| `shared/types.ts` | Todos os tipos: `Quest`, `Zona`, `Cadeia`, `TabelaXp`, `Personagem`, `EstadoSalvo` |
| `shared/xp.ts` | Regra de XP: somar e subtrair XP, subir e descer de nível |
| `shared/rota.ts` | Rota principal: principais + pré-requisitos delas, numeradas (mapa, próximo passo e addon) |
| `server/index.ts` | Rotas da API, proteção de Host, servir `dist/`, abrir o navegador |
| `server/dados.ts` | Junta `mundo.json` + `cadeias-*.json` + `quests/*.json` + `xp-cata.json` |
| `server/armazenamento.ts` | Progresso: escrita atômica, backup diário (guarda 14) e migrações |
| `server/linhaDoTempo.ts` | Linha do Tempo: foto do dia, sessões acumuladas, acontecimentos sem duplicar, cópias antigas |
| `shared/dias.ts` | Datas no horário do PC (dia, semana, mês) |
| `src/logica/linhaDoTempo.ts` | Cartões do dia, resumo por semana/mês, nota de força, evolução até o 60, comparação |
| `src/store.ts` | Estado das telas (Zustand) e ações que chamam a API |
| `src/logica/quests.ts` | Próximo passo, status, cor de nível, quest serve para a classe/raça |
| `src/logica/layoutMapa.ts` | Monta os nós e as ligações do mapa (Região → Zona → Cadeia → Quest) |
| `src/mapa/` | Tela do mapa, nós e cartão da quest aberta |
| `src/telas/` | Personagem, Config, telas "em breve" |
| `src/componentes/` | Barra do personagem, avisos (toasts), modal de motivo |
| `scripts/` | `validar-dados.ts` e `conferir-wowhead.ts` |

## Fluxos principais

### Marcar uma quest como concluída
1. O usuário abre a quest no mapa e clica ✅.
2. `store.mudarStatus` faz `PUT /api/personagens/:id/quests/:questId`.
3. O servidor soma o XP da quest (`aplicarXp`), sobe de nível se passar do limite, registra no histórico e grava em disco.
4. As telas recebem o personagem atualizado. O próximo passo é recalculado, e aparecem confete e som (opcionais).
5. Desmarcar uma quest concluída subtrai o XP.

### Próximo passo (`proximoPasso`)
1. Primeiro, quests **em andamento**.
2. Depois, quests liberadas (todos os pré-requisitos concluídos ou pulados). Pré-requisitos fora do trecho atual contam como feitos.
3. A ordem:
   - as que continuam uma cadeia e estão no nível certo;
   - depois a faixa de nível: no nível (de −3 a +), depois verdes, depois as que ainda não pode pegar, depois as cinzas;
   - depois a zona onde o personagem está (vem do addon), a rota principal (`shared/rota.ts`: principais + pré-requisitos delas), a ordem da zona, o passo da rota e o campo `ordem`.
4. A tela **Hoje** (`metaDoDia`) repete o próximo passo como se fosse concluindo cada quest, até subir 1 nível.

### "Já fiz todas as anteriores"
`POST .../concluir-anteriores` marca todos os pré-requisitos (recursivo) como concluídos **sem somar XP**. Serve para alinhar o app com o jogo de uma vez.

### Linha do Tempo (desde a versão 3 do arquivo)
Cada personagem tem `linhaDoTempo` em `progresso.json`:
- **`fotos[AAAA-MM-DD]`**: o último estado lido naquele dia (nível, XP, XP máx., ouro, quests do mapa, magias, talentos, equipamento, reputações, ficha). Dia = horário do PC. A foto mais nova do dia substitui a anterior.
- **`sessoes`**: todas as sessões já lidas. O addon só guarda as 30 últimas, o app guarda todas (chave = início). Desde o addon 1.41 cada sessão traz `ouro` (moedas ganhas, em cobre); a tela Personagem mostra Moedas e Moedas/h ("—" nas sessões antigas). O `/reload` não abre sessão nova. Desde o 1.42 a sessão também traz `xpHoraCaca` (coluna "XP/h caçando") e `jogo.contador` guarda a última leitura do Contador de XP (card na tela Personagem).
- **`eventos`**: acontecimentos com horário vindos do addon 1.24+ (nível, quest, peça, morte, zona nova), com uma `chave` única (`tipo|horário|ref`). Ler o mesmo arquivo de novo não duplica.
- Quem grava: `sincronizarComJogo` (a cada leitura do jogo). A migração v2 → v3 cria a foto de agora. Ao abrir, `importarCopiasAntigas` aproveita `backups/progresso-*.json` como fotos dos dias passados (uma vez só; as cópias não são mexidas).
- O cartão de cada dia sai da diferença entre a foto do dia e a anterior, mais os acontecimentos e as sessões que terminaram nele.
- **Nota de força** = Int + Esp + Dano mágico + 0,6 × Vig + 0,02 × Armadura (pesos da nota das peças do addon). Só existe com a ficha (addon 1.24+).
- **Evolução até o 60** = (nível − 1 + XP ÷ XP máx.) ÷ 59. Sem XP máx. (fotos antigas) conta só os níveis e mostra ⚠️. A tabela de XP do app (Cataclysm, não conferida) não é usada.

### Layout do mapa
- Zonas empilhadas de cima para baixo, na ordem de `mundo.json`.
- Dentro da zona, cada cadeia é uma faixa horizontal: a principal primeiro, depois a ordem da 1ª quest.
- A coluna de cada quest é a profundidade dos pré-requisitos dentro da cadeia. Quests soltas seguem a `ordem`.
- O cartão aberto fica por cima (posição absoluta, zIndex 1000) e não empurra os outros nós.
- O quadradinho tem tamanho fixo (`NODE_W` × `NODE_H` em `layoutMapa.ts`).
- Linhas **entre zonas** (tracejadas) só aparecem quando uma das pontas está aberta ou é o próximo passo, para não poluir o mapa.

## Decisões técnicas
| Decisão | Por quê |
|---|---|
| JSON em vez de SQLite | O SQLite no Windows exige compilador e rebuild no Electron. Com JSON, escrita atômica e backup bastam para 1 usuário |
| Fastify só em 127.0.0.1 + checagem de Host | Nada exposto na rede. Bloqueia ataque de DNS rebinding |
| Electron em vez de Tauri | O Tauri exige Rust instalado. O Electron reaproveita o servidor Node no próprio processo |
| HUD como 2ª janela carregando `/#hud` | Reaproveita telas, loja e API, sem duplicar código |
| Fontes empacotadas (`@fontsource`) | Funciona offline |
| Dados do Wowhead **Classic** | O servidor tem conteúdo Classic (ver CLAUDE.md) |

## Integrações externas
- **Supabase (opcional, Nuvem e dupla):** `server/nuvem.ts` manda uma cópia do progresso depois de cada gravação (`quandoSalvar` em `armazenamento.ts`, espera 8 s) e lê o progresso de quem está na dupla. Endereço em `%APPDATA%\RafonCompanion\nuvem.json` e login em `nuvem-sessao.json` (fora do `progresso.json` e dos backups). Escrita só por funções `security definer` com `auth.uid()`; leitura por RLS (você + colegas de dupla). SQL em `supabase/`.
- Sem projeto ligado, o app funciona offline como sempre.
- `scripts/conferir-wowhead.ts` consulta `nether.wowhead.com` (API pública de tooltip) só quando é rodado manualmente.
