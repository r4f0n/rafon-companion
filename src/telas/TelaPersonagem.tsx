import { useState } from 'react';
import { xpParaProximo } from '../../shared/xp';
import { calcularConquistas } from '../logica/evolucao';
import { formatarDinheiro, tempoAtras } from '../componentes/LigacaoJogo';
import { ContadorXp } from '../componentes/ContadorXp';
import { ForaDoMapa } from '../componentes/ForaDoMapa';
import { MochilaLeilao } from '../componentes/MochilaLeilao';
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

  const conquistas = calcularConquistas(dados, p);
  const concluidas = Object.values(p.quests).filter((q) => q.status === 'concluida').length;
  const andamento = Object.values(p.quests).filter((q) => q.status === 'andamento').length;

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto grid max-w-5xl gap-5 md:grid-cols-3">
        <Cartao titulo="Nível" valor={String(p.nivel)} detalhe={`${p.xpAtual.toLocaleString('pt-BR')} / ${total.toLocaleString('pt-BR')} XP`} />
        <Cartao titulo="Quests concluídas" valor={String(concluidas)} detalhe={`${andamento} em andamento`} />
        <TempoJogado minutos={p.tempoJogadoMin} />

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

        {p.jogo && <DoJogo />}
        <ContadorXp />
        <MochilaLeilao />
        {p.jogo?.sessoes && p.jogo.sessoes.length > 0 && <RelatorioSessoes />}
        <ForaDoMapa />

        <section className="moldura order-last rounded-2xl p-5 md:col-span-3">
          <h2 className="font-titulo text-lg font-bold text-ouro-200">
            🏆 Conquistas <span className="font-corpo text-sm font-normal text-texto-suave">({conquistas.filter((c) => c.ok).length}/{conquistas.length})</span>
          </h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {conquistas.map((c) => (
              <li
                key={c.id}
                className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${c.ok ? 'border-ouro-400/50 bg-ouro-500/10' : 'border-noite-700 opacity-50 grayscale'}`}
                title={c.descricao}
              >
                <span className="text-2xl">{c.icone}</span>
                <span className="min-w-0">
                  <span className={`block truncate text-sm font-semibold ${c.ok ? 'text-ouro-200' : ''}`}>{c.nome}</span>
                  <span className="block truncate text-xs text-texto-suave">{c.ok ? '✅ conquistada' : c.descricao}</span>
                </span>
              </li>
            ))}
          </ul>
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

const NIVEL_REPUTACAO = ['', 'Odiado', 'Hostil', 'Inimigo', 'Neutro', 'Amigável', 'Honrado', 'Reverenciado', 'Exaltado'];

/** Moedas ganhas (ou gastas) numa sessão; "—" nas sessões de antes do addon 1.41 */
function moedasSessao(cobre: number | undefined): string {
  if (cobre == null) return '—';
  if (cobre === 0) return '0';
  return `${cobre > 0 ? '+' : '−'}${formatarDinheiro(Math.abs(cobre))}`;
}

function RelatorioSessoes() {
  const p = usePersonagem()!;
  const sessoes = [...(p.jogo?.sessoes ?? [])].reverse().slice(0, 10);
  const reps = (p.jogo?.reputacoes ?? []).filter((r) => r.max > 0).sort((a, b) => b.nivel - a.nivel || b.valor - a.valor).slice(0, 8);
  const duracaoMin = (s: { inicio: string; fim: string }) => Math.max(1, Math.round((new Date(s.fim).getTime() - new Date(s.inicio).getTime()) / 60000));

  return (
    <section className="moldura rounded-2xl p-5 md:col-span-3">
      <h2 className="font-titulo text-lg font-bold text-ouro-200">
        ⏱️ Sessões de jogo <span className="font-corpo text-sm font-normal text-texto-suave">· 💀 {p.jogo?.mortesTotal ?? 0} mortes no total</span>
      </h2>
      <div className="mt-3 grid gap-5 lg:grid-cols-3">
        <div className="overflow-x-auto lg:col-span-2">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-texto-suave uppercase">
                <th className="py-1">Quando</th>
                <th>Tempo</th>
                <th className="text-right">XP</th>
                <th className="text-right">XP/h</th>
                <th className="text-right" title="Do Contador de XP: só o tempo caçando, sem paradas">XP/h caçando</th>
                <th className="text-right">Moedas</th>
                <th className="text-right">Moedas/h</th>
                <th className="text-right">Quests</th>
                <th className="text-right">Mortes</th>
                <th className="text-right">Nível</th>
              </tr>
            </thead>
            <tbody>
              {sessoes.map((s) => {
                const min = duracaoMin(s);
                return (
                  <tr key={s.inicio} className="border-t border-noite-700">
                    <td className="py-1.5">
                      {new Date(s.inicio).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                      {s.zona && <span className="block text-xs text-texto-suave">{s.zona}</span>}
                    </td>
                    <td>{min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}min` : `${min} min`}</td>
                    <td className="text-right text-[#c9a6ff]">{s.xp.toLocaleString('pt-BR')}</td>
                    <td className="text-right">{Math.round((s.xp / min) * 60).toLocaleString('pt-BR')}</td>
                    <td className="text-right text-[#c9a6ff]">{s.xpHoraCaca ? s.xpHoraCaca.toLocaleString('pt-BR') : '—'}</td>
                    <td className={`text-right ${(s.ouro ?? 0) < 0 ? 'text-st-perigo' : 'text-ouro-300'}`}>{moedasSessao(s.ouro)}</td>
                    <td className="text-right">{s.ouro == null || min < 5 ? '—' : moedasSessao(Math.round((s.ouro / min) * 60))}</td>
                    <td className="text-right">{s.quests}</td>
                    <td className={`text-right ${s.mortes ? 'text-st-perigo' : ''}`}>{s.mortes}</td>
                    <td className="text-right">{s.nivelIni === s.nivelFim ? s.nivelFim : `${s.nivelIni} → ${s.nivelFim}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div>
          <div className="text-sm font-semibold">🤝 Reputações</div>
          {reps.length === 0 ? (
            <p className="mt-1 text-sm text-texto-suave">Nenhuma ainda.</p>
          ) : (
            <ul className="mt-2 space-y-2 text-sm">
              {reps.map((r) => (
                <li key={r.nome}>
                  <div className="flex justify-between">
                    <span>{r.nome}</span>
                    <span className="text-xs text-texto-suave">{NIVEL_REPUTACAO[r.nivel] ?? r.nivel}</span>
                  </div>
                  <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-noite-700">
                    <div className="h-full rounded-full bg-st-concluida" style={{ width: `${Math.min(100, (r.valor / r.max) * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

function DoJogo() {
  const p = usePersonagem()!;
  const dados = useLoja((s) => s.dados)!;
  const j = p.jogo!;
  const idsMapa = new Set(dados.quests.map((q) => q.wowheadId ?? Number(q.id.slice(1))));
  const diarioFora = j.diario.filter((q) => !idsMapa.has(q.id));
  const profs = j.profissoes.filter((x) => x.maximo > 1);

  return (
    <section className="moldura rounded-2xl p-5 md:col-span-3">
      <h2 className="font-titulo text-lg font-bold text-ouro-200">
        🎮 Direto do jogo <span className="font-corpo text-sm font-normal text-texto-suave">(dados de {tempoAtras(j.fotoEm)} · /reload no jogo atualiza)</span>
      </h2>
      <div className="mt-3 grid gap-4 md:grid-cols-3">
        <ul className="space-y-1 text-sm">
          <li>💰 Dinheiro: <strong className="text-ouro-300">{formatarDinheiro(j.dinheiroCobre)}</strong></li>
          <li>😴 XP descansado: <strong className="text-alianca-300">{j.xpDescansado.toLocaleString('pt-BR')}</strong></li>
          <li>📍 Onde parou: {j.zona}{j.subzona ? ` · ${j.subzona}` : ''}</li>
          <li>🪨 Pedra de Regresso: {j.pedra || '?'}</li>
          <li>✅ Quests concluídas no jogo: {j.totalConcluidas}</li>
          <li>🌳 Talentos: {j.talentos.arvores.map((a) => `${a.nome} ${a.pontos}`).join(' · ') || '—'}{j.talentos.livres ? ` · ${j.talentos.livres} livre(s)` : ''}</li>
        </ul>
        <div className="text-sm">
          <div className="font-semibold">🔨 Profissões e habilidades</div>
          {profs.length ? (
            <ul className="mt-1 space-y-0.5 text-texto-suave">
              {profs.map((x) => (
                <li key={x.nome}>
                  {x.nome}: <span className="text-texto">{x.nivel}</span>/{x.maximo}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-texto-suave">Nenhuma ainda.</p>
          )}
        </div>
        <div className="text-sm">
          <div className="font-semibold">🗺️ Fora do mapa</div>
          <p className="mt-1 text-texto-suave">
            {diarioFora.length} no diário e {j.concluidasForaDoMapa.length} concluídas ainda não estão no mapa. Veja o quadro "O mapa pode crescer" abaixo.
          </p>
        </div>
      </div>
    </section>
  );
}

function TempoJogado({ minutos }: { minutos: number }) {
  const [editando, setEditando] = useState(false);
  const [horas, setHoras] = useState(String(Math.floor(minutos / 60)));
  const [mins, setMins] = useState(String(minutos % 60));
  const texto = minutos ? `${Math.floor(minutos / 60)}h ${minutos % 60}min` : '—';

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    const total = (Number(horas) || 0) * 60 + (Number(mins) || 0);
    await useLoja.getState().atualizarTempo(Math.max(0, Math.round(total)));
    setEditando(false);
  };

  return (
    <div className="moldura rounded-2xl p-5">
      <div className="text-xs font-semibold tracking-wider text-texto-suave uppercase">Tempo jogado</div>
      {editando ? (
        <form onSubmit={salvar} className="mt-2 flex items-end gap-2">
          <label className="text-xs text-texto-suave">
            Horas
            <input type="number" min={0} value={horas} onChange={(e) => setHoras(e.target.value)} className="mt-1 block w-20 rounded-lg border border-noite-600 bg-noite-900 px-2 py-1.5 text-texto" autoFocus />
          </label>
          <label className="text-xs text-texto-suave">
            Min
            <input type="number" min={0} max={59} value={mins} onChange={(e) => setMins(e.target.value)} className="mt-1 block w-16 rounded-lg border border-noite-600 bg-noite-900 px-2 py-1.5 text-texto" />
          </label>
          <button type="submit" className="rounded-lg bg-ouro-500 px-3 py-1.5 text-sm font-bold text-noite-950 hover:bg-ouro-400">
            Salvar
          </button>
        </form>
      ) : (
        <>
          <div className="font-titulo texto-ouro mt-1 text-4xl font-bold">{texto}</div>
          <button onClick={() => setEditando(true)} className="mt-1 text-sm text-alianca-300 hover:underline">
            ✏️ Atualizar (no jogo digite /played)
          </button>
        </>
      )}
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
