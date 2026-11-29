import { useMemo, useState } from 'react';
import { calcularAlertas, lembretesPausados } from '../logica/coach';
import { useLoja, usePersonagem } from '../store';
import { ListaAlertas } from './ListaAlertas';

const CHAVE = 'rafon:painel-coach-aberto';
function lerAberto(): boolean {
  try {
    return localStorage.getItem(CHAVE) !== '0';
  } catch {
    return true;
  }
}

/** Painel "Rafon Coach" ao lado do mapa: alertas sempre visíveis, pode recolher. */
export function PainelCoach() {
  const dados = useLoja((s) => s.dados)!;
  const p = usePersonagem()!;
  const [aberto, setAberto] = useState(lerAberto);
  const alertas = useMemo(() => calcularAlertas(dados, p), [dados, p]);
  const pausado = lembretesPausados(p);
  const urgentes = alertas.filter((a) => a.prioridade === 'urgente').length;

  const alternar = () => {
    setAberto((v) => {
      try {
        localStorage.setItem(CHAVE, v ? '0' : '1');
      } catch {
        // sem armazenamento, sem problema
      }
      return !v;
    });
  };

  if (!aberto) {
    return (
      <button
        onClick={alternar}
        className="flex w-12 shrink-0 flex-col items-center gap-2 border-l border-ouro-500/20 bg-noite-900/80 pt-4 text-texto-suave hover:text-texto"
        aria-label={`Abrir Rafon Coach (${alertas.length} alertas)`}
        title="Abrir Rafon Coach"
      >
        <span className="text-2xl">🦉</span>
        {!pausado && alertas.length > 0 && (
          <span className={`rounded-full px-1.5 text-xs font-bold ${urgentes ? 'bg-st-perigo text-white' : 'bg-ouro-500 text-noite-950'}`}>
            {alertas.length}
          </span>
        )}
      </button>
    );
  }

  return (
    <aside className="flex w-80 shrink-0 flex-col border-l border-ouro-500/20 bg-noite-900/85" aria-label="Rafon Coach">
      <div className="flex items-center gap-2 border-b border-ouro-500/15 px-4 py-3">
        <span className="text-2xl">🦉</span>
        <div className="flex-1">
          <div className="font-titulo font-bold text-ouro-200">Rafon Coach</div>
          <div className="text-xs text-texto-suave">{pausado ? 'Lembretes pausados' : `${alertas.length} ${alertas.length === 1 ? 'alerta' : 'alertas'}`}</div>
        </div>
        <button onClick={alternar} className="rounded-lg px-2 py-1 text-texto-suave hover:bg-noite-700 hover:text-texto" aria-label="Recolher Coach" title="Recolher">
          ⇥
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {pausado ? (
          <div className="rounded-xl border border-noite-600 p-3 text-sm text-texto-suave">
            ⏸️ Lembretes pausados até {new Date(p.coach.pausadoAte!).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.
            <button onClick={() => void useLoja.getState().coach({ pausarHoras: null })} className="mt-2 block text-alianca-300 hover:underline">
              Retomar agora
            </button>
          </div>
        ) : !dados.coach ? (
          <div className="text-sm text-texto-suave">Os dados do Coach ainda não foram carregados.</div>
        ) : (
          <ListaAlertas alertas={alertas} compacto />
        )}
      </div>
      {!pausado && (
        <div className="border-t border-ouro-500/15 px-4 py-2 text-xs">
          <button onClick={() => void useLoja.getState().coach({ pausarHoras: 2 }, 'Lembretes pausados por 2 horas.')} className="text-texto-suave hover:text-texto">
            ⏸️ Pausar lembretes por 2h
          </button>
        </div>
      )}
    </aside>
  );
}
