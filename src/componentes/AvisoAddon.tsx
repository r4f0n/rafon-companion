import { useCallback, useEffect, useState } from 'react';
import type { StatusJogo } from '../../shared/types';
import { api } from '../api';
import { useLoja, usePersonagem } from '../store';

/**
 * Faixa em todas as telas quando o addon que está no WoW é mais velho que o do app.
 * Instalar o app novo não troca o addon do jogo: só o clique em "Atualizar addon" copia
 * (o app só escreve em Interface\AddOns quando o Rafa clica).
 */
export function AvisoAddon() {
  const sincronizadoEm = usePersonagem()?.jogo?.sincronizadoEm;
  const [status, setStatus] = useState<StatusJogo | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const conferir = useCallback(() => {
    void api
      .statusJogo()
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);
  useEffect(conferir, [conferir, sincronizadoEm]);
  useEffect(() => {
    const t = window.setInterval(conferir, 60_000);
    return () => window.clearInterval(t);
  }, [conferir]);

  const velho = !!status?.pastaWow && status.addonInstalado && !!status.versaoAddonApp && status.versaoAddonInstalada !== status.versaoAddonApp;
  if (!status || !velho) return null;

  const atualizar = async () => {
    setOcupado(true);
    try {
      const r = await api.instalarAddon();
      setStatus(r.status);
      useLoja.getState().avisar('sucesso', `🎮 Addon atualizado para a v${r.status.versaoAddonApp}! No jogo, digite /reload.`);
    } catch (e) {
      useLoja.getState().avisar('erro', (e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-st-andamento/40 bg-st-andamento/15 px-5 py-2.5 text-sm">
      <span className="text-lg" aria-hidden>
        ⚠️
      </span>
      <div className="min-w-0 flex-1">
        <strong className="text-st-andamento">O addon do jogo está desatualizado.</strong>{' '}
        <span className="text-texto">
          No WoW está a v{status.versaoAddonInstalada ?? '?'} e o app já tem a v{status.versaoAddonApp}. As novidades só aparecem no jogo depois de atualizar.
        </span>
        <span className="block text-xs text-texto-suave">Depois de clicar, digite /reload no jogo (pode ser com o jogo aberto).</span>
      </div>
      <button
        onClick={() => void atualizar()}
        disabled={ocupado}
        className="shrink-0 rounded-lg bg-ouro-500 px-4 py-2 font-bold text-noite-950 hover:bg-ouro-400 disabled:opacity-40"
      >
        {ocupado ? 'Atualizando...' : '⬆️ Atualizar addon agora'}
      </button>
    </div>
  );
}
