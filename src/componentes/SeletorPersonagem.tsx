import { useState } from 'react';
import { motion } from 'framer-motion';
import type { Personagem } from '../../shared/types';
import { useLoja } from '../store';

const ICONE_CLASSE: Record<string, string> = {
  Sacerdote: '✨',
  Caçador: '🏹',
  Bruxo: '🔮',
  Guerreiro: '⚔️',
  Paladino: '🛡️',
  Mago: '🪄',
  Ladino: '🗡️',
  Druida: '🐻',
  Xamã: '⚡',
};

export const iconeDaClasse = (classe: string) => ICONE_CLASSE[classe] ?? '🧙';

/** Lista de personagens (abre ao clicar no nome, no topo). Troca quem a tela mostra e renomeia o perfil. */
export function SeletorPersonagem({ onFechar }: { onFechar: () => void }) {
  const estado = useLoja((s) => s.estado);
  const [renomeando, setRenomeando] = useState(false);
  if (!estado) return null;
  const lista = Object.values(estado.personagens).sort((a, b) => b.nivel - a.nivel || a.nome.localeCompare(b.nome));
  const ativo = estado.personagens[estado.personagemAtivo];

  const escolher = async (p: Personagem) => {
    await useLoja.getState().escolherPersonagem(p.id);
    onFechar();
  };

  return (
    <>
      <button className="fixed inset-0 z-[105] cursor-default" aria-label="Fechar a lista de personagens" onClick={onFechar} />
      <motion.div
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        className="moldura absolute top-14 left-0 z-[110] w-80 rounded-2xl p-3"
      >
        <div className="px-1 font-titulo font-bold text-ouro-200">Seus personagens</div>
        <p className="px-1 text-xs text-texto-suave">Cada um tem o próprio progresso. Ao entrar no jogo com outro, o app troca sozinho.</p>
        <ul className="mt-2 flex flex-col gap-1">
          {lista.map((p) => {
            const eAtivo = p.id === estado.personagemAtivo;
            return (
              <li key={p.id}>
                <button
                  onClick={() => void escolher(p)}
                  className={`flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors ${
                    eAtivo ? 'bg-ouro-500/15 ring-1 ring-ouro-400/50' : 'hover:bg-noite-700'
                  }`}
                  aria-current={eAtivo}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-ouro-400/60 bg-noite-800 text-lg">
                    {iconeDaClasse(p.classe)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold text-ouro-100">{p.nome}</span>
                    <span className="block truncate text-xs text-texto-suave">
                      {p.raca} {p.classe} · nível {p.nivel}
                    </span>
                  </span>
                  {eAtivo && <span className="text-xs text-ouro-300">na tela</span>}
                </button>
              </li>
            );
          })}
        </ul>
        {ativo && (
          <div className="mt-2 border-t border-noite-600 pt-2">
            {renomeando ? (
              <Renomear atual={ativo.nome} onPronto={() => setRenomeando(false)} />
            ) : (
              <button onClick={() => setRenomeando(true)} className="w-full rounded-lg px-2 py-1.5 text-left text-sm text-texto-suave hover:bg-noite-700 hover:text-texto">
                ✏️ Mudar o nome de “{ativo.nome}” no app
              </button>
            )}
          </div>
        )}
      </motion.div>
    </>
  );
}

function Renomear({ atual, onPronto }: { atual: string; onPronto: () => void }) {
  const [nome, setNome] = useState(atual);
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await useLoja.getState().atualizarPersonagem({ nome })) onPronto();
  };
  return (
    <form onSubmit={salvar} className="flex flex-col gap-2 px-1">
      <label className="text-xs text-texto-suave">
        Nome no app (o nome no jogo não muda)
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          maxLength={40}
          autoFocus
          className="mt-1 w-full rounded-lg border border-noite-600 bg-noite-900 px-3 py-2 text-base text-texto focus:border-ouro-400 focus:outline-none"
        />
      </label>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onPronto} className="rounded-lg px-3 py-1.5 text-sm text-texto-suave hover:bg-noite-700">
          Cancelar
        </button>
        <button type="submit" className="rounded-lg bg-ouro-500 px-3 py-1.5 text-sm font-bold text-noite-950 hover:bg-ouro-400">
          Salvar
        </button>
      </div>
    </form>
  );
}
