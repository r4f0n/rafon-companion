import { motion } from 'framer-motion';
import type { LocalNpc, Quest, StatusQuest } from '../../shared/types';
import { corDoNivel, dificuldade, ehSacerdote, formatarCoords, ICONE_TIPO, infoDificuldade, NOME_TIPO, STATUS_INFO, statusDe } from '../logica/quests';
import { useLoja, usePersonagem } from '../store';
import { NODE_H } from '../logica/layoutMapa';

function Secao({ icone, titulo, children }: { icone: string; titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2.5">
      <span className="w-5 shrink-0 text-center leading-6" aria-hidden>
        {icone}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[0.7rem] font-semibold tracking-wider text-ouro-300/80 uppercase">{titulo}</div>
        <div className="text-[0.9rem] leading-snug text-texto">{children}</div>
      </div>
    </div>
  );
}

function Local({ rotulo, l }: { rotulo: string; l: LocalNpc }) {
  return (
    <div>
      <span className="text-texto-suave">{rotulo}: </span>
      <strong>{l.nome}</strong>
      {l.nomeEn && <span className="text-texto-suave"> ({l.nomeEn})</span>}
      <div className="text-sm text-texto-suave">
        {l.zona}
        {l.local ? ` · ${l.local}` : ''} · <span className={l.coords ? 'text-alianca-300' : 'text-st-andamento'}>{formatarCoords(l.coords)}</span>
      </div>
    </div>
  );
}

const BOTOES: StatusQuest[] = ['nao_iniciada', 'andamento', 'concluida', 'pulada'];

