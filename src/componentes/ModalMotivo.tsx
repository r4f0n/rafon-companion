import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useLoja } from '../store';

const SUGESTOES = ['Muito longe agora', 'Muito difícil sozinho', 'Pouca XP', 'Fiz em outro personagem', 'Não apareceu para mim'];

export function ModalMotivo() {
  const questId = useLoja((s) => s.pedirMotivoDe);
  const quest = useLoja((s) => s.dados?.quests.find((q) => q.id === questId));
  const { setPedirMotivo, mudarStatus } = useLoja.getState();
  const [motivo, setMotivo] = useState('');

  const fechar = () => {
    setPedirMotivo(null);
    setMotivo('');
  };
  const confirmar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questId || !motivo.trim()) return;
    await mudarStatus(questId, 'pulada', motivo.trim());
    fechar();
  };

  return (
    <AnimatePresence>
      {quest && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-noite-950/70 p-4 backdrop-blur-sm"
          onClick={fechar}
        >
          <motion.form
            initial={{ scale: 0.96, y: 8 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.96, y: 8 }}
            onSubmit={confirmar}
            onClick={(e) => e.stopPropagation()}
            className="moldura w-full max-w-md rounded-2xl p-5"
            role="dialog"
            aria-label="Motivo para pular a quest"
          >
            <div className="font-titulo text-lg font-bold text-ouro-200">⏭️ Pular de propósito</div>
            <p className="mt-1 text-sm text-texto-suave">
              Por que você vai pular <strong className="text-texto">{quest.nomePt}</strong>? Isso ajuda a lembrar depois.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {SUGESTOES.map((s) => (
                <button
                  type="button"
                  key={s}
                  onClick={() => setMotivo(s)}
                  className="rounded-full border border-noite-600 px-2.5 py-1 text-xs text-texto-suave hover:border-ouro-400 hover:text-texto"
                >
                  {s}
                </button>
              ))}
            </div>
            <input
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Escreva o motivo…"
              autoFocus
              className="mt-3 w-full rounded-lg border border-noite-600 bg-noite-900 px-3 py-2 focus:border-ouro-400 focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={fechar} className="rounded-lg px-3 py-2 text-sm text-texto-suave hover:bg-noite-700">
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!motivo.trim()}
                className="rounded-lg bg-ouro-500 px-4 py-2 text-sm font-bold text-noite-950 hover:bg-ouro-400 disabled:opacity-40"
              >
                Pular
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
