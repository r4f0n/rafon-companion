# Bússola de Azeroth 🧭✨

Seu guia de evolução no WoW: um mapa mental das quests, um coach que avisa o que fazer e o progresso guardado no seu computador. Roda só no seu PC e **não mexe no jogo**.

## Instalar o app (ícone na Área de Trabalho)

### Gerar o instalador (sempre que houver atualização)
1. Abra o **PowerShell** dentro desta pasta. No Explorador de Arquivos, clique na barra de endereço, digite `powershell` e aperte Enter.
2. Na primeira vez, rode:
   ```powershell
   npm install
   ```
3. Depois rode:
   ```powershell
   npm run build:desktop
   ```
   Leva uns 2 minutos. O instalador aparece em `release\Rafon-Companion-Instalador-<versão>.exe`.

### Instalar
1. Dê dois cliques no instalador. Ele instala sozinho e já abre o app.
2. Na primeira vez, o Windows pode mostrar **"O Windows protegeu o computador"**. Isso acontece porque o app não tem assinatura paga. Clique em **Mais informações → Executar assim mesmo**.
3. Ficam um ícone na **Área de Trabalho** e outro no **Menu Iniciar**.

Para atualizar, gere o instalador de novo e instale por cima. **Seu progresso não se perde**, porque fica guardado fora do app.

## Usando o app
- **Fechar (X):** o app continua rodando no ícone 🛡️ perto do relógio. Clique nele para abrir de novo.
- **Botão direito no ícone perto do relógio:** abre o menu com Abrir, 🧭 Próximo passo, Modo HUD, ⏸️ Pausar lembretes, Iniciar com o Windows e Sair.
- **Ctrl+Alt+R** (em qualquer lugar, até dentro do jogo): mostra ou esconde o app. Com o HUD aberto, mostra ou esconde o HUD.
- **🗣️ Tradutor:** no menu da esquerda, liga e desliga o Tradutor de Call (bolinha verde = ligado). Ele abre numa janela própria por cima do jogo e fecha junto quando você fecha o app. Só aparece no PC que tem o tradutor instalado.
- **🗔 Modo HUD:** uma janelinha sempre por cima do jogo, com a próxima quest, o XP e o aviso mais importante. Dá para arrastar pela barra de cima.
  - Para o HUD aparecer por cima do jogo, deixe o WoW em **Modo de exibição: Janela (tela cheia)**. Em "Tela cheia" exclusiva o Windows esconde tudo.
- **Notificações:** quando aparece um alerta 🔴 novo, como magias novas ao subir de nível, o Windows mostra um aviso discreto.
- **Iniciar com o Windows:** ligue em ⚙️ Config ou no menu do ícone perto do relógio. O app abre escondido perto do relógio.

## 🎮 Ligação com o jogo (addon)
O app pode marcar tudo sozinho com o addon **Bússola de Azeroth**: quests, nível, XP, talentos, magias, Pedra de Regresso e pontos de voo. O addon só anota informações. Ele não joga por você nem lê a memória do jogo.
1. No app, vá em ⚙️ **Config → Ligação com o jogo** e clique em **Instalar addon no WoW**.
2. No WoW, na tela de personagens, clique em **AddOns** e confira se "Bússola de Azeroth" está ligado.
   - Se aparecer "desatualizado", marque **Carregar addons desatualizados**.
3. Jogando, digite **/reload** sempre que quiser atualizar o app. Sair do jogo também atualiza.
   - **/rafon** mostra um resumo no chat.
   - **/played** salva o tempo jogado.
4. Os pontos de voo são anotados quando você abre o mapa de voo no mestre de grifos.

## Telas
- **🗺️ Mapa:** as quests por zona.
  - Clique numa quest para ver 🎯 📍 ⚔️ 🎁 💡 ⚠️.
  - Marque o status com A fazer · Fazendo · Feita · Pular.
  - **"Já fiz todas as anteriores"** marca de uma vez tudo que vem antes.
  - O painel **🦉 Coach** fica ao lado.
- **📅 Hoje:** a meta do dia, com as quests até subir de nível.
- **🦉 Coach:** treinador, talentos (build Varinha + Defesa), Pedra de Regresso, voos, "esse item serve?", profissões, ouro e checklist de guild.
- **🧙 Personagem:** progresso por zona, tempo jogado, 🏆 conquistas e linha do tempo.
- **📜 Diário:** anote o que aprendeu ou o que deu errado.
- **Barra de XP** (topo): clique para acertar nível e XP de acordo com o jogo.
- **⚠️** em algum dado: não foi confirmado. Confira no jogo.

## Sem instalar (pelo navegador)
```powershell
npm start
```
O app abre em **http://127.0.0.1:4747**. Deixe a janela do PowerShell aberta e use **Ctrl+C** para fechar. Se nada mudou no código, `npm run abrir` é mais rápido.

## Onde ficam meus dados
- **Progresso:** `%APPDATA%\RafonCompanion\progresso.json`
- **Backups:** `%APPDATA%\RafonCompanion\backups\` (1 por dia, guarda 14)

O app instalado e a versão de navegador usam os mesmos dados.

## Deu problema?
- **"npm não é reconhecido":** instale o Node.js em https://nodejs.org (versão LTS).
- **O app abriu mas o mapa não carrega:** feche pelo menu do ícone perto do relógio (**Sair**) e abra de novo.
- **Ctrl+Alt+R não funciona:** outro programa já usa esse atalho. Use o ícone perto do relógio.
- **"A porta 4747 está sendo usada por outro programa":** feche a versão de navegador (Ctrl+C no PowerShell) e abra o app de novo.
