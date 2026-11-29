import { xpParaProximo } from '../../shared/xp';
import { questServe, statusDe } from '../logica/quests';
import { useLoja, usePersonagem } from '../store';

const ICONE_EVENTO = { quest: '✅', nivel: '⬆️', xp: '✨', nota: '📝' } as const;

export function TelaPersonagem() {
  const p = usePersonagem()!;
  const dados = useLoja((s) => s.dados)!;
  const total = xpParaProximo(dados.xp, p.nivel);

  const porZona = dados.mundo.zonas
    .map((z) => {
      const qs = dados.quests.filter((q) => q.zona === z.id && questServe(q, p));
      const feitas = qs.filter((q) => statusDe(p, q.id) === 'concluida').length;
      const puladas = qs.filter((q) => statusDe(p, q.id) === 'pulada').length;
      return { zona: z, total: qs.length, feitas, puladas };
    })
    .filter((z) => z.total > 0);

  const concluidas = Object.values(p.quests).filter((q) => q.status === 'concluida').length;
  const andamento = Object.values(p.quests).filter((q) => q.status === 'andamento').length;

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto grid max-w-5xl gap-5 md:grid-cols-3">
        <Cartao titulo="Nível" valor={String(p.nivel)} detalhe={`${p.xpAtual.toLocaleString('pt-BR')} / ${total.toLocaleString('pt-BR')} XP`} />
        <Cartao titulo="Quests concluídas" valor={String(concluidas)} detalhe={`${andamento} em andamento`} />
        <Cartao titulo="Versão do jogo" valor="Classic" detalhe="Conteúdo clássico (WoW Forever)" />

        <section className="moldura rounded-2xl p-5 md:col-span-2">
          <h2 className="font-titulo text-lg font-bold text-ouro-200">Quests por zona</h2>
          <div className="mt-4 space-y-4">
            {porZona.map(({ zona, total, feitas, puladas }) => {
              const pct = Math.round(((feitas + puladas) / total) * 100);
              return (
                <div key={zona.id}>
                  <div className="flex justify-between text-sm">
                    <span className="font-semibold">{zona.nomePt}</span>
                    <span className="text-texto-suave">
                      {feitas} feitas{puladas ? ` · ${puladas} puladas` : ''} de {total} · {pct}%
                    </span>
                  </div>
                  <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-noite-700">
                    <div className="bg-st-concluida" style={{ width: `${(feitas / total) * 100}%` }} />
                    <div className="bg-st-pulada" style={{ width: `${(puladas / total) * 100}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="moldura rounded-2xl p-5">
          <h2 className="font-titulo text-lg font-bold text-ouro-200">Linha do tempo</h2>
          <ol className="mt-3 max-h-80 space-y-2 overflow-y-auto pr-1 text-sm">
            {[...p.historico].reverse().slice(0, 40).map((e, i) => (
              <li key={i} className="flex gap-2">
                <span>{ICONE_EVENTO[e.tipo]}</span>
                <span className="flex-1">
                  {e.texto}
                  <span className="block text-xs text-texto-suave">{new Date(e.quando).toLocaleString('pt-BR')}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}

function Cartao({ titulo, valor, detalhe }: { titulo: string; valor: string; detalhe: string }) {
  return (
    <div className="moldura rounded-2xl p-5">
      <div className="text-xs font-semibold tracking-wider text-texto-suave uppercase">{titulo}</div>
      <div className="font-titulo texto-ouro mt-1 text-4xl font-bold">{valor}</div>
      <div className="mt-1 text-sm text-texto-suave">{detalhe}</div>
    </div>
  );
}