export function CartaoQuest({ quest, cor }: { quest: Quest; cor: string }) {
  const p = usePersonagem();
  const dados = useLoja((s) => s.dados);
  const { mudarStatus, abrirQuest, focar, concluirAnteriores, setPedirMotivo } = useLoja.getState();
  const status = statusDe(p, quest.id);
  const nomeDe = (id: string) => dados?.quests.find((q) => q.id === id)?.nomePt;
  const motivo = p?.quests[quest.id]?.motivo;
  // "Bom para Sacerdote" e os motivos só valem para Sacerdote; em outra classe ficam neutros
  const sac = !p || ehSacerdote(p);
  const bomPara = (i: { bomParaSacerdote: boolean }) => sac && i.bomParaSacerdote;
  const melhorItem = quest.recompensas.itens.findIndex(bomPara);
  const noJogo = p?.jogo?.diario.find((d) => d.id === (quest.wowheadId ?? Number(quest.id.slice(1))));

  const clicarStatus = (s: StatusQuest) => {
    if (s === status) return;
    if (s === 'pulada') setPedirMotivo(quest.id);
    else void mudarStatus(quest.id, s);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.98 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className="moldura nodrag nopan nowheel absolute left-0 w-[400px] cursor-default rounded-2xl p-4"
      style={{ top: NODE_H + 10, borderTop: `3px solid ${cor}` }}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      role="dialog"
      aria-label={`Detalhes da quest ${quest.nomePt}`}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="font-titulo text-lg leading-tight font-bold text-ouro-200">{quest.nomePt}</div>
          <div className="text-sm text-texto-suave">
            {quest.nomeEn} ·{' '}
            <span className="font-bold" style={{ color: corDoNivel(quest.nivel, p?.nivel ?? 1) }}>
              Nível {quest.nivel}
            </span>{' '}
            · {ICONE_TIPO[quest.tipo]} {NOME_TIPO[quest.tipo]} ·{' '}
            {(() => {
              const n = dificuldade(quest, p?.nivel ?? 1);
              const i = infoDificuldade(n);
              return (
                <span className="font-bold" style={{ color: i.cor }} title="Dificuldade para o seu nível (1 a 10)">
                  💪 {n}/10 {i.nome}
                </span>
              );
            })()}
          </div>
        </div>
        <button
          onClick={() => abrirQuest(null)}
          className="rounded-lg px-2 py-1 text-texto-suave hover:bg-noite-700 hover:text-texto"
          aria-label="Fechar"
        >
          ✕
        </button>
      </div>

      {!quest.verificado ? (
        <div className="mt-3 rounded-lg border border-st-andamento/40 bg-st-andamento/10 px-3 py-2 text-sm text-st-andamento">
          ⚠️ Não verificado
          {quest.naoVerificado?.length ? `: ${quest.naoVerificado.join(', ')}` : ''}. Confira no jogo.
        </div>
      ) : (
        quest.naoVerificado?.length && (
          <div className="mt-3 text-xs text-st-andamento/90">⚠️ Detalhes a conferir: {quest.naoVerificado.join(', ')}</div>
        )
      )}

      <div className="mt-3 max-h-[46vh] space-y-3 overflow-y-auto pr-1">
        <Secao icone="🎯" titulo="Objetivo">
          {quest.objetivo}
        </Secao>
        <Secao icone="📍" titulo="Onde pegar / onde entregar">
          <div className="space-y-1.5">
            <Local rotulo="Pegar com" l={quest.quemDa} />
            <Local rotulo="Entregar para" l={quest.quemRecebe} />
          </div>
        </Secao>
        <Secao icone="⚔️" titulo="O que fazer">
          {quest.oQueFazer}
        </Secao>
        {noJogo && (
          <Secao icone="📋" titulo={`No seu diário do jogo${noJogo.completa ? ' · pronta para entregar!' : ''}`}>
            {noJogo.objetivos.length ? (
              <ul className="space-y-0.5">
                {noJogo.objetivos.map((o, i) => (
                  <li key={i} className={o.feito ? 'text-st-concluida' : ''}>
                    {o.feito ? '✅' : '⬜'} {o.texto}
                  </li>
                ))}
              </ul>
            ) : (
              <span className="text-texto-suave">Sem objetivos para contar: é só falar ou entregar.</span>
            )}
          </Secao>
        )}
        <Secao icone="🎁" titulo="Recompensa">
          <div>
            {quest.xp ? <strong className="text-alianca-300">{quest.xp} XP</strong> : <span className="text-st-andamento">XP ⚠️ não verificado</span>}
            {quest.recompensas.dinheiro && <span className="text-texto-suave"> · 💰 {quest.recompensas.dinheiro}</span>}
          </div>
          {quest.recompensas.itens.length > 0 && (
            <div className="mt-1">
              {quest.recompensas.escolha && <div className="text-sm text-texto-suave">Escolha 1:</div>}
              <ul className="space-y-0.5">
                {quest.recompensas.itens.map((item, i) => (
                  <li key={i} className="text-sm">
                    {bomPara(item) ? '✅' : '▫️'} <span className={bomPara(item) ? 'font-semibold' : 'text-texto-suave'}>{item.nome}</span>
                    <span className="text-texto-suave"> · {item.tipo}</span>
                    {i === melhorItem && quest.recompensas.escolha && (
                      <span className="ml-1 rounded bg-st-concluida/20 px-1.5 text-[0.7rem] font-bold text-st-concluida">PEGUE ESTE</span>
                    )}
                    {sac && item.motivo && <div className="pl-6 text-xs text-texto-suave">{item.motivo}</div>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Secao>
        {quest.dica && (
          <Secao icone="💡" titulo="Dica">
            {quest.dica}
          </Secao>
        )}
        {quest.cuidado && (
          <Secao icone="⚠️" titulo="Cuidado">
            {quest.cuidado}
          </Secao>
        )}
        {(quest.preRequisitos.length > 0 || quest.proximas.length > 0) && (
          <Secao icone="🔗" titulo="Liga com">
            <div className="flex flex-wrap items-center gap-1.5 text-sm">
              {quest.preRequisitos.length > 0 && <span className="text-texto-suave">Antes:</span>}
              {quest.preRequisitos.map((id) => (
                <ChipQuest key={id} id={id} nome={nomeDe(id)} onIr={focar} />
              ))}
              {quest.proximas.length > 0 && <span className="text-texto-suave">Depois:</span>}
              {quest.proximas.map((id) => (
                <ChipQuest key={id} id={id} nome={nomeDe(id)} onIr={focar} />
              ))}
            </div>
          </Secao>
        )}
        {status === 'pulada' && motivo && (
          <Secao icone="⏭️" titulo="Por que pulei">
            {motivo}
          </Secao>
        )}
      </div>

      <div className="mt-4 grid grid-cols-4 gap-1.5" role="group" aria-label="Marcar status">
        {BOTOES.map((s) => {
          const info = STATUS_INFO[s];
          const ativo = s === status;
          return (
            <button
              key={s}
              onClick={() => clicarStatus(s)}
              aria-pressed={ativo}
              className={`rounded-lg border px-1 py-1.5 text-xs leading-tight transition-colors ${
                ativo ? 'border-ouro-400 bg-noite-600 text-texto' : 'border-noite-600 text-texto-suave hover:border-noite-500 hover:bg-noite-700'
              }`}
            >
              <div className="text-base">{info.icone}</div>
              {info.nome.replace(' de propósito', '')}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        {quest.preRequisitos.length > 0 ? (
          <button onClick={() => void concluirAnteriores(quest.id)} className="text-alianca-300 hover:underline">
            ✔️ Já fiz todas as anteriores
          </button>
        ) : (
          <span />
        )}
        <span className="text-texto-suave">
          Fonte:{' '}
          {quest.fonte.slice(0, 2).map((url, i) => (
            <a key={url} href={url} target="_blank" rel="noreferrer" className="text-alianca-300 hover:underline">
              {i > 0 ? ', ' : ''}
              {new URL(url).hostname.replace('www.', '')} ↗
            </a>
          ))}
        </span>
      </div>
    </motion.div>
  );
}

function ChipQuest({ id, nome, onIr }: { id: string; nome?: string; onIr: (id: string) => void }) {
  if (!nome) {
    return <span className="rounded-full border border-noite-600 px-2 py-0.5 text-xs text-texto-suave">fora deste trecho</span>;
  }
  return (
    <button onClick={() => onIr(id)} className="rounded-full border border-alianca-500/50 bg-alianca-600/15 px-2 py-0.5 text-xs text-alianca-300 hover:bg-alianca-600/30">
      {nome}
    </button>
  );
}
