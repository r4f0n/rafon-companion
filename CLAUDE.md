# Bússola de Azeroth (antigo Rafon Companion)

**Nome:** desde 13/12/2026 o app se chama **Bússola de Azeroth** em tudo que aparece. Os nomes internos continuam `RafonCompanion` / `rafon-companion` (pasta e SavedVariables do addon, `%APPDATA%\RafonCompanion`, `appId`, nome do instalador). Não troque esses: perderia dados e a atualização automática do amigo.

Guia de evolução no World of Warcraft para o personagem **Rafon Bruxo** (Gnomo Sacerdote, Aliança), no servidor **WoW Forever**. Tem um mapa mental interativo das quests e um coach que evita erros de iniciante. Roda no PC do Rafa (Windows), em `http://127.0.0.1:4747`, e funciona offline. Opcional: **Nuvem e dupla** (Supabase) manda uma cópia do progresso para jogar com o amigo.

**Versão do jogo:** o conteúdo de quests é o **Classic**. A prova é que "Cerveja Tremeluz" (Shimmer Stout, q413) existe no servidor, e ela foi removida no Cataclysm. O servidor permite Sacerdote gnomo, o que não existe no Classic original. Todos os dados vêm do Wowhead **Classic**. **Exceção: coordenadas em Ventobravo** vêm do Wowhead **Forever** (`/forever/`), porque o mapa da cidade no servidor é diferente (veja `docs/DADOS.md`).

