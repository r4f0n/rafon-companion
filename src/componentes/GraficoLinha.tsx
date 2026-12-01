import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

// Gráfico de linha feito à mão em SVG (sem biblioteca, funciona offline).
// Regras: linhas de 2px, pontos de 8px, grade discreta, um eixo só, legenda quando há 2+ séries
// (com o nome também na ponta da linha), cruz que acha o dia mais perto e tabela para quem preferir.
// Cores das séries conferidas no validador de daltonismo contra o fundo noite-850.
export const CORES_SERIE = ['#3987e5', '#d95926', '#199e70'] as const;
export const COR_UNICA = '#e3bd5c'; // dourado: gráfico de uma série só

export interface SerieGrafico {
  nome: string;
  cor: string;
}
export interface PontoGrafico {
  rotulo: string;
  /** Um valor por série; null = sem dado nesse dia (a linha é interrompida) */
  valores: (number | null)[];
  /** Linha extra no balão (ex.: "+1,4% no dia") */
  detalhe?: string;
}

interface Props {
  titulo: string;
  series: SerieGrafico[];
  pontos: PontoGrafico[];
  formatar: (v: number) => string;
  /** Força o começo do eixo (ex.: 0) */
  minimo?: number;
  altura?: number;
}

const MARGEM = { cima: 12, direita: 72, baixo: 26, esquerda: 44 };

function escalaBonita(min: number, max: number): number[] {
  if (min === max) {
    max = min + 1;
    min = Math.max(0, min - 1);
  }
  const bruto = (max - min) / 4;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * pot).find((p) => p >= bruto) ?? bruto;
  const ini = Math.floor(min / passo) * passo;
  const marcas: number[] = [];
  for (let v = ini; v <= max + passo * 0.999; v += passo) marcas.push(Math.round(v * 1000) / 1000);
  return marcas;
}

