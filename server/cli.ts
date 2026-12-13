// Liga o servidor e abre no navegador (npm start / npm run abrir / npm run dev).
import { exec } from 'node:child_process';
import { iniciarServidor, resumoDados, temTelas, URL_APP } from './index';

const ABRIR_NAVEGADOR = !process.argv.includes('--sem-abrir');

function abrirNoNavegador() {
  if (!ABRIR_NAVEGADOR || !temTelas()) return;
  const comando = process.platform === 'win32' ? `start "" "${URL_APP}"` : `xdg-open "${URL_APP}"`;
  exec(comando);
}

iniciarServidor()
  .then(({ jaAberto }) => {
    if (jaAberto) {
      console.log(`\n  A Bússola de Azeroth já está aberta em ${URL_APP}. Abrindo no navegador...\n`);
      abrirNoNavegador();
      process.exit(0);
    }
    const r = resumoDados();
    console.log(`\n  Bússola de Azeroth rodando em ${URL_APP}`);
    console.log(`  Progresso salvo em ${r.pasta}`);
    console.log(`  ${r.quests} quests carregadas. Para fechar: Ctrl+C\n`);
    abrirNoNavegador();
  })
  .catch((erro: Error) => {
    console.error(`\n  Não consegui ligar o servidor: ${erro.message}\n`);
    process.exit(1);
  });
