// App desktop da Bússola de Azeroth (Electron).
// - Liga o servidor local (ou reaproveita um que já esteja aberto)
// - Janela própria sem barra de navegador, fecha para a bandeja
// - Bandeja: Abrir, Próximo passo, Modo HUD, Pausar lembretes, Iniciar com o Windows, Sair
// - Atalho global Ctrl+Alt+R, notificações do Windows, modo HUD sempre no topo
// Nunca interage com o cliente do jogo.
import './ambiente';
import path from 'node:path';
import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  screen,
  shell,
  Tray,
  type IpcMainInvokeEvent,
  type WebContents,
} from 'electron';
import { iniciarServidor, pararServidor, URL_APP } from '../server/index';
import { baixarEInstalar, verificarAtualizacao } from './atualizacao';

const ATALHO = 'CommandOrControl+Alt+R';
const PASTA_ICONES = app.isPackaged ? path.join(process.resourcesPath, 'icones') : path.join(app.getAppPath(), 'build');
const iconeApp = () => nativeImage.createFromPath(path.join(PASTA_ICONES, 'icon.png'));
const iniciarOculto = process.argv.includes('--oculto');

let janela: BrowserWindow | null = null;
let hud: BrowserWindow | null = null;
let tray: Tray | null = null;
let saindo = false;
let avisouBandeja = false;
let servidorProprio = false;
let servidorParado = false;

// ---------- Uma instância só ----------
const temTrava = app.requestSingleInstanceLock();
if (!temTrava) {
  app.quit();
} else {
  app.on('second-instance', () => mostrarJanela());
}
app.setAppUserModelId('com.rafon.companion');

// ---------- Segurança: só o próprio app dentro das janelas ----------
function protegerNavegacao(wc: WebContents) {
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url) && !url.startsWith(URL_APP)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => {
    if (!url.startsWith(URL_APP)) {
      e.preventDefault();
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    }
  });
}

const webPreferences = () => ({
  preload: path.join(__dirname, 'preload.cjs'),
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
});

// ---------- Janela principal ----------
function criarJanela() {
  janela = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    show: false,
    backgroundColor: '#060a14',
    title: 'Bússola de Azeroth',
    icon: iconeApp(),
    autoHideMenuBar: true,
    webPreferences: webPreferences(),
  });
  janela.setMenu(null);
  protegerNavegacao(janela.webContents);
  void janela.loadURL(URL_APP);
  janela.once('ready-to-show', () => {
    if (!iniciarOculto) janela?.show();
  });
  janela.on('close', (e) => {
    if (saindo) return;
    e.preventDefault();
    janela?.hide();
    if (!avisouBandeja) {
      avisouBandeja = true;
      notificar('Continuo aqui perto do relógio 🦉', 'Clique no ícone da bandeja ou aperte Ctrl+Alt+R para abrir de novo.');
    }
  });
  janela.on('closed', () => {
    janela = null;
  });
}

function mostrarJanela() {
  if (!janela || janela.isDestroyed()) {
    criarJanela();
    janela?.once('ready-to-show', () => janela?.show());
    return;
  }
  if (janela.isMinimized()) janela.restore();
  janela.show();
  janela.focus();
}

function alternarJanela() {
  if (hud) {
    if (hud.isVisible()) hud.hide();
    else hud.showInactive();
    return;
  }
  if (janela && !janela.isDestroyed() && janela.isVisible() && janela.isFocused()) janela.hide();
  else mostrarJanela();
}

// ---------- Modo HUD (janelinha sempre no topo) ----------
function criarHud() {
  const area = screen.getPrimaryDisplay().workArea;
  const largura = 360;
  const altura = 260;
  hud = new BrowserWindow({
    width: largura,
    height: altura,
    x: area.x + area.width - largura - 16,
    y: area.y + 16,
    minWidth: 300,
    minHeight: 200,
    frame: false,
    resizable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    maximizable: false,
    fullscreenable: false,
    backgroundColor: '#0a1122',
    title: 'Rafon HUD',
    icon: iconeApp(),
    webPreferences: webPreferences(),
  });
  hud.setAlwaysOnTop(true, 'screen-saver');
  hud.setVisibleOnAllWorkspaces(true);
  protegerNavegacao(hud.webContents);
  void hud.loadURL(`${URL_APP}/#hud`);
  hud.on('closed', () => {
    hud = null;
    atualizarMenu();
  });
  atualizarMenu();
}

