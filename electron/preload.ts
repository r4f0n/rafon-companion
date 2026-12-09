// Ponte mínima e segura entre as telas e o app desktop (contextIsolation + sandbox).
import { contextBridge, ipcRenderer } from 'electron';

function escutar(canal: string, cb: () => void) {
  const f = () => cb();
  ipcRenderer.on(canal, f);
  return () => {
    ipcRenderer.removeListener(canal, f);
  };
}

contextBridge.exposeInMainWorld('rafonDesktop', {
  info: () => ipcRenderer.invoke('desktop:info'),
  definirIniciarComWindows: (ligar: boolean) => ipcRenderer.invoke('desktop:iniciar-com-windows', ligar === true),
  alternarHud: () => ipcRenderer.invoke('desktop:hud'),
  abrirPrincipal: () => ipcRenderer.invoke('desktop:abrir-principal'),
  escolherPasta: (inicial?: string) => ipcRenderer.invoke('desktop:escolher-pasta', typeof inicial === 'string' ? inicial : ''),
  notificar: (titulo: string, corpo: string) => ipcRenderer.invoke('desktop:notificar', { titulo: String(titulo), corpo: String(corpo) }),
  verificarAtualizacao: () => ipcRenderer.invoke('desktop:verificar-atualizacao'),
  atualizar: () => ipcRenderer.invoke('desktop:atualizar'),
  aoPedirProximo: (cb: () => void) => escutar('rafon:proximo', cb),
  aoRecarregar: (cb: () => void) => escutar('rafon:recarregar', cb),
});
