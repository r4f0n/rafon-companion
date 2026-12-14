import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { xpParaProximo } from '../../shared/xp';
import { useLoja, usePersonagem } from '../store';
import { IndicadorJogo } from './LigacaoJogo';
import { SeletorPersonagem, iconeDaClasse } from './SeletorPersonagem';

export function BarraPersonagem() {
  const p = usePersonagem();
  const dados = useLoja((s) => s.dados);
  const [editando, setEditando] = useState(false);
  const [escolhendo, setEscolhendo] = useState(false);
  const quantos = useLoja((s) => (s.estado ? Object.keys(s.estado.personagens).length : 0));
  if (!p || !dados) return null;

  const total = xpParaProximo(dados.xp, p.nivel);
  const pct = total ? Math.min(100, (p.xpAtual / total) * 100) : 100;

  return (
    <div className="relative flex items-center gap-4">
      <button
        onClick={() => setEscolhendo((v) => !v)}
        className="group flex min-w-0 items-center gap-4 rounded-xl py-1 pr-3 pl-1 text-left hover:bg-noite-800"
        title="Trocar de personagem"
        aria-label={`${p.nome}. Clique para trocar de personagem.`}
        aria-expanded={escolhendo}
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-ouro-400 bg-noite-700 text-2xl shadow-[0_0_16px_rgb(227_189_92/0.3)]">
          {iconeDaClasse(p.classe)}
        </span>
        <span className="min-w-0">
          <span className="block font-titulo text-lg leading-tight font-bold text-ouro-200">
            {p.nome} <span className="text-sm text-texto-suave group-hover:text-ouro-300">▾</span>
          </span>
          <span className="block text-xs text-texto-suave">
            {p.raca} {p.classe} · {p.faccao}
            {p.base ? ` · ${p.base}` : ''}
            {quantos > 1 ? ` · 🔄 ${quantos} personagens` : ''}
          </span>
        </span>
      </button>
      <button
        onClick={() => setEditando((v) => !v)}
        className="group min-w-0 flex-1 rounded-xl px-3 py-1.5 text-left hover:bg-noite-800"
        title="Clique para atualizar nível e XP"
        aria-label={`Nível ${p.nivel}, ${p.xpAtual} de ${total} XP. Clique para atualizar.`}
      >
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span>
            <span className="font-titulo text-base font-bold text-ouro-300">Nível {p.nivel}</span>
            <span className="ml-2 text-texto-suave">
              {p.xpAtual.toLocaleString('pt-BR')} / {total.toLocaleString('pt-BR')} XP
            </span>
          </span>
          <span className="text-texto-suave">
            {pct.toFixed(0)}% · faltam {(total - p.xpAtual).toLocaleString('pt-BR')}
            <span className="ml-2 opacity-0 transition-opacity group-hover:opacity-100">✏️</span>
          </span>
        </div>
        <div className="mt-1.5 h-2.5 overflow-hidden rounded-full border border-noite-600 bg-noite-900">
          <motion.div
            className="h-full rounded-full"
            style={{ background: 'linear-gradient(90deg, #6b3fd6, #a07be0, #c9a6ff)' }}
            initial={false}
            animate={{ width: `${pct}%` }}
            transition={{ type: 'spring', stiffness: 80, damping: 18 }}
          />
        </div>
      </button>
      <IndicadorJogo />
      <AnimatePresence>{editando && <EditarNivel onFechar={() => setEditando(false)} />}</AnimatePresence>
      <AnimatePresence>{escolhendo && <SeletorPersonagem onFechar={() => setEscolhendo(false)} />}</AnimatePresence>
    </div>
  );
}

function EditarNivel({ onFechar }: { onFechar: () => void }) {
  const p = usePersonagem()!;
  const dados = useLoja((s) => s.dados)!;
  const [nivel, setNivel] = useState(String(p.nivel));
  const [xp, setXp] = useState(String(p.xpAtual));
  const total = xpParaProximo(dados.xp, Number(nivel) || p.nivel);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(nivel);
    const x = Number(xp);
    const ok = await useLoja.getState().atualizarPersonagem({ nivel: n, xpAtual: x });
    if (ok) onFechar();
  };

  return (
    <motion.form
      onSubmit={salvar}
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      className="moldura absolute top-14 right-0 z-[110] w-80 rounded-2xl p-4"
    >
      <div className="font-titulo font-bold text-ouro-200">Atualizar com o jogo</div>
      <p className="mt-1 text-xs text-texto-suave">Passe o mouse na barra roxa de XP no jogo para ver os números.</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="text-sm">
          Nível
          <input
            type="number"
            min={1}
            max={85}
            value={nivel}
            onChange={(e) => setNivel(e.target.value)}
            className="mt-1 w-full rounded-lg border border-noite-600 bg-noite-900 px-3 py-2 text-lg font-bold focus:border-ouro-400 focus:outline-none"
            autoFocus
          />
        </label>
        <label className="text-sm">
          XP atual
          <input
            type="number"
            min={0}
            value={xp}
            onChange={(e) => setXp(e.target.value)}
            className="mt-1 w-full rounded-lg border border-noite-600 bg-noite-900 px-3 py-2 text-lg font-bold focus:border-ouro-400 focus:outline-none"
          />
        </label>
      </div>
      <div className="mt-1 text-xs text-texto-suave">De 0 a {Math.max(0, total - 1).toLocaleString('pt-BR')} no nível {nivel}.</div>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={onFechar} className="rounded-lg px-3 py-2 text-sm text-texto-suave hover:bg-noite-700">
          Cancelar
        </button>
        <button type="submit" className="rounded-lg bg-ouro-500 px-4 py-2 text-sm font-bold text-noite-950 hover:bg-ouro-400">
          Salvar
        </button>
      </div>
    </motion.form>
  );
}
