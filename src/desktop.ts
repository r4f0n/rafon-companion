// Acesso ao app desktop (Electron). No navegador comum, `desktop` é undefined.
export interface InfoDesktop {
  versao: string;
  iniciarComWindows: boolean;
  instalado: boolean;
  hud: boolean;
  atalho: string;
}

export interface DesktopApi {
  info: () => Promise<InfoDesktop | null>;
  definirIniciarComWindows: (ligar: boolean) => Promise<boolean | null>;
  alternarHud: () => Promise<boolean | null>;
  abrirPrincipal: () => Promise<boolean | null>;
  /** Janela do Windows para escolher pasta (null = cancelou). Só no app desktop. */
  escolherPasta?: (inicial?: string) => Promise<string | null>;
  notificar: (titulo: string, corpo: string) => Promise<boolean | null>;
  aoPedirProximo: (cb: () => void) => () => void;
  aoRecarregar: (cb: () => void) => () => void;
}

export const desktop: DesktopApi | undefined = (window as unknown as { rafonDesktop?: DesktopApi }).rafonDesktop;
export const ehHud = () => window.location.hash === '#hud';
