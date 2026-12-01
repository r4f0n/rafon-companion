import { useState } from 'react';
import type { FotoDia } from '../../shared/types';
import { formatarDinheiro } from './LigacaoJogo';
import { comparar, diaCurto, formatarMinutos, type LinhaComparacao } from '../logica/linhaDoTempo';

function mostrar(l: LinhaComparacao, v: number | null): string {
  if (v === null) return '⚠️';
  if (l.formato === 'pct') return `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
  if (l.formato === 'ouro') return formatarDinheiro(Math.round(v));
  if (l.formato === 'tempo') return formatarMinutos(Math.round(v));
  return v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}

function mostrarDiferenca(l: LinhaComparacao): string {
  const d = l.diferenca!;
  const sinal = d > 0 ? '+' : d < 0 ? '−' : '';
  if (l.formato === 'pct') return `${sinal}${Math.abs(d).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} pontos`;
  if (l.formato === 'ouro') return `${sinal}${formatarDinheiro(Math.abs(Math.round(d)))}`;
  if (l.formato === 'tempo') return `${sinal}${formatarMinutos(Math.abs(Math.round(d)))}`;
  return `${sinal}${Math.abs(d).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}`;
}

/** "Como eu estava × como estou": duas datas lado a lado com o que subiu, o que caiu e o % */
export function ComparadorDatas({ fotos }: { fotos: FotoDia[] }) {
  const [diaA, setDiaA] = useState(fotos[0]?.dia ?? '');
  const [diaB, setDiaB] = useState(fotos[fotos.length - 1]?.dia ?? '');
  if (fotos.length < 2) {
    return <p className="text-sm text-texto-suave">Precisa de pelo menos 2 dias com leitura do jogo para comparar.</p>;
  }
  const a = fotos.find((f) => f.dia === diaA) ?? fotos[0];
  const b = fotos.find((f) => f.dia === diaB) ?? fotos[fotos.length - 1];
  const linhas = comparar(a, b);

  const seletor = (valor: string, mudar: (v: string) => void, rotulo: string) => (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-texto-suave">{rotulo}</span>
      <select value={valor} onChange={(e) => mudar(e.target.value)} className="rounded-lg border border-noite-600 bg-noite-800 px-2 py-1">
        {fotos.map((f) => (
          <option key={f.dia} value={f.dia}>
            {diaCurto(f.dia)}/{f.dia.slice(0, 4)} · nível {f.nivel}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div>
      <div className="flex flex-wrap gap-4">
        {seletor(a.dia, setDiaA, 'Como eu estava em')}
        {seletor(b.dia, setDiaB, 'Como estou em')}
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <thead className="text-left text-texto-suave">
            <tr>
              <th className="py-1.5 pr-3 font-semibold">Atributo</th>
              <th className="py-1.5 pr-3 font-semibold">{diaCurto(a.dia)}</th>
              <th className="py-1.5 pr-3 font-semibold">{diaCurto(b.dia)}</th>
              <th className="py-1.5 pr-3 font-semibold">Mudou</th>
              <th className="py-1.5 font-semibold">%</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => {
              const d = l.diferenca;
              const cor = d === null || d === 0 ? 'text-texto-suave' : d > 0 ? 'text-st-concluida' : 'text-st-perigo';
              return (
                <tr key={l.nome} className="border-t border-noite-700">
                  <td className="py-1.5 pr-3">{l.nome}</td>
                  <td className="py-1.5 pr-3 tabular-nums">{mostrar(l, l.a)}</td>
                  <td className="py-1.5 pr-3 tabular-nums">{mostrar(l, l.b)}</td>
                  <td className={`py-1.5 pr-3 tabular-nums ${cor}`}>{d === null ? '—' : d === 0 ? '= igual' : `${d > 0 ? '▲' : '▼'} ${mostrarDiferenca(l)}`}</td>
                  <td className={`py-1.5 tabular-nums ${cor}`}>{l.pct === null || d === 0 ? '—' : `${l.pct > 0 ? '+' : ''}${l.pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-texto-suave">⚠️ = não havia leitura desse dado no dia (a ficha só existe a partir do addon 1.24).</p>
    </div>
  );
}
