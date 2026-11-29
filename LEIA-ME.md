# Rafon Companion 🧙✨

Seu guia de evolução no WoW: um mapa mental das quests que mostra o próximo passo e guarda o seu progresso. Roda só no seu computador e **não mexe no jogo**.

## Primeira vez (só uma vez)
1. Abra o **PowerShell** dentro desta pasta. No Explorador de Arquivos, clique na barra de endereço, digite `powershell` e aperte Enter.
2. Rode:
   ```powershell
   npm install
   ```
   Espere terminar (uns 2 minutos).

## Para abrir o app
```powershell
npm start
```
- O navegador abre sozinho em **http://127.0.0.1:4747**.
- Deixe a janela preta do PowerShell aberta enquanto usa o app. Para fechar, clique nela e aperte **Ctrl+C**.
- Se o app já foi aberto antes e você não mudou nada, `npm run abrir` é mais rápido.

> Na Fase 3 isso vira um ícone na Área de Trabalho, sem precisar de PowerShell.

## Como usar
- **🧭 Próximo passo** (botão embaixo): leva você direto à quest que deve fazer agora.
- **Clique numa quest** para abrir o resumo:
  - 🎯 objetivo;
  - 📍 onde pegar e onde entregar;
  - ⚔️ o que fazer;
  - 🎁 recompensa (e qual item pegar);
  - 💡 dica;
  - ⚠️ cuidado.
- **Marque o status**: ⬜ não iniciada · 🟡 em andamento · ✅ concluída · ⏭️ pulada (pede o motivo).
- **"Já fiz todas as anteriores"**: marca de uma vez tudo que vem antes, para alinhar com o jogo.
- **Barra de XP** (topo): clique para corrigir o nível e o XP de acordo com o jogo.
- **Filtros**: do meu nível, só importantes, dão equipamento, de Sacerdote, mostrar feitas.
- **⚠️ em uma quest**: algum dado não foi confirmado. Confira no jogo.

## Onde ficam meus dados
- **Progresso:** `%APPDATA%\RafonCompanion\progresso.json`
- **Backups:** `%APPDATA%\RafonCompanion\backups\` (1 por dia, guarda 14)

Atualizar o app nunca apaga o seu progresso.

## Deu problema?
- **"npm não é reconhecido"**: instale o Node.js em https://nodejs.org (versão LTS).
- **"porta em uso"**: o app já está aberto. O comando só abre o navegador nele.
- **Tela "Não consegui abrir seus dados"**: a janela do PowerShell foi fechada. Rode `npm run abrir` de novo.
