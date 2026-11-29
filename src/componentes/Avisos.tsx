import { AnimatePresence, motion } from 'framer-motion';
import { useLoja } from '../store';

const COR = {
  sucesso: 'border-st-concluida/50',
  erro: 'border-st-perigo/60',
  info: 'border-alianca-400/50',
};

export function Avisos() {
  const avisos = useLoja((s) => s.avisos);
  const fechar = useLoja((s) => s.fecharAviso);
  return (
    <div
      className="pointer-events-none fixed bottom-28 left-1/2 z-[100] flex w-[28rem] max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col gap-2"
      aria-live="polite"
    >
      <AnimatePresence>
        {avisos.map((a) => (
          <motion.div
            key={a.id}
            layout
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className={`moldura pointer-events-auto flex items-start gap-3 rounded-xl border-l-4 px-4 py-3 text-sm ${COR[a.tipo]}`}
            role={a.tipo === 'erro' ? 'alert' : 'status'}
          >
            <span className="flex-1">{a.tipo === 'erro' ? `😕 ${a.texto}` : a.texto}</span>
            <button onClick={() => fechar(a.id)} className="text-texto-suave hover:text-texto" aria-label="Fechar aviso">
              ✕
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