## Stack
- Node 20+ (o PC tem o 24) + TypeScript 6
- Telas: React 19 + Vite 8 + Tailwind 4 + Framer Motion + React Flow (`@xyflow/react` 13) + Zustand
- Servidor local: Fastify 5, preso em 127.0.0.1
- Dados do jogo: JSON versionado em `data/`. Progresso do usuário: JSON em `%APPDATA%\RafonCompanion\`
- Desktop: Electron 45 (`electron/`), que liga o mesmo servidor no processo principal. Instalador NSIS via electron-builder

## Comandos
| Comando | O que faz |
|---|---|
| `npm install` | Instala as dependências (1ª vez) |
| `npm start` | Valida os dados, faz o build e abre o app no navegador |
| `npm run abrir` | Abre sem refazer o build |
| `npm run dev` | Desenvolvimento: servidor (4747) + telas com hot reload (4748) |
| `npm run desktop` | Build + abre o app desktop (Electron) sem instalar |
| `npm run build:desktop` | Gera o instalador em `release/Rafon-Companion-Instalador-<versão>.exe` |
| `npm run icones` | Gera `build/icon.png` e `build/tray*.png` a partir de `public/icone.svg` |
| `npm run check` | Tipos + lint + validação dos dados + testes do addon, da Linha do Tempo, do gerenciador de addons, dos preços do leilão e do app do amigo (classe e atualização) |
| `npm run validar:dados` | Confere os JSON de quests (erros param o build) |
| `npm run conferir:wowhead [-- zona ...]` | Confirma nome, objetivo e NPCs em PT-BR de cada quest no Wowhead Classic |
| `npm run achar -- "Nome da quest"` | Acha a quest no Wowhead (PT ou EN) e diz se já está no mapa |
| `npm run servicos:buscar` | Refaz `data/meta/servicos-cidades.json` (NPCs de serviço das cidades) no Wowhead Classic (Ventobravo: seção Forever) |

**Fluxo combinado:** o Rafa manda print das quests que não aparecem no mapa. Use `npm run achar` para identificá-las e encaixe no JSON da zona, seguindo `docs/DADOS.md`.

## Pastas
```
shared/   tipos e regra de XP (usados pelo servidor e pelas telas)
server/   servidor local (index.ts monta; cli.ts liga pelo navegador)
electron/ app desktop: janela, bandeja, atalho, HUD, notificações (main.ts + preload.ts)
addon/    addon do WoW "RafonCompanion" (Lua): só anota dados; o app lê o SavedVariables
src/      telas React (mapa, personagem, addons, config)
data/     quests/*.json (uma zona por arquivo) e meta/ (zonas, cadeias, XP)
scripts/  validar e conferir os dados
docs/     documentação detalhada
supabase/ SQL da Nuvem e dupla (colar no SQL Editor, parte 1 → 2 → 3)
```

## Regras obrigatórias
- **Protocolo 7R:** listar as ações → pedir OK → só então executar.
- **Nunca inventar dado de jogo.** O que não foi confirmado fica com `verificado: false` e `naoVerificado: [...]`, e aparece com ⚠️ na tela.
- **Nunca interagir com o cliente do jogo.** Nada de ler memória, injetar código, automatizar ações ou usar bots.
  - O addon (aprovado pelo Rafa em 28/11/2026) só observa, com APIs oficiais.
  - O app só **lê** o SavedVariables.
  - A única escrita na pasta do WoW é dentro de `Interface\AddOns`, quando o Rafa clica: instalar ou atualizar o nosso addon e a aba **Addons** (instalar .zip, desativar, reativar, remover). Nunca apaga: substituir ou remover move a pasta para `AddOns\_backup`. A pasta WTF é só leitura.
  - Exceções aprovadas: `/rafon barra` arruma a barra de ações e `/rafon macros` (06/12/2026) cria macros e põe nas barras 4, 5 e 7 e `/rafon consumiveis` (10/12/2026) põe poções, elixires e pergaminhos na barra 6, sempre quando o Rafa digita (fora de combate, com cópia e `desfazer`). Nada além disso mexe no jogo.
  - `/rafon visual` só **lê** o layout do Modo de Edição e mostra o texto de um layout novo; quem importa e aplica é o Rafa, no próprio jogo.
  - Mudou o addon? Suba `## Version` no `.toc` e `VERSAO` no `.lua`.
- **Nunca perder progresso.** Mudou o formato de `EstadoSalvo`? Suba `VERSAO_ESTADO` e crie a migração em `server/armazenamento.ts`.
- Não inventar regra de negócio: na dúvida, perguntar ao Rafa.
- Sem refatoração desnecessária. Padrões simples e comprovados.
- Textos da interface sempre em PT-BR simples. Nome em inglês entre parênteses só quando ajudar a pesquisar.
- Servidor só em 127.0.0.1, com checagem do cabeçalho Host.
- Nuvem (Supabase): projeto **só do jogo**, nunca o da loja. O arquivo local é o principal; a nuvem só recebe cópia. SQL idempotente em `supabase/`, RLS em tudo, escrita só por função `security definer`.
- Electron sempre com `contextIsolation`, `sandbox` e sem `nodeIntegration`. A ponte com as telas é só `window.rafonDesktop` (preload), e o IPC confere a origem.
- Testar o desktop sem tocar no app do usuário: `npx electron . --porta=4750 --pasta-dados=.teste-dados`.

## Convenções
- Código e nomes em português (`questAberta`, `mudarStatus`, `TelaMapa`).
- Ids de quest: `"q" + id do Wowhead Classic`. Ids de zona e cadeia em kebab-case (`dun-morogh-cervejaria`).
- Componentes em `src/`: um por arquivo, nome em PascalCase.

## Índice dos docs (leia antes de mexer)
- Antes de mexer em arquitetura, servidor ou fluxo → `docs/ARCHITECTURE.md`
- Antes de adicionar ou corrigir quests, zonas ou XP → `docs/DADOS.md`
- Antes de mexer em rotas do servidor → `docs/API.md`
- Antes de mexer no addon do WoW (`addon/`) → `docs/ADDON.md` (rode `npm run addon:testar`)
- Antes de criar ou mudar tela → `docs/DESIGN_SYSTEM.md` e `docs/COMPONENTS.md`
- Plano de fases e o que falta → `docs/ROADMAP.md`

**Mudou algo? Atualize o doc correspondente no mesmo trabalho.**
