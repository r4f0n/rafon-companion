import type { ReactNode } from 'react';
import { formatarDinheiro } from './LigacaoJogo';
import { formatarMinutos, tituloDoDia, type DiaLinha } from '../logica/linhaDoTempo';

const COR_QUALIDADE: Record<number, string> = { 0: 'text-st-pulada', 1: 'text-texto', 2: 'text-st-concluida', 3: 'text-alianca-300', 4: 'text-[#c69bff]' };

/** Um dia jogado na Linha do Tempo, como um "commit" */
export function CartaoDia({ d }: { d: DiaLinha }) {
  const chips: string[] = [];
  if (d.minutos) chips.push(`⏱️ ${formatarMinutos(d.minutos)}`);
  if (!d.comeco && d.nivelFim > d.nivelIni) chips.push(`⬆️ ${d.nivelIni} → ${d.nivelFim}`);
  if (d.xp) chips.push(`✨ ${d.xp.toLocaleString('pt-BR')} XP`);
  if (d.quests.length) chips.push(`📜 ${d.quests.length} quest${d.quests.length > 1 ? 's' : ''}`);
  if (d.evolucaoGanha) chips.push(`📈 ${d.evolucaoGanha > 0 ? '+' : ''}${d.evolucaoGanha.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}% de evolução`);
  if (d.ouro) chips.push(`💰 ${d.ouro > 0 ? '+' : '−'}${formatarDinheiro(Math.abs(d.ouro))}`);

  const vazio = !chips.length && !d.marcos.length && !d.pecas.length && !d.magias.length;

  return (
    <article className="relative rounded-2xl border border-noite-600 bg-noite-850/80 p-4 pl-6">
      <span className="absolute left-0 top-5 h-3 w-3 -translate-x-1/2 rounded-full border-2 border-noite-950 bg-ouro-500" aria-hidden />
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-titulo font-bold text-ouro-200">{tituloDoDia(d.dia).replace(/^./, (c) => c.toUpperCase())}</h3>
        <span className="text-xs text-texto-suave">
          {d.foto ? `Nível ${d.foto.nivel}` : ''}
          {d.sessoes ? ` · ${d.sessoes} ${d.sessoes > 1 ? 'entradas' : 'entrada'} no jogo` : ''}
        </span>
      </header>

      {chips.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <span key={c} className="rounded-full bg-noite-700 px-2.5 py-0.5 text-xs">
              {c}
            </span>
          ))}
        </div>
      )}

      {d.marcos.length > 0 && (
        <ul className="mt-3 space-y-1">
          {d.marcos.map((m) => (
            <li key={m.texto} className="rounded-lg border border-ouro-500/40 bg-ouro-500/10 px-3 py-1.5 text-sm font-semibold text-ouro-200">
              {m.icone} {m.texto}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 space-y-2 text-sm">
        {d.quests.length > 0 && (
          <Bloco titulo="📜 Quests entregues">
            {d.quests.map((q) => (
              <li key={q.id}>{q.nome}</li>
            ))}
          </Bloco>
        )}
        {d.pecas.length > 0 && (
          <Bloco titulo="🎒 Peças trocadas">
            {d.pecas.map((p, i) => (
              <li key={i}>
                <span className="text-texto-suave">{p.local}: </span>
                {p.de ?? 'vazio'} → <span className={COR_QUALIDADE[p.qualidade ?? 1] ?? 'text-texto'}>{p.para ?? 'tirou'}</span>
                {p.ganho && <span className="text-texto-suave"> ({p.ganho})</span>}
              </li>
            ))}
          </Bloco>
        )}
        {d.magias.length > 0 && (
          <Bloco titulo="✨ Magias novas">
            {d.magias.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </Bloco>
        )}
        {d.talentos !== null && d.talentos > 0 && <p>🌳 {d.talentos} ponto{d.talentos > 1 ? 's' : ''} de talento</p>}
        {d.reputacao.length > 0 && (
          <Bloco titulo="🤝 Reputação">
            {d.reputacao.map((r) => (
              <li key={r.nome}>
                {r.nome}: {r.subiu ? 'subiu de nível!' : `${r.ganho > 0 ? '+' : ''}${r.ganho.toLocaleString('pt-BR')}`}
              </li>
            ))}
          </Bloco>
        )}
        {vazio && <p className="text-texto-suave">Sem mudanças registradas neste dia.</p>}
      </div>
    </article>
  );
}

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div>
      <div className="text-xs font-semibold uppercase tracking-wide text-texto-suave">{titulo}</div>
      <ul className="mt-0.5 list-inside list-disc space-y-0.5 marker:text-noite-500">{children}</ul>
    </div>
  );
}
