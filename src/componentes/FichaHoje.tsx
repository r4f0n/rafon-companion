import { xpParaProximo } from '../../shared/xp';
import type { FichaJogo } from '../../shared/types';
import { formatarDinheiro } from './LigacaoJogo';
import { diaCurto, evolucaoDaFoto, notaForca, variacaoNota } from '../logica/linhaDoTempo';
import { useLoja, usePersonagem } from '../store';

const ATRIBUTOS: { chave: keyof FichaJogo; nome: string; icone: string; sufixo?: string }[] = [
  { chave: 'intelecto', nome: 'Intelecto', icone: '🧠' },
  { chave: 'espirito', nome: 'Espírito', icone: '✨' },
  { chave: 'vigor', nome: 'Vigor', icone: '❤️' },
  { chave: 'armadura', nome: 'Armadura', icone: '🛡️' },
  { chave: 'danoMagico', nome: 'Dano mágico', icone: '🔮' },
  { chave: 'cura', nome: 'Cura', icone: '💚' },
  { chave: 'critico', nome: 'Crítico', icone: '💥', sufixo: '%' },
  { chave: 'vida', nome: 'Vida', icone: '🩸' },
  { chave: 'mana', nome: 'Mana', icone: '💧' },
];

/** Topo da Linha do Tempo: como o personagem está hoje */
export function FichaHoje() {
  const p = usePersonagem()!;
  const dados = useLoja((s) => s.dados)!;
  const ficha = p.jogo?.ficha ?? null;
  const xpMax = p.jogo?.xpMax ?? xpParaProximo(dados.xp, p.nivel);
  const pctXp = xpMax > 0 ? Math.min(100, (p.xpAtual / xpMax) * 100) : 0;
  const nota = notaForca(ficha);
  const variacao = variacaoNota(p.linhaDoTempo);
  const evol = evolucaoDaFoto({ nivel: p.nivel, xp: p.xpAtual, xpMax: p.jogo?.xpMax ?? null });

  return (
    <section className="moldura rounded-2xl p-5">
      <div className="flex flex-wrap items-center gap-5">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-ouro-400 bg-noite-800 text-4xl" aria-hidden>
          🧙‍♂️
        </div>
        <div className="min-w-48 flex-1">
          <div className="font-titulo text-xl font-bold text-ouro-200">{p.nome}</div>
          <div className="text-sm text-texto-suave">
            Nível {p.nivel} · {p.raca} {p.classe}
            {p.jogo ? ` · 💰 ${formatarDinheiro(p.jogo.dinheiroCobre)}` : ''}
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-noite-700" role="progressbar" aria-valuenow={Math.round(pctXp)} aria-valuemin={0} aria-valuemax={100} aria-label="XP do nível">
            <div className="h-full bg-alianca-400" style={{ width: `${pctXp}%` }} />
          </div>
          <div className="mt-1 text-xs text-texto-suave">
            {p.xpAtual.toLocaleString('pt-BR')} / {xpMax.toLocaleString('pt-BR')} XP
          </div>
        </div>
        <div className="text-center">
          <div className="text-xs uppercase tracking-wide text-texto-suave">Evolução até o 60</div>
          <div className="font-titulo text-3xl font-bold text-ouro-200">{evol.pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</div>
          {evol.aproximado && <div className="text-xs text-st-andamento">⚠️ sem a XP do nível</div>}
        </div>
        <div className="text-center">
          <div className="text-xs uppercase tracking-wide text-texto-suave">Nota de força</div>
          {nota !== null ? (
            <>
              <div className="font-titulo text-3xl font-bold text-ouro-200">{nota.toLocaleString('pt-BR')}</div>
              {variacao && (
                <div className={`text-xs ${variacao.pct >= 0 ? 'text-st-concluida' : 'text-st-perigo'}`}>
                  {variacao.pct >= 0 ? '▲ +' : '▼ '}
                  {variacao.pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% {variacao.semana ? 'desde a semana passada' : `desde ${diaCurto(variacao.desde)}`}
                </div>
              )}
            </>
          ) : (
            <div className="max-w-40 text-xs text-st-andamento">⚠️ Atualize o addon (1.24) e dê /reload no jogo</div>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
        {ATRIBUTOS.map((a) => {
          const v = ficha?.[a.chave] ?? null;
          return (
            <div key={a.chave} className="rounded-xl border border-noite-700 bg-noite-900/60 px-2 py-2 text-center">
              <div className="text-xs text-texto-suave">
                {a.icone} {a.nome}
              </div>
              <div className="font-bold tabular-nums">{v === null ? <span title="O jogo não deixou ler (ou o addon ainda é antigo)">⚠️</span> : `${v.toLocaleString('pt-BR')}${a.sufixo ?? ''}`}</div>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-texto-suave">
        Nota de força = Int + Esp + Dano mágico + 0,6 × Vig + 0,02 × Armadura (os mesmos pesos da nota das peças no addon). Valores da ficha do jogo, já com equipamento e buffs.
      </p>
    </section>
  );
}
