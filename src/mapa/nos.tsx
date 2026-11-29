import { memo } from 'react';
import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import { AnimatePresence } from 'framer-motion';
import type { DadosNoCadeia, DadosNoQuest, DadosNoRegiao, DadosNoZona } from '../logica/layoutMapa';
import { corDoNivel, ICONE_TIPO, STATUS_INFO, statusDe } from '../logica/quests';
import { useLoja, usePersonagem } from '../store';
import { CartaoQuest } from './CartaoQuest';

export const NoQuest = memo(function NoQuest({ data }: NodeProps<Node<DadosNoQuest>>) {
  const { quest, cor, ehProximo } = data;
  const p = usePersonagem();
  const aberta = useLoja((s) => s.questAberta === quest.id);
  const status = statusDe(p, quest.id);
  const info = STATUS_INFO[status];
  const feita = status === 'concluida' || status === 'pulada';
  const nivel = p?.nivel ?? 1;

  return (
    <div className="relative" style={{ width: 260, height: 64 }}>
      <Handle type="target" position={Position.Left} />
      <div
        className={`flex h-full items-center gap-3 rounded-xl border px-3 transition-[transform,background-color,opacity] duration-200 hover:-translate-y-0.5 ${
          ehProximo ? 'brilho-atual' : ''
        }`}
        style={{
          background: feita
            ? 'linear-gradient(180deg, rgb(17 27 56 / 0.75), rgb(10 17 34 / 0.85))'
            : 'linear-gradient(180deg, rgb(26 39 73 / 0.98), rgb(13 21 48 / 0.98))',
          borderColor: aberta || ehProximo ? 'var(--color-ouro-300)' : `${cor}88`,
          borderLeft: `4px solid ${cor}`,
          opacity: feita && !aberta ? 0.72 : 1,
        }}
        title={`${quest.nomePt} (${quest.nomeEn})`}
      >
        <span className="text-xl leading-none" aria-hidden>
          {ICONE_TIPO[quest.tipo]}
        </span>
        <div className="min-w-0 flex-1">
          <div className={`truncate text-[0.92rem] font-semibold ${feita ? 'text-texto-suave line-through decoration-1' : 'text-texto'}`}>
            {quest.nomePt}
          </div>
          <div className="flex items-center gap-2 text-xs text-texto-suave">
            <span className="font-bold" style={{ color: corDoNivel(quest.nivel, nivel) }}>
              [{quest.nivel}]
            </span>
            {quest.classe === 'sacerdote' && <span title="Quest de Sacerdote">✨ Sacerdote</span>}
            {quest.equipamentoUtil && <span title="Dá equipamento útil">🛡️</span>}
            {!quest.verificado && (
              <span title="Dados não verificados" className="text-st-andamento">
                ⚠️
              </span>
            )}
          </div>
        </div>
        <span className="text-lg leading-none" title={info.nome} aria-label={info.nome}>
          {info.icone}
        </span>
      </div>
      {ehProximo && (
        <span className="absolute -top-3 left-4 rounded-full bg-ouro-400 px-2 py-0.5 text-[0.65rem] font-bold tracking-wide text-noite-950 uppercase shadow">
          Próximo passo
        </span>
      )}
      <Handle type="source" position={Position.Right} />
      <AnimatePresence>{aberta && <CartaoQuest quest={quest} cor={cor} />}</AnimatePresence>
    </div>
  );
});

export const NoZona = memo(function NoZona({ data }: NodeProps<Node<DadosNoZona>>) {
  const { zona, total, feitas, largura, altura } = data;
  const pct = total ? Math.round((feitas / total) * 100) : 0;
  return (
    <div
      className="rounded-3xl border border-ouro-500/25"
      style={{
        width: largura,
        height: altura,
        background: 'linear-gradient(180deg, rgb(17 27 56 / 0.55), rgb(10 17 34 / 0.35))',
        boxShadow: 'inset 0 1px 0 rgb(240 212 138 / 0.06)',
      }}
    >
      <div className="flex items-start justify-between gap-6 px-7 pt-5">
        <div>
          <div className="font-titulo texto-ouro text-2xl font-bold">
            {zona.nomePt}
            {zona.nomeEn && zona.nomeEn !== zona.nomePt && (
              <span className="ml-2 font-corpo text-sm font-normal text-texto-suave">({zona.nomeEn})</span>
            )}
          </div>
          <div className="mt-0.5 text-sm text-texto-suave">
            Níveis {zona.niveis[0]}–{zona.niveis[1]} · {zona.descricao}
            {zona.opcional && <span className="ml-2 text-st-andamento">· opcional</span>}
          </div>
        </div>
        {total > 0 && (
          <div className="min-w-44 text-right">
            <div className="text-sm text-texto-suave">
              {feitas}/{total} quests · <span className="text-ouro-300">{pct}%</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-noite-700">
              <div className="h-full rounded-full bg-st-concluida" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}
      </div>
      {total === 0 && (
        <div className="px-7 pt-4 text-sm text-texto-suave">
          🗺️ Próximo trecho do roteiro. Peça para eu montar as quests desta zona quando chegar a hora.
        </div>
      )}
    </div>
  );
});

export const NoCadeia = memo(function NoCadeia({ data }: NodeProps<Node<DadosNoCadeia>>) {
  const { cadeia, cor, altura } = data;
  return (
    <div className="flex items-center" style={{ width: 186, height: Math.max(altura, 64) }}>
      <div className="h-full w-1 rounded-full" style={{ background: cor, opacity: 0.8 }} />
      <div className="pl-3">
        <div className="text-sm leading-tight font-semibold" style={{ color: cor }}>
          {cadeia.nomePt}
        </div>
        <div className="mt-0.5 text-[0.7rem] tracking-wider text-texto-suave uppercase">
          {cadeia.principal ? 'Cadeia principal' : 'Secundária'}
        </div>
      </div>
    </div>
  );
});

export const NoRegiao = memo(function NoRegiao({ data }: NodeProps<Node<DadosNoRegiao>>) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-3xl">🌍</span>
      <div>
        <div className="font-titulo text-3xl font-bold text-ouro-200">{data.nome}</div>
        <div className="text-sm text-texto-suave">({data.nomeEn})</div>
      </div>
    </div>
  );
});

export const tiposDeNo = { quest: NoQuest, zona: NoZona, cadeia: NoCadeia, regiao: NoRegiao };