function alternarHud() {
  if (hud) hud.close();
  else criarHud();
}

// ---------- Notificações ----------
function notificar(titulo: string, corpo: string) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title: titulo.slice(0, 120), body: corpo.slice(0, 300), icon: iconeApp(), silent: false });
  n.on('click', () => mostrarJanela());
  n.show();
}

// ---------- Conversa com o servidor local ----------
async function api<T>(caminho: string, opcoes?: RequestInit): Promise<T> {
  const r = await fetch(`${URL_APP}${caminho}`, {
    ...opcoes,
    headers: opcoes?.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  if (!r.ok) throw new Error(`Falha em ${caminho}`);
  return (await r.json()) as T;
}

function avisarJanelas() {
  for (const w of [janela, hud]) if (w && !w.isDestroyed()) w.webContents.send('rafon:recarregar');
}

async function pausarLembretes() {
  try {
    const estado = await api<{ personagemAtivo: string }>('/api/estado');
    await api(`/api/personagens/${estado.personagemAtivo}/coach`, { method: 'PATCH', body: JSON.stringify({ pausarHoras: 2 }) });
    avisarJanelas();
    notificar('Lembretes pausados ⏸️', 'Volto a avisar daqui a 2 horas.');
  } catch {
    notificar('Bússola de Azeroth', 'Não consegui pausar os lembretes agora.');
  }
}

// ---------- Iniciar com o Windows ----------
function iniciaComWindows(): boolean {
  return app.isPackaged && app.getLoginItemSettings().openAtLogin;
}

async function definirIniciarComWindows(ligar: boolean): Promise<boolean> {
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: ligar, args: ['--oculto'] });
  await api('/api/config', { method: 'PATCH', body: JSON.stringify({ iniciarComWindows: ligar }) }).catch(() => undefined);
  atualizarMenu();
  avisarJanelas();
  return app.isPackaged ? iniciaComWindows() : ligar;
}

// ---------- Bandeja ----------
function atualizarMenu() {
  if (!tray) return;
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Abrir Bússola de Azeroth', click: () => mostrarJanela() },
      {
        label: '🧭 Próximo passo',
        click: () => {
          mostrarJanela();
          const wc = janela?.webContents;
          if (!wc) return;
          if (wc.isLoading()) wc.once('did-finish-load', () => setTimeout(() => wc.send('rafon:proximo'), 800));
          else wc.send('rafon:proximo');
        },
      },
      { label: 'Modo HUD (janelinha no topo)', type: 'checkbox', checked: !!hud, click: () => alternarHud() },
      { label: '⏸️ Pausar lembretes por 2h', click: () => void pausarLembretes() },
      { type: 'separator' },
      {
        label: 'Iniciar com o Windows',
        type: 'checkbox',
        checked: iniciaComWindows(),
        enabled: app.isPackaged,
        click: (item) => void definirIniciarComWindows(item.checked),
      },
      { type: 'separator' },
      {
        label: 'Sair',
        click: () => {
          saindo = true;
          app.quit();
        },
      },
    ]),
  );
}

function criarBandeja() {
  const img = nativeImage.createFromPath(path.join(PASTA_ICONES, 'tray.png'));
  const img2x = path.join(PASTA_ICONES, 'tray@2x.png');
  img.addRepresentation({ scaleFactor: 2, buffer: nativeImage.createFromPath(img2x).toPNG() });
  tray = new Tray(img);
  tray.setToolTip('Bússola de Azeroth (Ctrl+Alt+R)');
  tray.on('click', () => mostrarJanela());
  atualizarMenu();
}

// ---------- IPC (só aceita pedidos das nossas telas) ----------
function deConfianca(e: IpcMainInvokeEvent): boolean {
  return (e.senderFrame?.url ?? '').startsWith(URL_APP);
}

