import { AnimatePresence, motion } from 'framer-motion';
import { INFO_PRIORIDADE, type AcaoAlerta, type Alerta } from '../logica/coach';
import { useLoja } from '../store';

function executar(a: AcaoAlerta) {
  const loja = useLoja.getState();
  if (a.corpo) void loja.coach(a.corpo, a.aviso);
  if (a.ir) {
    loja.irPara(a.ir);
    if (a.ancora) {
      const ancora = a.ancora;
      setTimeout(() => document.getElementById(ancora)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250);
    }
  }
  if (a.focarQuest) loja.focar(a.focarQuest);
}

export function ListaAlertas({ alertas, compacto = false }: { alertas: Alerta[]; compacto?: boolean }) {
  if (!alertas.length) {
    return (
      <div className="rounded-xl border border-st-concluida/30 bg-st-concluida/10 px-4 py-3 text-sm text-st-concluida">
        ✅ Tudo em dia! Nenhum alerta agora.
      </div>
    );
  }
  return (
    <ul className="space-y-2">
      <AnimatePresence initial={false}>
        {alertas.map((a) => {
          const pr = INFO_PRIORIDADE[a.prioridade];
          return (
            <motion.li
              key={a.id}
              layout
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="rounded-xl border border-noite-600 bg-noite-850/90 p-3"
              style={{ borderLeft: `4px solid ${pr.cor}` }}
            >
              <div className="flex items-start gap-2">
                <span className="text-lg leading-6" aria-hidden>
                  {a.icone}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-sm leading-6 font-semibold">
                    <span title={pr.nome} aria-label={pr.nome} className="text-xs">
                      {pr.icone}
                    </span>
                    {a.titulo}
                  </div>
                  <p className={`text-texto-suave ${compacto ? 'text-xs' : 'text-sm'} leading-snug`}>{a.texto}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {a.acoes.map((ac, i) => (
                      <button
                        key={ac.rotulo}
                        onClick={() => executar(ac)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                          i === 0 ? 'bg-ouro-500 text-noite-950 hover:bg-ouro-400' : 'border border-noite-600 text-texto-suave hover:bg-noite-700 hover:text-texto'
                        }`}
                      >
                        {ac.rotulo}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}
