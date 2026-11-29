import { useMemo } from 'react';
import { calcularAlertas } from '../logica/coach';
import { feitoHoje, metaDoDia } from '../logica/evolucao';
import { corDoNivel, ICONE_TIPO, statusDe } from '../logica/quests';
import { ListaAlertas } from '../componentes/ListaAlertas';
import { useLoja, usePersonagem } from '../store';

export function TelaHoje() {
  const dados = useLoja((s) => s.dados)!;
  const p = usePersonagem()!;
  const { focar } = useLoja.getState();
  const meta = useMemo(() => metaDoDia(dados, p), [dados, p]);
  const urgentes = useMemo(() => calcularAlertas(dados, p).filter((a) => a.prioridade !== 'dica').slice(0, 3), [dados, p]);
  const hoje = feitoHoje(p);
  const idsMapa = new Set(dados.quests.map((q) => q.wowheadId ?? Number(q.id.slice(1))));
  const foraDoMapa = (p.jogo?.diario ?? []).filter((q) => q.id && !idsMapa.has(q.id)).length;
  const zonaNome = (id: string) => dados.mundo.zonas.find((z) => z.id === id)?.nomePt ?? id;
  const zonasMeta = [...new Set(meta.quests.map((q) => zonaNome(q.zona)))];
  const dataHoje = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto grid max-w-5xl gap-5 lg:grid-cols-3">
        <section className="moldura rounded-2xl p-5 lg:col-span-2">
          <div className="text-xs tracking-wider text-texto-suave uppercase">{dataHoje}</div>
          <h1 className="font-titulo mt-1 text-2xl font-bold text-ouro-200">🎯 Meta de hoje</h1>
          {foraDoMapa > 0 && (
            <button
              onClick={() => useLoja.getState().irPara('personagem')}
              className="mt-2 w-full rounded-lg border border-st-andamento/40 bg-st-andamento/10 px-3 py-2 text-left text-sm text-st-andamento hover:bg-st-andamento/20"
            >
              🗺️ {foraDoMapa} {foraDoMapa === 1 ? 'quest do seu diário não está' : 'quests do seu diário não estão'} no mapa ainda. Ver e pedir o próximo trecho →
            </button>
          )}
          {meta.quests.length === 0 ? (
            <p className="mt-3 text-texto-suave">🏁 Não sobrou quest neste trecho do mapa. Me mande um print do seu diário para eu encaixar as próximas!</p>
          ) : (
            <>
              <p className="mt-2 text-sm">
                Faça {meta.quests.length === 1 ? 'esta quest' : `estas ${meta.quests.length} quests`}
                {zonasMeta.length ? ` em ${zonasMeta.join(' e ')}` : ''}
                {meta.sobeDeNivel ? (
                  <>
                    {' '}
                    e chegue ao <strong className="text-ouro-300">nível {meta.nivelFinal}</strong> 🎉
                  </>
                ) : (
                  <> e ganhe cerca de {meta.xpTotal.toLocaleString('pt-BR')} XP</>
                )}
                .
              </p>
              <ol className="mt-4 space-y-2">
                {meta.quests.map((q, i) => {
                  const andamento = statusDe(p, q.id) === 'andamento';
                  return (
                    <li key={q.id}>
                      <button
                        onClick={() => focar(q.id)}
                        className="flex w-full items-center gap-3 rounded-xl border border-noite-600 bg-noite-850/80 px-3 py-2.5 text-left hover:border-ouro-400/60 hover:bg-noite-800"
                      >
                        <span className="w-6 text-center font-bold text-ouro-300">{i + 1}</span>
                        <span className="text-lg">{ICONE_TIPO[q.tipo]}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">
                            {q.principal && '⭐ '}
                            {q.nomePt}
                            {andamento && <span className="ml-2 text-xs text-st-andamento">🟡 fazendo</span>}
                          </span>
                          <span className="block truncate text-xs text-texto-suave">{q.objetivo}</span>
                        </span>
                        <span className="text-xs font-bold" style={{ color: corDoNivel(q.nivel, p.nivel) }}>
                          [{q.nivel}]
                        </span>
                        <span className="w-20 text-right text-sm font-semibold text-[#c9a6ff]">{q.xp ? `+${q.xp.toLocaleString('pt-BR')}` : '?'} XP</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
              <div className="mt-3 text-right text-sm text-texto-suave">
                Total: <strong className="text-[#c9a6ff]">{meta.xpTotal.toLocaleString('pt-BR')} XP</strong>
                {meta.semXp > 0 && <span> (+{meta.semXp} sem XP confirmado ⚠️)</span>}
              </div>
            </>
          )}
        </section>

        <div className="space-y-5">
          <section className="moldura rounded-2xl p-5">
            <h2 className="font-titulo text-lg font-bold text-ouro-200">🦉 Antes de sair jogando</h2>
            <div className="mt-3">
              <ListaAlertas alertas={urgentes} compacto />
            </div>
          </section>
          <section className="moldura rounded-2xl p-5">
            <h2 className="font-titulo text-lg font-bold text-ouro-200">✅ Feito hoje</h2>
            {hoje.length === 0 ? (
              <p className="mt-2 text-sm text-texto-suave">Nada ainda. Bora! ⚔️</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm">
                {hoje
                  .slice()
                  .reverse()
                  .map((e, i) => (
                    <li key={i}>
                      {e.tipo === 'nivel' ? '⬆️' : '✅'} {e.texto}
                    </li>
                  ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
