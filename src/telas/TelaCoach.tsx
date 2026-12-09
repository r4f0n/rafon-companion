import { useMemo, useState } from 'react';
import {
  calcularAlertas,
  checklistGrupo,
  formatarCobre,
  magiasDaClasse,
  magiasPendentes,
  nomeTalento,
  pontosDeTalento,
} from '../logica/coach';
import { ATRIBUTOS, avaliarItem, sugestoesEquipamento, TIPOS_ITEM } from '../logica/evolucao';
import { ehSacerdote, formatarCoords } from '../logica/quests';
import { ListaAlertas } from '../componentes/ListaAlertas';
import { useLoja, usePersonagem } from '../store';

function Secao({ id, icone, titulo, children, largo }: { id: string; icone: string; titulo: string; children: React.ReactNode; largo?: boolean }) {
  return (
    <section id={id} className={`moldura scroll-mt-20 rounded-2xl p-5 ${largo ? 'lg:col-span-2' : ''}`}>
      <h2 className="font-titulo flex items-center gap-2 text-lg font-bold text-ouro-200">
        <span>{icone}</span>
        {titulo}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

const ATALHOS = [
  ['alertas', '🚨 Alertas'],
  ['treinador', '📖 Treinador'],
  ['talentos', '🌳 Talentos'],
  ['viagem', '🪨 Pedra e voos'],
  ['equipamento-quests', '🧥 Meu equipamento'],
  ['equipamento', '🛡️ Esse item serve?'],
  ['profissoes', '🔨 Profissões'],
  ['gold', '💰 Ouro'],
  ['grupo', '👥 Guild e grupo'],
] as const;

export function TelaCoach() {
  const dados = useLoja((s) => s.dados)!;
  const p = usePersonagem()!;
  const coach = dados.coach;
  const alertas = useMemo(() => calcularAlertas(dados, p), [dados, p]);
  const acao = useLoja.getState().coach;

  if (!coach) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-texto-suave">
        Os dados do Coach (magias, talentos e guia) ainda não estão na pasta data/meta.
      </div>
    );
  }

  const pendentes = new Set(magiasPendentes(dados, p).map((m) => m.spellId ?? m.nomePt + m.grau));
  const daClasse = magiasDaClasse(dados, p);
  const magiasVisiveis = (daClasse?.magias ?? []).filter((m) => m.nivel <= p.nivel + 6).sort((a, b) => a.nivel - b.nivel);
  const pontos = pontosDeTalento(dados, p);
  const gastos = p.coach.talentosGastos;
  const build = coach.talentos.buildSolo;
  // Talentos, equipamento e checklist de grupo ainda são só de Sacerdote; o treinador já tem Sacerdote e Bruxo
  const sac = ehSacerdote(p);
  const soSacerdote = new Set(['talentos', 'equipamento-quests', 'equipamento', 'grupo']);
  const atalhos = ATALHOS.filter(([id]) => (id === 'treinador' ? !!daClasse : sac || !soSacerdote.has(id)));

  return (
    <div className="h-full overflow-y-auto">
      <div className="sticky top-0 z-10 flex flex-wrap gap-2 border-b border-ouro-500/15 bg-noite-900/95 px-6 py-3 backdrop-blur">
        <h1 className="font-titulo mr-3 text-xl font-bold text-ouro-200">🦉 Rafon Coach</h1>
        {atalhos.map(([id, nome]) => (
          <a key={id} href={`#${id}`} className="rounded-full border border-noite-600 px-3 py-1 text-xs text-texto-suave hover:border-ouro-400 hover:text-texto">
            {nome}
          </a>
        ))}
      </div>

      <div className="mx-auto grid max-w-6xl gap-5 p-6 lg:grid-cols-2">
        <Secao id="alertas" icone="🚨" titulo="Alertas agora" largo>
          <ListaAlertas alertas={alertas} />
        </Secao>

        {!sac && (
          <Secao id="classe" icone="🧙" titulo={`Coach de ${p.classe}`} largo>
            <p className="text-sm text-texto-suave">
              {daClasse ? (
                <>
                  O <strong className="text-texto">Treinador de {p.classe}</strong> e as missões de classe no mapa já estão aqui. Talentos e build, "esse item serve?" e
                  checklist de grupo ainda são só de Sacerdote e chegam numa próxima versão.
                </>
              ) : (
                <>
                  As partes do Coach que dependem da classe (magias do treinador, talentos e build, "esse item serve?" e checklist de grupo) ainda são só de Sacerdote. As de{' '}
                  <strong className="text-texto">{p.classe}</strong> chegam numa próxima versão.
                </>
              )}{' '}
              Também valem os alertas, a Pedra de Regresso, os pontos de voo, as profissões e as dicas de ouro.
            </p>
          </Secao>
        )}

        {daClasse && (
        <Secao id="treinador" icone="📖" titulo={`Treinador de ${p.classe}`}>
          <div className="space-y-1 text-sm text-texto-suave">
            {daClasse.treinadores.map((t) => (
              <div key={t.nome}>
                🧙 <strong className="text-texto">{t.nome}</strong> · {t.zona}
                {t.local ? ` · ${t.local}` : ''} · <span className="text-alianca-300">{formatarCoords(t.coords)}</span>
              </div>
            ))}
          </div>
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-texto-suave uppercase">
                <th className="py-1">Nível</th>
                <th>Magia</th>
                <th className="text-right">Custo</th>
                <th className="text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {magiasVisiveis.map((m) => {
                const chave = m.spellId ?? m.nomePt + m.grau;
                const futura = m.nivel > p.nivel;
                const pendente = pendentes.has(chave);
                return (
                  <tr key={`${chave}-${m.nivel}`} className={`border-t border-noite-700 ${futura ? 'opacity-50' : ''}`} title={m.descricao}>
                    <td className="py-1.5 font-bold text-ouro-300">{m.nivel}</td>
                    <td>
                      {m.essencial && '⭐ '}
                      {m.nomePt}
                      {m.grau ? <span className="text-texto-suave"> ({m.grau})</span> : null}
                      {m.naoTreinador && <span className="ml-1 text-xs text-texto-suave">· {m.comoAprende ?? 'talento'}</span>}
                      {!m.verificado && <span title="Não verificado"> ⚠️</span>}
                    </td>
                    <td className="text-right text-texto-suave">{m.custoCobre !== null ? formatarCobre(m.custoCobre) : (m.custo ?? '⚠️')}</td>
                    <td className="text-right">{m.naoTreinador ? '—' : futura ? '⏳' : pendente ? '🔴' : '✅'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="mt-3 flex items-center gap-2 text-sm">
            <button onClick={() => void acao({ nivelTreinado: p.nivel }, 'Treinador em dia! 📖')} className="rounded-lg bg-ouro-500 px-3 py-1.5 font-bold text-noite-950 hover:bg-ouro-400">
              ✔️ Treinei tudo até o nível {p.nivel}
            </button>
            {p.coach.nivelTreinado > 0 && <span className="text-xs text-texto-suave">Último treino: nível {p.coach.nivelTreinado}</span>}
          </div>
        </Secao>
        )}

        {sac && (
        <Secao id="talentos" icone="🌳" titulo="Talentos: Varinha + Defesa (solo)">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>
              Pontos ganhos: <strong className="text-ouro-300">{pontos}</strong>
            </span>
            <span>
              Gastos: <strong className="text-ouro-300">{gastos}</strong>
            </span>
            <span className="ml-auto flex gap-1">
              <button
                onClick={() => void acao({ talentosGastos: Math.max(0, gastos - 1) })}
                className="rounded-lg border border-noite-600 px-2.5 py-1 hover:bg-noite-700"
                aria-label="Um ponto a menos"
              >
                −1
              </button>
              <button
                onClick={() => void acao({ talentosGastos: Math.min(pontos, gastos + 1) })}
                className="rounded-lg border border-noite-600 px-2.5 py-1 hover:bg-noite-700"
                aria-label="Um ponto a mais"
              >
                +1
              </button>
            </span>
          </div>
          <ol className="mt-3 max-h-80 space-y-1 overflow-y-auto pr-1 text-sm">
            {build.map((ps, i) => {
              const feito = i < gastos;
              const agora = i >= gastos && i < pontos;
              return (
                <li
                  key={i}
                  className={`flex gap-2 rounded-lg px-2 py-1 ${agora ? 'border border-ouro-400/60 bg-ouro-500/10' : ''} ${feito ? 'text-texto-suave line-through' : ''} ${
                    ps.nivel > p.nivel ? 'opacity-50' : ''
                  }`}
                  title={ps.motivo}
                >
                  <span className="w-8 shrink-0 font-bold text-ouro-300">{ps.nivel}</span>
                  <span className="flex-1">
                    {nomeTalento(dados, ps.talentoId)} <span className="text-texto-suave">({ps.ponto})</span>
                    {ps.motivo && !feito && <span className="block text-xs text-texto-suave no-underline">{ps.motivo}</span>}
                  </span>
                  <span>{feito ? '✅' : agora ? '👉' : ''}</span>
                </li>
              );
            })}
          </ol>
          {coach.talentos.naoVerificado?.length ? (
            <details className="mt-2 text-xs text-st-andamento">
              <summary className="cursor-pointer">⚠️ {coach.talentos.naoVerificado.length} pontos a conferir nesta build</summary>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-texto-suave">
                {coach.talentos.naoVerificado.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </details>
          ) : null}
          <p className="mt-2 text-xs text-texto-suave">
            Fonte: árvore de talentos lida do seu jogo pelo addon (o WoW Forever tem talentos diferentes do Classic). A ordem é uma sugestão do app ⚠️: não existe guia oficial de Sacerdote para o Forever. No jogo, abra a janela de Talentos: o addon mostra o próximo ponto do lado e faz o ícone brilhar.
          </p>
        </Secao>
        )}

        <Secao id="viagem" icone="🪨" titulo="Pedra de Regresso e pontos de voo">
          <label className="block text-sm">
            Minha Pedra de Regresso está em:
            <select
              value={p.coach.pedraRegresso ?? ''}
              onChange={(e) => void acao({ pedraRegresso: e.target.value || null }, 'Pedra de Regresso marcada.')}
              className="mt-1 block w-full rounded-lg border border-noite-600 bg-noite-900 px-3 py-2 focus:border-ouro-400 focus:outline-none"
            >
              <option value="">— escolha a estalagem —</option>
              {coach.guia.estalagens.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nome} · {e.zona}
                </option>
              ))}
            </select>
          </label>
          <div className="mt-4 text-sm font-semibold">Pontos de voo que já tenho:</div>
          <ul className="mt-2 space-y-1.5 text-sm">
            {coach.guia.pontosDeVoo.map((v) => {
              const tem = p.coach.pontosDeVoo.includes(v.id);
              return (
                <li key={v.id}>
                  <label className="flex cursor-pointer items-start gap-2">
                    <input
                      type="checkbox"
                      checked={tem}
                      onChange={() => void acao({ pontoDeVoo: { id: v.id, tem: !tem } })}
                      className="mt-1 accent-[var(--color-ouro-400)]"
                    />
                    <span>
                      🦅 <strong>{v.nome}</strong> <span className="text-texto-suave">· {v.npc.nome} · {formatarCoords(v.npc.coords)}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </Secao>

        {sac && <CoachEquipamento />}

        {sac && <AvaliadorEquipamento />}

        <Secao id="profissoes" icone="🔨" titulo="Profissões">
          <ul className="space-y-2 text-sm">
            {[...coach.guia.profissoes]
              .sort((a, b) => Number(b.recomendada) - Number(a.recomendada) || a.tipo.localeCompare(b.tipo))
              .map((pr) => (
                <li key={pr.id} className={`rounded-lg border px-3 py-2 ${pr.recomendada ? 'border-st-concluida/40 bg-st-concluida/5' : 'border-noite-700'}`}>
                  <div className="font-semibold">
                    {pr.recomendada ? '✅ ' : ''}
                    {pr.nomePt} <span className="text-xs font-normal text-texto-suave">({pr.nomeEn}) · {pr.tipo === 'principal' ? 'principal' : 'secundária'}</span>
                  </div>
                  <div className="text-texto-suave">{pr.motivo}</div>
                  {pr.treinador && (
                    <div className="text-xs text-texto-suave">
                      Treinador: {pr.treinador.nome} · {pr.treinador.zona} · {formatarCoords(pr.treinador.coords)}
                    </div>
                  )}
                </li>
              ))}
          </ul>
        </Secao>

        <Secao id="gold" icone="💰" titulo="Ouro sem quebrar">
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            {coach.guia.dicasGold.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </Secao>

        {sac && (
        <Secao id="grupo" icone="👥" titulo="Checklist para guild e grupo" largo>
          <div className="grid gap-5 md:grid-cols-2">
            <ul className="space-y-1.5 text-sm">
              {checklistGrupo(dados).map((item) => {
                const ok = !!p.coach.feitos[item.id];
                return (
                  <li key={item.id}>
                    <label className="flex cursor-pointer items-start gap-2">
                      <input
                        type="checkbox"
                        checked={ok}
                        onChange={() => void acao(ok ? { desmarcarFeito: item.id } : { marcarFeito: item.id })}
                        className="mt-1 accent-[var(--color-ouro-400)]"
                      />
                      <span className={ok ? 'text-texto-suave line-through' : ''}>{item.texto}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
            <div className="text-sm">
              <div className="font-semibold text-ouro-300">{coach.talentos.buildCura.titulo}</div>
              <ol className="mt-1 list-decimal space-y-1 pl-5 text-texto-suave">
                {coach.talentos.buildCura.passos.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
              <div className="mt-3 rounded-lg border border-noite-700 p-3 text-xs text-texto-suave">
                🔄 <strong className="text-texto">Reset de talentos:</strong> {coach.talentos.reset.onde}. Custos: {coach.talentos.reset.custos.join(' → ')}.{' '}
                {coach.talentos.reset.observacao}
              </div>
            </div>
          </div>
        </Secao>
        )}
      </div>
    </div>
  );
}

function CoachEquipamento() {
  const dados = useLoja((s) => s.dados)!;
  const p = usePersonagem()!;
  const { focar } = useLoja.getState();
  const sugestoes = useMemo(() => sugestoesEquipamento(dados, p), [dados, p]);
  const equip = p.jogo?.equipamento;
  const fmt = (e: { int: number; esp: number; vig: number; armadura: number }) =>
    [e.int && `Int ${e.int}`, e.esp && `Esp ${e.esp}`, e.vig && `Vig ${e.vig}`, e.armadura && `Arm ${e.armadura}`].filter(Boolean).join(' · ') || 'sem atributos';

  return (
    <Secao id="equipamento-quests" icone="🧥" titulo="Seu equipamento x próximas recompensas" largo>
      {!equip ? (
        <p className="text-sm text-texto-suave">Ligue o addon (Config → Ligação com o jogo) para eu ver o que você está vestindo.</p>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <div className="text-sm font-semibold">Recompensas boas para você nas próximas quests</div>
            {sugestoes.length === 0 ? (
              <p className="mt-1 text-sm text-texto-suave">Nenhuma recompensa de equipamento no caminho agora.</p>
            ) : (
              <ul className="mt-2 space-y-1.5 text-sm">
                {sugestoes.map((s) => (
                  <li key={`${s.quest.id}-${s.item.nome}`} className="rounded-lg border border-noite-700 px-3 py-2">
                    <div>
                      ✅ <strong>{s.item.nome}</strong> <span className="text-texto-suave">· {s.item.tipo}</span>
                    </div>
                    <div className="text-xs text-texto-suave">
                      da quest{' '}
                      <button onClick={() => focar(s.quest.id)} className="text-alianca-300 hover:underline">
                        [{s.quest.nivel}] {s.quest.nomePt}
                      </button>
                    </div>
                    <div className="text-xs">
                      {s.vestido ? (
                        <>
                          Substitui: <span className="text-texto">{s.vestido.nome}</span> <span className="text-texto-suave">({fmt(s.vestido)})</span>
                        </>
                      ) : (
                        <span className="text-st-concluida">Lugar vazio hoje: vale muito a pena!</span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs text-texto-suave">No jogo, passe o mouse na recompensa: o addon compara os atributos com o que você veste.</p>
          </div>
          <div>
            <div className="text-sm font-semibold">Você está vestindo</div>
            <ul className="mt-2 space-y-0.5 text-sm">
              {equip.map((e) => (
                <li key={e.slot} className="flex justify-between gap-2 border-b border-noite-800 py-0.5">
                  <span className="text-texto-suave">{e.local}</span>
                  <span className="truncate text-right">
                    {e.nome} <span className="text-xs text-texto-suave">({fmt(e)})</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Secao>
  );
}

function AvaliadorEquipamento() {
  const [tipo, setTipo] = useState('');
  const [atributos, setAtributos] = useState<string[]>([]);
  const r = tipo ? avaliarItem(tipo, atributos) : null;
  const cor = r?.veredito === 'sim' ? 'border-st-concluida/50 bg-st-concluida/10' : r?.veredito === 'nao' ? 'border-st-perigo/50 bg-st-perigo/10' : 'border-st-andamento/50 bg-st-andamento/10';
  const icone = r?.veredito === 'sim' ? '✅' : r?.veredito === 'nao' ? '❌' : '⚠️';

  return (
    <Secao id="equipamento" icone="🛡️" titulo="Esse item serve para mim?">
      <label className="block text-sm">
        Tipo do item
        <select
          value={tipo}
          onChange={(e) => setTipo(e.target.value)}
          className="mt-1 block w-full rounded-lg border border-noite-600 bg-noite-900 px-3 py-2 focus:border-ouro-400 focus:outline-none"
        >
          <option value="">— escolha —</option>
          {TIPOS_ITEM.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nome}
            </option>
          ))}
        </select>
      </label>
      <div className="mt-3 text-sm">Atributos que aparecem no item:</div>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {ATRIBUTOS.map((a) => {
          const on = atributos.includes(a.id);
          return (
            <button
              key={a.id}
              onClick={() => setAtributos((l) => (on ? l.filter((x) => x !== a.id) : [...l, a.id]))}
              aria-pressed={on}
              className={`rounded-full border px-3 py-1 text-xs ${on ? 'border-ouro-400 bg-ouro-500/20 text-ouro-200' : 'border-noite-600 text-texto-suave hover:text-texto'}`}
            >
              {a.nome}
            </button>
          );
        })}
      </div>
      {r && (
        <div className={`mt-3 rounded-lg border px-3 py-2 text-sm ${cor}`} role="status">
          {icone} {r.texto}
        </div>
      )}
    </Secao>
  );
}
