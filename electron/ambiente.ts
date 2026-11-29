// Precisa rodar ANTES do servidor ser importado: diz onde estão data/ e dist/.
import path from 'node:path';
import { app } from 'electron';

if (!process.env.RAFON_RAIZ) {
  process.env.RAFON_RAIZ = app.isPackaged ? path.join(process.resourcesPath, 'app') : app.getAppPath();
}
