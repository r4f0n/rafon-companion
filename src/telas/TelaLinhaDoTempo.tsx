import { useMemo, useState } from 'react';
import { CartaoDia } from '../componentes/CartaoDia';
import { ComparadorDatas } from '../componentes/ComparadorDatas';
import { FichaHoje } from '../componentes/FichaHoje';
import { COR_UNICA, CORES_SERIE, GraficoLinha, type PontoGrafico } from '../componentes/GraficoLinha';
import { agrupar, diaCurto, fotosEmOrdem, formatarMinutos, montarDias, serie, type Agrupamento, type Grupo } from '../logica/linhaDoTempo';
import { useLoja, usePersonagem } from '../store';

const pct = (v: number, casas = 1) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: casas })}%`;

/** Diário da vida do personagem: ficha de hoje, gráficos de evolução, comparação e linha do tempo */
export function TelaLinhaDoTempo() {
  const p = usePersonagem()!;
  const dados = useLoja((s) => s.dados)!;
  const [como, setComo] = useState<Agrupamento>('dia');

  const lt = p.linhaDoTempo;
  const dias = useMemo(() => montarDias(lt, dados), [lt, dados]);
  const grupos = useMemo(() => agrupar(dias, como), [dias, como]);
  const pontos = useMemo(() => serie(lt), [lt]);
  const fotos = useMemo(() => fotosEmOrdem(lt), [lt]);

  // Evolução desde a criação: começa em 0% (nível 1) e ganha um ponto por dia com leitura
  const evolucao: PontoGrafico[] = [
    { rotulo: 'Criação', valores: [0], detalhe: 'Nível 1 (a data da criação não está guardada)' },
    ...pontos.map((pt, i) => {
      const antes = i === 0 ? null : pontos[i - 1].evolucao;
      const ganho = antes === null ? null : pt.evolucao - antes;
      return {
        rotulo: diaCurto(pt.dia),
        valores: [pt.evolucao],
        detalhe: [
          `Nível ${Math.floor(pt.nivel)}`,
          ganho !== null ? `${ganho >= 0 ? '+' : ''}${pct(ganho, 2)} no dia` : null,
          pt.aproximado ? '⚠️ aproximado (sem a XP do nível)' : null,
        ]
          .filter(Boolean)
          .join(' · '),
      };
    }),
  ];
  const hoje = pontos[pontos.length - 1];
  const ganhoHoje = pontos.length > 1 ? hoje.evolucao - pontos[pontos.length - 2].evolucao : null;
  const temNota = pontos.some((pt) => pt.nota !== null);

  if (!dias.length) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="moldura max-w-md rounded-2xl p-6 text-center">
          <div className="text-4xl">⏳</div>
          <p className="mt-2">A linha do tempo começa na primeira leitura do jogo. Entre no WoW com o addon ligado e digite /reload.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-5xl space-y-5">
        <FichaHoje />

        <section className="moldura rounded-2xl p-5">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-sm text-texto-suave">Quanto do caminho até o nível 60 você já fez, dia a dia</p>
              <p className="mt-1">
                <span className="font-titulo text-3xl font-bold text-ouro-200">{hoje ? pct(hoje.evolucao) : '0%'}</span>
                {ganhoHoje !== null && (
                  <span className={`ml-2 text-sm ${ganhoHoje >= 0 ? 'text-st-concluida' : 'text-st-perigo'}`}>
                    {ganhoHoje >= 0 ? '▲ +' : '▼ '}
                    {pct(ganhoHoje, 2)} no último dia
                  </span>
                )}
              </p>
            </div>
            <p className="max-w-xs text-xs text-texto-suave">Conta: (nível − 1 + parte do nível) ÷ 59. A criação é 0%; o nível 60 é 100%.</p>
          </div>
          <GraficoLinha titulo="📈 Evolução desde a criação" series={[{ nome: 'Evolução', cor: COR_UNICA }]} pontos={evolucao} formatar={(v) => pct(v)} minimo={0} />
        </section>

        <div className="grid gap-5 md:grid-cols-2">
          <section className="moldura rounded-2xl p-5">
            <GraficoLinha
              titulo="⬆️ Nível"
              series={[{ nome: 'Nível', cor: COR_UNICA }]}
              pontos={pontos.map((pt) => ({ rotulo: diaCurto(pt.dia), valores: [Math.round(pt.nivel * 10) / 10] }))}
              formatar={(v) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}
              altura={180}
            />
          </section>
          <section className="moldura rounded-2xl p-5">
            {temNota ? (
              <GraficoLinha
                titulo="💪 Nota de força"
                series={[{ nome: 'Nota', cor: COR_UNICA }]}
                pontos={pontos.map((pt) => ({ rotulo: diaCurto(pt.dia), valores: [pt.nota] }))}
                formatar={(v) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}
                altura={180}
              />
            ) : (
              <SemFicha titulo="💪 Nota de força" />
            )}
          </section>
        </div>

        <section className="moldura rounded-2xl p-5">
          {temNota ? (
            <GraficoLinha
              titulo="🧠 Atributos ao longo do tempo"
              series={[
                { nome: 'Intelecto', cor: CORES_SERIE[0] },
                { nome: 'Espírito', cor: CORES_SERIE[1] },
                { nome: 'Vigor', cor: CORES_SERIE[2] },
              ]}
              pontos={pontos.map((pt) => ({ rotulo: diaCurto(pt.dia), valores: [pt.intelecto, pt.espirito, pt.vigor] }))}
              formatar={(v) => v.toLocaleString('pt-BR')}
            />
          ) : (
            <SemFicha titulo="🧠 Atributos ao longo do tempo" />
          )}
        </section>

        <section className="moldura rounded-2xl p-5">
          <h2 className="font-titulo text-lg font-bold text-ouro-200">⚖️ Como eu estava × como estou</h2>
          <div className="mt-3">
            <ComparadorDatas fotos={fotos} />
          </div>
        </section>

        <section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-titulo text-lg font-bold text-ouro-200">⏳ Linha do tempo</h2>
            <div className="flex gap-2" role="group" aria-label="Agrupar por">
              {(
                [
                  ['dia', 'Dia'],
                  ['semana', 'Semana'],
                  ['mes', 'Mês'],
                ] as const
              ).map(([valor, nome]) => (
                <button
                  key={valor}
                  onClick={() => setComo(valor)}
                  aria-pressed={como === valor}
                  className={`rounded-full border px-3 py-1 text-sm ${como === valor ? 'border-ouro-400 bg-ouro-500/20 text-ouro-200' : 'border-noite-600 text-texto-suave hover:border-ouro-400'}`}
                >
                  {nome}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-6">
            {grupos.map((g) => (
              <div key={g.chave}>
                {como !== 'dia' && <ResumoGrupo g={g} />}
                <div className="ml-2 space-y-3 border-l-2 border-noite-600 pl-0">
                  {g.dias.map((d) => (
                    <CartaoDia key={d.dia} d={d} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function SemFicha({ titulo }: { titulo: string }) {
  return (
    <div>
      <h3 className="font-titulo text-base font-bold text-ouro-200">{titulo}</h3>
      <p className="mt-3 text-sm text-st-andamento">⚠️ Ainda sem leitura da ficha. Atualize o addon para a versão 1.24, entre no jogo e dê /reload: a partir daí, cada dia ganha um ponto aqui.</p>
    </div>
  );
}

function ResumoGrupo({ g }: { g: Grupo }) {
  const r = g.resumo;
  const partes = [`nível ${r.nivelIni} → ${r.nivelFim}`, `${r.quests} quest${r.quests === 1 ? '' : 's'}`];
  if (r.notaIni !== null && r.notaFim !== null) partes.push(`nota ${r.notaIni.toLocaleString('pt-BR')} → ${r.notaFim.toLocaleString('pt-BR')}`);
  if (r.evolIni !== null && r.evolFim !== null) partes.push(`evolução ${pct(r.evolIni)} → ${pct(r.evolFim)}`);
  if (r.minutos) partes.push(formatarMinutos(r.minutos) + ' jogados');
  if (r.mortes) partes.push(`${r.mortes} morte${r.mortes > 1 ? 's' : ''}`);
  return (
    <div className="mb-3 rounded-2xl border border-ouro-500/40 bg-ouro-500/10 px-4 py-3">
      <span className="font-titulo font-bold text-ouro-200">{g.titulo}:</span> <span className="text-sm">{partes.join(', ')}</span>
    </div>
  );
}