function registrarIpc() {
  ipcMain.handle('desktop:info', (e) => {
    if (!deConfianca(e)) return null;
    return { versao: app.getVersion(), iniciarComWindows: iniciaComWindows(), instalado: app.isPackaged, hud: !!hud, atalho: 'Ctrl+Alt+R' };
  });
  ipcMain.handle('desktop:iniciar-com-windows', (e, ligar: unknown) => {
    if (!deConfianca(e)) return null;
    return definirIniciarComWindows(ligar === true);
  });
  ipcMain.handle('desktop:hud', (e) => {
    if (!deConfianca(e)) return null;
    alternarHud();
    return !!hud;
  });
  ipcMain.handle('desktop:abrir-principal', (e) => {
    if (!deConfianca(e)) return null;
    mostrarJanela();
    return true;
  });
  // Botão "Procurar" da pasta do WoW: só devolve o caminho escolhido; quem valida é o servidor
  ipcMain.handle('desktop:escolher-pasta', async (e, inicial: unknown) => {
    if (!deConfianca(e)) return null;
    const opcoes: Electron.OpenDialogOptions = {
      title: 'Escolha a pasta do WoW (a _forever_ dentro de World of Warcraft)',
      properties: ['openDirectory'],
      defaultPath: typeof inicial === 'string' && inicial ? inicial : undefined,
    };
    const r = janela ? await dialog.showOpenDialog(janela, opcoes) : await dialog.showOpenDialog(opcoes);
    return r.canceled ? null : (r.filePaths[0] ?? null);
  });
  // Atualização pelo GitHub: a tela só pergunta e pede; endereços e conferência ficam aqui
  ipcMain.handle('desktop:verificar-atualizacao', (e) => {
    if (!deConfianca(e)) return null;
    return verificarAtualizacao(app.getVersion());
  });
  let atualizando = false;
  ipcMain.handle('desktop:atualizar', async (e) => {
    if (!deConfianca(e) || atualizando) return null;
    atualizando = true;
    const erro = await baixarEInstalar(app.getVersion());
    if (erro) {
      atualizando = false;
      return { ok: false, erro };
    }
    // O instalador já está abrindo: sai de verdade (não vai para a bandeja)
    setTimeout(() => {
      saindo = true;
      app.quit();
    }, 1500);
    return { ok: true };
  });
  ipcMain.handle('desktop:notificar', (e, dados: unknown) => {
    if (!deConfianca(e)) return null;
    const { titulo, corpo } = (dados ?? {}) as { titulo?: unknown; corpo?: unknown };
    if (typeof titulo === 'string' && typeof corpo === 'string') notificar(titulo, corpo);
    return true;
  });
}

// ---------- Ciclo de vida ----------
app.whenReady().then(async () => {
  if (!temTrava) return;
  try {
    const r = await iniciarServidor();
    servidorProprio = !r.jaAberto;
  } catch (erro) {
    // Caixa de mensagem (mais visível que notificação) e encerra
    dialog.showMessageBoxSync({
      type: 'warning',
      title: 'Bússola de Azeroth',
      message: 'A Bússola de Azeroth não conseguiu abrir',
      detail: (erro as Error).message,
      buttons: ['OK'],
    });
    saindo = true;
    app.quit();
    return;
  }

  registrarIpc();
  criarJanela();
  criarBandeja();

  if (!globalShortcut.register(ATALHO, alternarJanela)) {
    notificar('Atalho Ctrl+Alt+R ocupado', 'Outro programa já usa esse atalho. Use o ícone perto do relógio.');
  }

  // Mantém o "Iniciar com o Windows" igual ao que está salvo nas configurações
  if (app.isPackaged) {
    const estado = await api<{ config: { iniciarComWindows: boolean } }>('/api/estado').catch(() => null);
    if (estado && estado.config.iniciarComWindows !== iniciaComWindows()) {
      app.setLoginItemSettings({ openAtLogin: estado.config.iniciarComWindows, args: ['--oculto'] });
      atualizarMenu();
    }
  }
});

// Fica na bandeja mesmo sem janelas abertas
app.on('window-all-closed', () => undefined);

app.on('before-quit', (e) => {
  saindo = true;
  globalShortcut.unregisterAll();
  if (servidorProprio && !servidorParado) {
    e.preventDefault();
    pararServidor()
      .catch(() => undefined)
      .finally(() => {
        servidorParado = true;
        app.quit();
      });
  }
});
