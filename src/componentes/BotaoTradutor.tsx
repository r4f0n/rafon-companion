import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import type { StatusTradutor } from '../../shared/types';

/** Botão do menu que liga e desliga o Tradutor de Call (programa separado, janela própria por cima do jogo).
 *  Some quando o tradutor não está instalado neste PC (ex.: no PC do amigo). */
export function BotaoTradutor() {
  const [status, setStatus] = useState<StatusTradutor | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const atualizar = useCallback(() => {
    api.tradutor().then(setStatus).catch(() => setStatus(null));
  }, []);

  useEffect(() => {
    atualizar();
    const t = setInterval(atualizar, 8000);
    return () => clearInterval(t);
  }, [atualizar]);

  if (!status?.instalado) return null;

  const alternar = async () => {
    setOcupado(true);
    setErro(null);
    try {
      setStatus(status.ligado ? await api.desligarTradutor() : await api.ligarTradutor());
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui.');
    } finally {
      setOcupado(false);
    }
  };

  const ligado = status.ligado;
  return (
    <>
      <button
        onClick={() => void alternar()}
        disabled={ocupado}
        className="mt-2 flex flex-col items-center gap-0.5 rounded-xl px-2 py-2.5 text-xs text-texto-suave transition-colors hover:bg-noite-800 hover:text-texto disabled:opacity-60 lg:flex-row lg:gap-3 lg:px-3 lg:text-sm"
        title={ligado ? 'Tradutor de Call ligado: clique para desligar' : 'Liga o Tradutor de Call (janela própria por cima do jogo)'}
        aria-label={ligado ? 'Desligar Tradutor de Call' : 'Ligar Tradutor de Call'}
      >
        <span className="relative text-xl">
          🗣️
          <span
            className={`absolute -right-1 -bottom-0.5 h-2.5 w-2.5 rounded-full border border-noite-900 ${ligado ? 'bg-emerald-400' : 'bg-slate-500'}`}
          />
        </span>
        <span className="flex flex-col items-center leading-tight lg:items-start">
          <span>Tradutor</span>
          <span className={`text-[0.65rem] ${ligado ? 'text-emerald-300' : 'text-texto-suave'}`}>
            {ocupado ? '…' : ligado ? 'ligado · desligar' : 'desligado · ligar'}
          </span>
        </span>
      </button>
      {erro && <div className="px-2 text-[0.7rem] text-red-300">{erro}</div>}
    </>
  );
}
