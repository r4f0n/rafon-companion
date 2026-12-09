import { memo } from 'react';
import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import { AnimatePresence } from 'framer-motion';
import type { StatusQuest } from '../../shared/types';
import { NODE_H, NODE_W, type DadosNoCadeia, type DadosNoQuest, type DadosNoRegiao, type DadosNoZona } from '../logica/layoutMapa';
import { corDoNivel, dificuldade, ehSacerdote, ICONE_TIPO, infoDificuldade, NOME_CLASSE, NOME_TIPO, resumoRecompensa, STATUS_INFO, statusDe } from '../logica/quests';
import { useLoja, usePersonagem } from '../store';
import { CartaoQuest } from './CartaoQuest';

const BOTOES_STATUS: StatusQuest[] = ['nao_iniciada', 'andamento', 'concluida', 'pulada'];
const ROTULO_CURTO: Record<StatusQuest, string> = {
  nao_iniciada: 'A fazer',
  andamento: 'Fazendo',
  concluida: 'Feita',
  pulada: 'Pular',
};

export const NoQuest = memo(function NoQuest({ data }: NodeProps<Node<DadosNoQuest>>) {
  const { quest, cor, ehProximo, passo } = data;
  const p = usePersonagem();
  const aberta = useLoja((s) => s.questAberta === quest.id);
  const status = statusDe(p, quest.id);
  const feita = status === 'concluida';
  const pulada = status === 'pulada';
  const nivel = p?.nivel ?? 1;
  // "Rota" = principal ou pré-requisito de uma principal (shared/rota.ts)
  const principal = passo !== null && !pulada;
  const premio = resumoRecompensa(quest, !p || ehSacerdote(p));
  const destaque = aberta || ehProximo;
  const dif = dificuldade(quest, nivel);
  const infoDif = infoDificuldade(dif);
  // Visuais: feita (verde), rota a fazer (dourado forte), secundária ou pulada (apagada)
  const apagada = !destaque && ((!feita && !principal) || pulada);

  const marcar = (e: React.MouseEvent, s: StatusQuest) => {
    e.stopPropagation(); // não abre/fecha o cartão
    if (s === status) return;
    if (s === 'pulada') useLoja.getState().setPedirMotivo(quest.id);
    else void useLoja.getState().mudarStatus(quest.id, s);
  };

  return (
    <div className="relative" style={{ width: NODE_W, height: NODE_H }}>
      <Handle type="target" position={Position.Left} />
      <div
        className={`flex h-full flex-col gap-1.5 rounded-xl border px-3 pt-2 pb-2 transition-[transform,background-color,opacity] duration-200 hover:-translate-y-0.5 hover:opacity-100 ${
          ehProximo ? 'brilho-atual' : ''
        } ${apagada ? 'opacity-45' : feita && !aberta ? 'opacity-90' : 'opacity-100'}`}
        style={{
          background: feita
            ? 'linear-gradient(180deg, rgb(24 70 46 / 0.95), rgb(12 36 28 / 0.95))'
            : principal
              ? 'linear-gradient(180deg, rgb(74 60 26 / 0.98), rgb(24 24 38 / 0.98) 60%)'
              : 'linear-gradient(180deg, rgb(22 30 52 / 0.95), rgb(13 19 38 / 0.95))',
          borderColor: destaque
            ? 'var(--color-ouro-300)'
            : feita
              ? 'rgb(95 208 122 / 0.55)'
              : principal
                ? 'rgb(227 189 92 / 0.95)'
                : 'rgb(80 96 130 / 0.45)',
          borderLeft: `4px solid ${feita ? '#5fd07a' : principal ? '#e3bd5c' : `${cor}80`}`,
          boxShadow: principal && !feita && !ehProximo ? '0 0 18px rgb(227 189 92 / 0.35)' : undefined,
        }}
        title={`${quest.nomePt} (${quest.nomeEn})${principal ? ` · Rota principal, passo ${passo}` : ' · Secundária (opcional)'}`}
      >
        {/* Linha 1: estrela, tipo, nome (até 2 linhas) e nível */}
        <div className="flex items-start gap-2">
          {feita && (
            <span className="text-base leading-5" title="Já feita" aria-label="Já feita">
              ✅
            </span>
          )}
          {quest.principal && !feita && (
            <span className="text-base leading-5 text-ouro-300" title="Quest principal" aria-label="Quest principal">
              ⭐
            </span>
          )}
          <span className="text-base leading-5" aria-hidden title={NOME_TIPO[quest.tipo]}>
            {ICONE_TIPO[quest.tipo]}
          </span>
          <div
            className={`line-clamp-2 min-w-0 flex-1 text-[0.9rem] leading-5 font-semibold ${
              feita ? 'text-st-concluida' : principal ? 'text-ouro-200' : 'text-texto-suave'
            }`}
          >
            {quest.nomePt}
          </div>
          <span className="rounded-md bg-noite-950/60 px-1.5 text-xs leading-5 font-bold" style={{ color: corDoNivel(quest.nivel, nivel) }}>
            {quest.nivel}
          </span>
        </div>

        {/* Linha 2: dificuldade, XP, dinheiro e item */}
        <div className="flex min-w-0 flex-wrap items-center gap-1 text-[0.72rem] leading-none">
          <Chip cor="" titulo={`Dificuldade para o seu nível: ${dif}/10 (${infoDif.nome}). 1 = muito fácil, 10 = muito difícil`}>
            <span style={{ color: infoDif.cor }}>💪 {dif}/10</span>
          </Chip>
          <Chip cor="text-[#c9a6ff]" titulo="Experiência ao concluir">
            {quest.xp ? `+${quest.xp.toLocaleString('pt-BR')} XP` : 'XP ⚠️'}
          </Chip>
          {quest.recompensas.dinheiro && (
            <Chip cor="text-ouro-300" titulo="Dinheiro">
              💰 {encurtarDinheiro(quest.recompensas.dinheiro)}
            </Chip>
          )}
          {quest.classe && (
            <Chip cor="text-texto" titulo={`Quest de ${NOME_CLASSE[quest.classe] ?? quest.classe}`}>
              ✨ {NOME_CLASSE[quest.classe] ?? quest.classe}
            </Chip>
          )}
          {!quest.verificado && (
            <Chip cor="text-st-andamento" titulo="Dados não verificados">
              ⚠️
            </Chip>
          )}
        </div>
        {premio && (
          <div
            className={`truncate text-[0.72rem] leading-4 ${premio.bom ? 'text-st-concluida' : 'text-texto-suave'}`}
            title={premio.titulo}
          >
            🎁 {premio.texto}
          </div>
        )}

        {/* Linha 3: botões de status */}
        <div className="mt-auto grid grid-cols-4 gap-1" role="group" aria-label={`Status de ${quest.nomePt}`}>
          {BOTOES_STATUS.map((s) => {
            const info = STATUS_INFO[s];
            const ativo = s === status;
            return (
              <button
                key={s}
                onClick={(e) => marcar(e, s)}
                onDoubleClick={(e) => e.stopPropagation()}
                aria-pressed={ativo}
                aria-label={info.nome}
                title={info.nome}
                className={`flex items-center justify-center gap-1 rounded-md border px-0.5 py-0.5 text-[0.68rem] leading-5 font-semibold whitespace-nowrap transition-colors ${
                  ativo
                    ? 'border-ouro-400 bg-noite-600 text-texto'
                    : 'border-noite-600/70 text-texto-suave opacity-75 hover:border-noite-500 hover:bg-noite-700 hover:opacity-100'
                }`}
              >
                <span className="text-[0.75rem]">{info.icone}</span>
                {ROTULO_CURTO[s]}
              </button>
            );
          })}
        </div>
      </div>
      {passo !== null && (
        <span
          className={`absolute -top-3 left-3 rounded-full border px-2 py-0.5 text-[0.65rem] font-bold tracking-wide uppercase shadow ${
            feita ? 'border-st-concluida/60 bg-noite-900 text-st-concluida' : 'border-ouro-300 bg-noite-900 text-ouro-200'
          }`}
          title="Passo da rota principal"
        >
          Rota {passo}
        </span>
      )}
      {ehProximo && (
        <span className="absolute -top-3 right-4 rounded-full bg-ouro-400 px-2 py-0.5 text-[0.65rem] font-bold tracking-wide text-noite-950 uppercase shadow">
          Próximo passo
        </span>
      )}
      <Handle type="source" position={Position.Right} />
      <AnimatePresence>{aberta && <CartaoQuest quest={quest} cor={cor} />}</AnimatePresence>
    </div>
  );
});

function Chip({ children, cor, titulo }: { children: React.ReactNode; cor: string; titulo: string }) {
  return (
    <span className={`rounded-md border border-noite-600/70 bg-noite-950/50 px-1.5 py-1 font-semibold whitespace-nowrap ${cor}`} title={titulo}>
      {children}
    </span>
  );
}

/** "1 prata 50 cobre" → "1p 50c" */
function encurtarDinheiro(texto: string): string {
  return texto
    .replace(/\s*ouro/gi, 'o')
    .replace(/\s*pratas?/gi, 'p')
    .replace(/\s*cobres?/gi, 'c');
}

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
          {cadeia.principal ? 'Rota principal' : 'Secundária (opcional)'}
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