export function GraficoLinha({ titulo, series, pontos, formatar, minimo, altura = 220 }: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(600);
  const [foco, setFoco] = useState<number | null>(null);
  const [verTabela, setVerTabela] = useState(false);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const obs = new ResizeObserver(([e]) => setLargura(Math.max(280, Math.floor(e.contentRect.width))));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const valores = pontos.flatMap((p) => p.valores).filter((v): v is number => v !== null);
  if (!valores.length) return null;
  const marcas = escalaBonita(minimo ?? Math.min(...valores), Math.max(...valores));

  const w = largura;
  const h = altura;
  const yMin = marcas[0];
  const yMax = marcas[marcas.length - 1];
  const areaW = w - MARGEM.esquerda - MARGEM.direita;
  const areaH = h - MARGEM.cima - MARGEM.baixo;
  const x = (i: number) => MARGEM.esquerda + (pontos.length === 1 ? areaW / 2 : (i / (pontos.length - 1)) * areaW);
  const y = (v: number) => MARGEM.cima + areaH - ((v - yMin) / (yMax - yMin || 1)) * areaH;

  // Rótulos do eixo X: no máximo ~6, sempre o primeiro e o último
  const passoX = Math.max(1, Math.ceil(pontos.length / 6));
  const mostrarX = (i: number) => i === 0 || i === pontos.length - 1 || (i % passoX === 0 && pontos.length - 1 - i >= passoX / 2);
  const comPontos = pontos.length <= 40;

  function caminhos(s: number): string[] {
    const partes: string[] = [];
    let atual = '';
    pontos.forEach((p, i) => {
      const v = p.valores[s];
      if (v === null || v === undefined) {
        if (atual) partes.push(atual);
        atual = '';
        return;
      }
      atual += `${atual ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
    });
    if (atual) partes.push(atual);
    return partes;
  }

  function aoMover(e: PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * w;
    let melhor = 0;
    pontos.forEach((_, i) => {
      if (Math.abs(x(i) - px) < Math.abs(x(melhor) - px)) melhor = i;
    });
    setFoco(melhor);
  }
  function aoTeclar(e: KeyboardEvent<SVGSVGElement>) {
    if (e.key === 'ArrowRight') setFoco((f) => Math.min(pontos.length - 1, (f ?? -1) + 1));
    else if (e.key === 'ArrowLeft') setFoco((f) => Math.max(0, (f ?? pontos.length) - 1));
    else if (e.key === 'Escape') setFoco(null);
  }

  // Nome na ponta da linha (último valor de cada série), afastando os que ficariam colados
  const pontas = series
    .map((_s, si) => {
      const ultimo = [...pontos.keys()].reverse().find((i) => pontos[i].valores[si] !== null);
      return ultimo === undefined ? null : { si, i: ultimo, yy: y(pontos[ultimo].valores[si]!) };
    })
    .filter((p): p is { si: number; i: number; yy: number } => p !== null)
    .sort((a, b) => a.yy - b.yy);
  for (let k = 1; k < pontas.length; k++) if (pontas[k].yy - pontas[k - 1].yy < 14) pontas[k].yy = pontas[k - 1].yy + 14;

  const pf = foco !== null ? pontos[foco] : null;
  const balaoX = foco !== null ? x(foco) : 0;

  return (
    <div className="relative">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-titulo text-base font-bold text-ouro-200">{titulo}</h3>
        <div className="flex items-center gap-3">
          {series.length > 1 && (
            <ul className="flex flex-wrap gap-3 text-xs text-texto-suave" aria-label="Legenda">
              {series.map((s) => (
                <li key={s.nome} className="flex items-center gap-1.5">
                  <span className="inline-block h-0.5 w-4 rounded" style={{ background: s.cor }} />
                  {s.nome}
                </li>
              ))}
            </ul>
          )}
          <button
            onClick={() => setVerTabela((v) => !v)}
            aria-pressed={verTabela}
            className="rounded-lg border border-noite-600 px-2 py-0.5 text-xs text-texto-suave hover:border-ouro-400 hover:text-ouro-200"
          >
            {verTabela ? 'Ver gráfico' : 'Ver tabela'}
          </button>
        </div>
      </div>

      <div ref={caixa} className="relative mt-2">
        {verTabela ? (
          <div className="max-h-64 overflow-y-auto rounded-lg border border-noite-700">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-noite-800 text-left text-texto-suave">
                <tr>
                  <th className="px-3 py-1.5 font-semibold">Dia</th>
                  {series.map((s) => (
                    <th key={s.nome} className="px-3 py-1.5 font-semibold">
                      {s.nome}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...pontos].reverse().map((p) => (
                  <tr key={p.rotulo} className="border-t border-noite-700">
                    <td className="px-3 py-1.5">{p.rotulo}</td>
                    {p.valores.map((v, i) => (
                      <td key={i} className="px-3 py-1.5 tabular-nums">
                        {v === null ? '—' : formatar(v)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <>
            <svg
              width={w}
              height={h}
              viewBox={`0 0 ${w} ${h}`}
              role="img"
              aria-label={`${titulo}. Use as setas para ver cada dia.`}
              tabIndex={0}
              className="block touch-none outline-none focus-visible:ring-2 focus-visible:ring-ouro-400"
              onPointerMove={aoMover}
              onPointerLeave={() => setFoco(null)}
              onKeyDown={aoTeclar}
              onBlur={() => setFoco(null)}
            >
              {marcas.map((m) => (
                <g key={m}>
                  <line x1={MARGEM.esquerda} x2={w - MARGEM.direita} y1={y(m)} y2={y(m)} stroke="#1a2749" strokeWidth={1} />
                  <text x={MARGEM.esquerda - 6} y={y(m) + 4} textAnchor="end" fontSize={11} fill="#a8b0c6">
                    {formatar(m)}
                  </text>
                </g>
              ))}
              {pontos.map((p, i) =>
                mostrarX(i) ? (
                  <text key={p.rotulo + i} x={x(i)} y={h - 8} textAnchor={i === 0 && pontos.length > 1 ? 'start' : i === pontos.length - 1 && pontos.length > 1 ? 'end' : 'middle'} fontSize={11} fill="#a8b0c6">
                    {p.rotulo}
                  </text>
                ) : null,
              )}
              {foco !== null && <line x1={balaoX} x2={balaoX} y1={MARGEM.cima} y2={MARGEM.cima + areaH} stroke="#a8b0c6" strokeOpacity={0.5} strokeWidth={1} />}
              {series.map((s, si) => (
                <g key={s.nome}>
                  {caminhos(si).map((d, k) => (
                    <path key={k} d={d} fill="none" stroke={s.cor} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                  ))}
                  {pontos.map((p, i) => {
                    const v = p.valores[si];
                    if (v === null) return null;
                    // ponto isolado (sem vizinho) sempre aparece, senão a linha some
                    const sozinho = pontos[i - 1]?.valores[si] == null && pontos[i + 1]?.valores[si] == null;
                    if (!comPontos && !sozinho && foco !== i) return null;
                    return <circle key={i} cx={x(i)} cy={y(v)} r={foco === i ? 5 : 4} fill={s.cor} stroke="#0d1530" strokeWidth={2} />;
                  })}
                </g>
              ))}
              {pontas.map((pt) => (
                <text key={pt.si} x={x(pt.i) + 8} y={pt.yy + 4} fontSize={11} fill="#e6e9f2">
                  {series.length > 1 ? series[pt.si].nome : formatar(pontos[pt.i].valores[pt.si]!)}
                </text>
              ))}
            </svg>
            {pf && (
              <div
                className="pointer-events-none absolute top-0 z-10 min-w-36 rounded-lg border border-noite-600 bg-noite-900/95 px-3 py-2 text-sm shadow-lg"
                style={{ left: Math.min(Math.max(balaoX - 72, 0), w - 160) }}
                aria-live="polite"
              >
                <div className="text-xs text-texto-suave">{pf.rotulo}</div>
                {series.map((s, si) => (
                  <div key={s.nome} className="flex items-center gap-2">
                    <span className="inline-block h-0.5 w-3 rounded" style={{ background: s.cor }} />
                    <span className="font-bold tabular-nums text-texto">{pf.valores[si] === null ? '—' : formatar(pf.valores[si]!)}</span>
                    {series.length > 1 && <span className="text-xs text-texto-suave">{s.nome}</span>}
                  </div>
                ))}
                {pf.detalhe && <div className="mt-0.5 text-xs text-texto-suave">{pf.detalhe}</div>}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
