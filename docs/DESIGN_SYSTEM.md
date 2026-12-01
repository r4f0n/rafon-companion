# Design System

Tema dark fantasy da **Aliança**: azul profundo + dourado, com textura sutil de pedra. Os tokens ficam em `src/index.css` (`@theme` do Tailwind 4).

## Cores
| Token | Hex | Uso |
|---|---|---|
| `noite-950` | #060a14 | Fundo da página |
| `noite-900` / `850` / `800` | #0a1122 / #0d1530 / #111b38 | Painéis, menus |
| `noite-700` / `600` / `500` | #1a2749 / #263661 / #3a4c7d | Hover, bordas, item ativo |
| `ouro-200` → `600` | #f8e7b0 → #9c7a26 | Títulos, destaques, botão principal (`ouro-500`) |
| `alianca-300` → `600` | #8fb3ff → #2b55ae | Links, XP, chips de navegação |
| `texto` / `texto-suave` | #e6e9f2 / #a8b0c6 | Texto normal / secundário |
| `st-andamento` | #f2b84b | 🟡 em andamento, ⚠️ não verificado |
| `st-concluida` | #4fbf86 | ✅ concluída |
| `st-pulada` | #8b93a7 | ⏭️ pulada |
| `st-perigo` | #ef6b6b | Erros |

**Cores das cadeias** (`layoutMapa.ts → corDaCadeia`):
- principal: dourado #e3bd5c
- Sacerdote: branco #e9edf5
- secundárias: rotação de 8 cores

**Quadradinho da quest** (`nos.tsx → NoQuest`):
- **feita:** fundo e borda verdes, ✅ e nome em `st-concluida`;
- **rota principal a fazer:** fundo e borda dourados com brilho e selo `Rota N`;
- **secundária ou pulada:** apagada (`opacity-45`), volta ao normal ao passar o mouse;
- aberta ou próximo passo: sempre visível.
- chip **💪 N/10** = dificuldade para o seu nível (`dificuldade`/`infoDificuldade`): verde 1–2, verde-amarelo 3–4, amarelo 5–6, laranja 7–8, vermelho 9–10.

**Cor do nível** (`corDoNivel`), igual ao jogo: vermelho ≥ +5, laranja ≥ +3, amarelo −2 a +2, verde −5 a −3, cinza abaixo disso.

**Gráficos** (`GraficoLinha.tsx`):
- uma série: dourado `#e3bd5c`;
- várias séries, sempre nesta ordem: azul `#3987e5`, laranja `#d95926`, verde-água `#199e70`. Conferidas no validador de daltonismo contra o fundo `noite-850` (todas passam);
- linha de 2px, ponto de 8px com anel do fundo, grade `noite-700`, rótulos `texto-suave`. Nunca dois eixos Y: medidas diferentes viram gráficos separados;
- texto nunca na cor da série; com 2+ séries, legenda + nome na ponta da linha;
- subiu = ▲ `st-concluida`, caiu = ▼ `st-perigo` (sempre com a seta, nunca só a cor).

## Tipografia
- Títulos: **Cinzel** (`font-titulo`), 500/700
- Corpo: **Inter Variable** (`font-corpo`)
- Tamanho ajustável: `:root[data-fonte=normal|grande|enorme]` = 16/18/20px. Tudo em `rem`

## Classes utilitárias próprias
- `.moldura`: painel com gradiente escuro, borda dourada e sombra
- `.texto-ouro`: texto com gradiente dourado
- `.brilho-atual`: brilho pulsante dourado (próximo passo). Desliga com `prefers-reduced-motion`

## Ícones
Emojis, sem biblioteca:
- tipos: ⚔️ 📦 🗣️ 🧭 🏰 🛠️
- status: ⬜ 🟡 ✅ ⏭️
- seções do cartão: 🎯 📍 ⚔️ 🎁 💡 ⚠️ 🔗

## Padrões
- **Raios:** botões `rounded-lg`, cartões `rounded-2xl`, blocos de zona `rounded-3xl`.
- **Botão principal:** `bg-ouro-500 text-noite-950 font-bold hover:bg-ouro-400`.
- **Chips de filtro:** `rounded-full`. Quando ativo, `border-ouro-400 bg-ouro-500/20`.
- **Estados:**
  - carregando: spinner dourado + "Abrindo o mapa…";
  - erro: cartão com "Tentar de novo";
  - vazio: cartão com 🗺️ e a dica;
  - sucesso: toast verde.
- **Animação:** Framer Motion de 150 a 200 ms. Confete só ao concluir, e nada disso com `prefers-reduced-motion`.
- **Acessibilidade:**
  - `aria-pressed` nos toggles e `aria-live` nos avisos;
  - foco visível dourado;
  - contraste alto no fundo escuro.
