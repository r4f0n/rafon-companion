import { useMemo, useState } from 'react';
import type { FichaJogo, PecaEquipada } from '../../shared/types';
import {
  analisarEquipamento,
  COR_QUALIDADE,
  corDaNota,
  nomeDoSlot,
  NOME_QUALIDADE,
  SLOTS_EQUIP,
  ultimasTrocas,
  type SlotAnalisado,
} from '../logica/equipamento';
import { sugestoesEquipamento } from '../logica/evolucao';
import { classeDe } from '../logica/quests';
import { tempoAtras } from '../componentes/LigacaoJogo';
import { useLoja, usePersonagem } from '../store';

const CLASSE_NOTA = { verde: 'text-st-concluida', amarelo: 'text-st-andamento', vermelho: 'text-st-perigo' } as const;
const FUNDO_NOTA = { verde: 'bg-st-concluida', amarelo: 'bg-st-andamento', vermelho: 'bg-st-perigo' } as const;

/** Nomes PT-BR dos atributos que o jogo devolve (GetItemStats) */
const NOME_ATRIBUTO: Record<string, string> = {
  ITEM_MOD_INTELLECT_SHORT: 'Intelecto',
  ITEM_MOD_SPIRIT_SHORT: 'Espírito',
  ITEM_MOD_STAMINA_SHORT: 'Vigor',
  ITEM_MOD_STRENGTH_SHORT: 'Força',
  ITEM_MOD_AGILITY_SHORT: 'Agilidade',
  RESISTANCE0_NAME: 'Armadura',
};
const nomeAtributo = (k: string) =>
  NOME_ATRIBUTO[k] ??
  k
    .replace(/^ITEM_MOD_/, '')
    .replace(/_SHORT$/, '')
    .replace(/_/g, ' ')
    .toLowerCase();

const NOME_TIPO_ARMADURA: Record<number, string> = { 0: 'Diversos', 1: 'Tecido', 2: 'Couro', 3: 'Malha', 4: 'Placas', 6: 'Escudo' };

const FICHA: { chave: keyof FichaJogo; nome: string; icone: string; sufixo?: string }[] = [
  { chave: 'vida', nome: 'Vida', icone: '🩸' },
  { chave: 'mana', nome: 'Mana', icone: '💧' },
  { chave: 'intelecto', nome: 'Intelecto', icone: '🧠' },
  { chave: 'espirito', nome: 'Espírito', icone: '✨' },
  { chave: 'vigor', nome: 'Vigor', icone: '❤️' },
  { chave: 'armadura', nome: 'Armadura', icone: '🛡️' },
  { chave: 'danoMagico', nome: 'Dano mágico', icone: '🔮' },
  { chave: 'cura', nome: 'Cura', icone: '💚' },
  { chave: 'critico', nome: 'Crítico', icone: '💥', sufixo: '%' },
];

export function TelaEquipamento() {
  const p = usePersonagem()!;
  const dados = useLoja((s) => s.dados)!;
  const { focar } = useLoja.getState();
  const analise = useMemo(() => analisarEquipamento(p), [p]);
  const sacerdote = classeDe(p) === 'sacerdote';
  // Só quests de até 5 níveis abaixo: recompensa de quest bem mais baixa não melhora nada
  const sugestoes = useMemo(() => (sacerdote ? sugestoesEquipamento(dados, p).filter((s) => s.quest.nivel >= p.nivel - 5) : []), [dados, p, sacerdote]);
  const trocas = useMemo(() => ultimasTrocas(p), [p]);
  const [aberto, setAberto] = useState<number | null>(null);

  if (!analise) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="moldura max-w-md rounded-2xl p-6 text-center">
          <div className="text-4xl">🧥</div>
          <h2 className="mt-2 font-titulo text-lg font-bold text-ouro-200">Ainda não sei o que você veste</h2>
          <p className="mt-2 text-sm text-texto-suave">
            Ligue o addon em <strong>Config → Ligação com o jogo</strong>, entre no jogo e saia (ou dê <code>/reload</code>). Aí as suas peças aparecem aqui.
          </p>
        </div>
      </div>
    );
  }

  const slotAberto = analise.slots.find((s) => s.slot === aberto) ?? null;
  const cor = corDaNota(analise.geral);
  const porSlot = new Map(analise.slots.map((s) => [s.slot, s]));
  const coluna = (lado: 'esquerda' | 'direita' | 'baixo') =>
    SLOTS_EQUIP[lado].map((s) => <Slot key={s.slot} s={porSlot.get(s.slot)!} ativo={aberto === s.slot} aoClicar={() => setAberto(aberto === s.slot ? null : s.slot)} />);

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        {analise.addonAntigo && (
          <div className="rounded-2xl border border-st-andamento/50 bg-st-andamento/10 px-4 py-3 text-sm" role="status">
            ⚠️ Seu addon é antigo: falta o tipo da peça, a durabilidade e o ícone. Atualize o addon em <strong>Config → Ligação com o jogo</strong> e dê <code>/reload</code> no jogo.
          </div>
        )}

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
          {/* Boneco com as peças em volta, como a janela "C" do jogo */}
          <section className="moldura rounded-2xl p-5" aria-label="Peças vestidas">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-titulo text-lg font-bold text-ouro-200">
                {p.nome} <span className="text-sm font-normal text-texto-suave">· {p.raca} {p.classe} nível {p.nivel}</span>
              </h2>
              {p.jogo?.fotoEm && <span className="text-xs text-texto-suave">lido do jogo {tempoAtras(p.jogo.fotoEm)}</span>}
            </div>
            <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-3">
              <div className="space-y-1.5">{coluna('esquerda')}</div>
              <div className="flex w-40 flex-col items-center justify-center xl:w-52">
                <Boneco classe={classeDe(p)} />
                <div className="mt-2 text-center">
                  <div className="text-xs text-texto-suave">Nota geral</div>
                  <div className={`font-titulo text-3xl font-bold ${CLASSE_NOTA[cor]}`}>
                    {analise.geral}
                    <span className="text-base text-texto-suave">/100</span>
                  </div>
                  <div className={`text-xs ${CLASSE_NOTA[cor]}`}>{cor === 'verde' ? '🟢 Bom para o nível' : cor === 'amarelo' ? '🟡 Dá para melhorar' : '🔴 Fraco para o nível'}</div>
                </div>
              </div>
              <div className="space-y-1.5">{coluna('direita')}</div>
            </div>
            <div className="mt-3 grid gap-1.5 sm:grid-cols-3">{coluna('baixo')}</div>
            <p className="mt-3 text-xs text-texto-suave">
              Clique numa peça para ver os detalhes. A nota (0 a 100) é a mesma régua do bonequinho do addon: compara o nível do item com o seu, a qualidade
              {sacerdote ? ' e os atributos de Sacerdote' : ''}. Não é um número do jogo.
            </p>
          </section>

          <div className="space-y-5">
            {slotAberto ? <DetalhePeca s={slotAberto} fechar={() => setAberto(null)} /> : <Analise analise={analise} abrir={setAberto} />}
            {slotAberto && <Analise analise={analise} abrir={setAberto} />}
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          <section className="moldura rounded-2xl p-5">
            <h2 className="font-titulo text-lg font-bold text-ouro-200">🎁 Onde melhorar</h2>
            {!sacerdote ? (
              <p className="mt-2 text-sm text-texto-suave">As recompensas das quests ainda só foram avaliadas para Sacerdote. No jogo, passe o mouse na recompensa para comparar com o que você veste.</p>
            ) : sugestoes.length === 0 ? (
              <p className="mt-2 text-sm text-texto-suave">Nenhuma recompensa de equipamento nas quests do seu nível agora (de 5 abaixo a 4 acima).</p>
            ) : (
              <ul className="mt-3 space-y-1.5 text-sm">
                {sugestoes.slice(0, 6).map((s) => (
                  <li key={`${s.quest.id}-${s.item.nome}`} className="rounded-lg border border-noite-700 px-3 py-2">
                    <div>
                      <strong>{s.item.nome}</strong> <span className="text-texto-suave">· {s.item.tipo}</span>
                    </div>
                    <div className="text-xs text-texto-suave">
                      da quest{' '}
                      <button onClick={() => focar(s.quest.id)} className="text-alianca-300 hover:underline">
                        [{s.quest.nivel}] {s.quest.nomePt}
                      </button>
                    </div>
                    <div className="text-xs">
                      {s.vestido ? (
                        <span className="text-texto-suave">Troca: {s.vestido.nome}</span>
                      ) : (
                        <span className="text-st-concluida">Lugar vazio hoje: vale muito a pena!</span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="moldura rounded-2xl p-5">
            <h2 className="font-titulo text-lg font-bold text-ouro-200">📊 Ficha e totais</h2>
            {p.jogo?.ficha ? (
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                {FICHA.map((a) => {
                  const v = p.jogo!.ficha![a.chave];
                  return (
                    <div key={a.chave} className="rounded-lg bg-noite-800 px-1 py-1.5">
                      <div className="text-[0.7rem] text-texto-suave">
                        {a.icone} {a.nome}
                      </div>
                      <div className="font-semibold">{v === null ? '⚠️' : `${v.toLocaleString('pt-BR')}${a.sufixo ?? ''}`}</div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-2 text-sm text-texto-suave">A ficha aparece com o addon 1.24 ou mais novo.</p>
            )}
            <div className="mt-3 text-sm">
              <div className="text-texto-suave">Somando só as peças ({analise.totais.pecas}):</div>
              <div>
                Int {analise.totais.int} · Esp {analise.totais.esp} · Vig {analise.totais.vig} · Armadura {analise.totais.armadura}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {analise.porQualidade.map((q) => (
                  <span key={q.qualidade} className="rounded-full border px-2 py-0.5 text-xs" style={{ borderColor: COR_QUALIDADE[q.qualidade], color: COR_QUALIDADE[q.qualidade] }}>
                    {q.qtd} {NOME_QUALIDADE[q.qualidade] ?? '?'}
                  </span>
                ))}
              </div>
            </div>
          </section>

          <section className="moldura rounded-2xl p-5">
            <h2 className="font-titulo text-lg font-bold text-ouro-200">🔁 Últimas trocas</h2>
            {trocas.length === 0 ? (
              <p className="mt-2 text-sm text-texto-suave">Nenhuma troca anotada ainda. O addon anota cada peça que você troca.</p>
            ) : (
              <ul className="mt-3 space-y-1.5 text-sm">
                {trocas.map((t) => (
                  <li key={t.chave} className="border-b border-noite-800 pb-1.5">
                    <div className="text-xs text-texto-suave">
                      {new Date(t.quando).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} · {nomeDoSlot(t.slot)}
                    </div>
                    <div>
                      <span className="text-texto-suave">{t.de ?? 'vazio'}</span> →{' '}
                      <span style={{ color: t.qualidade !== undefined ? COR_QUALIDADE[t.qualidade] : undefined }}>{t.para ?? 'tirou'}</span>
                    </div>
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

/** Um lugar do boneco: ícone com a borda da qualidade, nome e nota */
function Slot({ s, ativo, aoClicar }: { s: SlotAnalisado; ativo: boolean; aoClicar: () => void }) {
  const e = s.peca;
  const cor = corDaNota(s.nota);
  return (
    <button
      onClick={aoClicar}
      aria-pressed={ativo}
      aria-label={`${s.nome}: ${e ? `${e.nome}, nota ${s.nota}` : 'vazio'}`}
      className={`flex w-full items-center gap-2 rounded-lg border px-1.5 py-1 text-left transition-colors ${
        ativo ? 'border-ouro-400 bg-ouro-500/15' : 'border-noite-700 bg-noite-850/60 hover:border-noite-500'
      } ${!s.conta && !e ? 'opacity-50' : ''}`}
    >
      <Icone peca={e} reserva={s.icone} />
      <div className="min-w-0 flex-1">
        <div className="text-[0.65rem] leading-tight text-texto-suave">{s.nome}</div>
        <div className="truncate text-xs leading-tight" style={{ color: e ? COR_QUALIDADE[e.qualidade] : undefined }}>
          {e ? e.nome : <span className="text-texto-suave">vazio</span>}
        </div>
        {s.durPct !== null && s.durPct <= 50 && <div className="text-[0.65rem] text-st-perigo">🔧 {s.durPct}%</div>}
      </div>
      {s.conta || e ? <span className={`shrink-0 text-sm font-bold ${CLASSE_NOTA[cor]}`}>{s.nota}</span> : null}
    </button>
  );
}

/** Ícone do item (baixado do Wowhead uma vez); sem internet, um emoji de reserva */
function Icone({ peca, reserva, grande }: { peca: PecaEquipada | null; reserva: string; grande?: boolean }) {
  const [falhou, setFalhou] = useState(false);
  const tam = grande ? 'h-12 w-12' : 'h-9 w-9';
  const borda = peca ? COR_QUALIDADE[peca.qualidade] : '#263661';
  return (
    <span className={`flex ${tam} shrink-0 items-center justify-center overflow-hidden rounded-md border-2 bg-noite-900`} style={{ borderColor: borda }}>
      {peca?.id && !falhou ? (
        <img src={`/api/icone-item/${peca.id}`} alt="" className="h-full w-full object-cover" onError={() => setFalhou(true)} loading="lazy" />
      ) : (
        <span className={`${grande ? 'text-2xl' : 'text-lg'} ${peca ? '' : 'opacity-40 grayscale'}`} aria-hidden>
          {reserva}
        </span>
      )}
    </span>
  );
}

function DetalhePeca({ s, fechar }: { s: SlotAnalisado; fechar: () => void }) {
  const e = s.peca;
  const cor = corDaNota(s.nota);
  return (
    <section className="moldura rounded-2xl p-5" aria-live="polite">
      <div className="flex items-start gap-3">
        <Icone peca={e} reserva={s.icone} grande />
        <div className="min-w-0 flex-1">
          <div className="text-xs text-texto-suave">{s.nome}</div>
          <div className="font-semibold" style={{ color: e ? COR_QUALIDADE[e.qualidade] : undefined }}>
            {e ? e.nome : 'Vazio'}
          </div>
          {e && <div className="text-xs text-texto-suave">{NOME_QUALIDADE[e.qualidade] ?? '?'}</div>}
        </div>
        <button onClick={fechar} className="rounded-lg px-2 text-texto-suave hover:bg-noite-700 hover:text-texto" aria-label="Fechar detalhes">
          ✕
        </button>
      </div>
      {e ? (
        <div className="mt-3 space-y-2 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-texto-suave">Nota</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-noite-700">
              <div className={FUNDO_NOTA[cor]} style={{ width: `${s.nota}%`, height: '100%' }} />
            </div>
            <span className={`font-bold ${CLASSE_NOTA[cor]}`}>{s.nota}</span>
          </div>
          <div>
            Nível do item <strong>{e.nivelItem}</strong>
            {e.nivelReq ? ` · exige nível ${e.nivelReq}` : ''}
            {e.classe === 4 && e.subclasse !== undefined && NOME_TIPO_ARMADURA[e.subclasse] ? ` · ${NOME_TIPO_ARMADURA[e.subclasse]}` : ''}
          </div>
          {e.atributos && Object.keys(e.atributos).length > 0 ? (
            <ul className="flex flex-wrap gap-1.5">
              {Object.entries(e.atributos).map(([k, v]) => (
                <li key={k} className="rounded-full bg-noite-800 px-2 py-0.5 text-xs">
                  +{v} {nomeAtributo(k)}
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-xs text-texto-suave">
              {[e.int && `Int ${e.int}`, e.esp && `Esp ${e.esp}`, e.vig && `Vig ${e.vig}`, e.armadura && `Armadura ${e.armadura}`].filter(Boolean).join(' · ') || 'Sem atributos'}
            </div>
          )}
          {s.durPct !== null && (
            <div className={s.durPct <= 20 ? 'text-st-perigo' : s.durPct <= 50 ? 'text-st-andamento' : 'text-texto-suave'}>
              🔧 Durabilidade {e.durAtual}/{e.durMax} ({s.durPct}%)
            </div>
          )}
          {e.id && (
            <a href={`https://www.wowhead.com/classic/pt/item=${e.id}`} target="_blank" rel="noreferrer" className="text-xs text-alianca-300 hover:underline">
              Ver no Wowhead (Classic) ↗
            </a>
          )}
        </div>
      ) : (
        <p className="mt-3 text-sm text-texto-suave">{s.conta ? 'Lugar vazio: qualquer peça já ajuda.' : 'Não precisa: só conta na nota se você usar.'}</p>
      )}
    </section>
  );
}

function Analise({ analise, abrir }: { analise: NonNullable<ReturnType<typeof analisarEquipamento>>; abrir: (slot: number) => void }) {
  return (
    <section className="moldura rounded-2xl p-5">
      <h2 className="font-titulo text-lg font-bold text-ouro-200">🦉 Análise</h2>
      {analise.trocarPrimeiro.length > 0 && (
        <div className="mt-3">
          <div className="text-sm font-semibold">Troque primeiro</div>
          <ul className="mt-1.5 space-y-1">
            {analise.trocarPrimeiro.map((s) => (
              <li key={s.slot}>
                <button onClick={() => abrir(s.slot)} className="flex w-full items-center justify-between gap-2 rounded-lg border border-noite-700 px-3 py-1.5 text-left text-sm hover:border-noite-500">
                  <span className="min-w-0 truncate">
                    <span className="text-texto-suave">{s.nome}:</span> {s.peca ? s.peca.nome : 'vazio'}
                  </span>
                  <span className={`font-bold ${CLASSE_NOTA[corDaNota(s.nota)]}`}>{s.nota}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul className="mt-3 space-y-1.5 text-sm">
        {analise.dicas.map((d, i) => (
          <li
            key={i}
            className={`rounded-lg px-3 py-2 ${d.nivel === 'ruim' ? 'bg-st-perigo/10' : d.nivel === 'atencao' ? 'bg-st-andamento/10' : 'bg-st-concluida/10'}`}
          >
            {d.icone} {d.texto}
          </li>
        ))}
        {analise.dicas.length === 0 && analise.trocarPrimeiro.length === 0 && <li className="text-texto-suave">Nada para avisar agora.</li>}
      </ul>
    </section>
  );
}

/** Desenho simples de um gnomo de pé (não é o modelo do jogo). A túnica segue a cor da classe */
function Boneco({ classe }: { classe: string }) {
  const tunica = classe === 'bruxo' ? '#7c4dce' : classe === 'sacerdote' ? '#e9edf5' : '#3a4c7d';
  const detalhe = classe === 'bruxo' ? '#c9a2ff' : '#e3bd5c';
  return (
    <svg viewBox="0 0 160 240" className="h-56 w-auto xl:h-64" role="img" aria-label="Desenho do personagem">
      <defs>
        <radialGradient id="brilhoChao" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#e3bd5c" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#e3bd5c" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="80" cy="226" rx="58" ry="10" fill="url(#brilhoChao)" />
      {/* botas */}
      <ellipse cx="64" cy="220" rx="13" ry="7" fill="#3b2a1e" />
      <ellipse cx="96" cy="220" rx="13" ry="7" fill="#3b2a1e" />
      {/* túnica */}
      <path d="M50 120 Q80 108 110 120 L124 214 Q80 224 36 214 Z" fill={tunica} stroke="#0a1122" strokeWidth="2" />
      <path d="M80 118 L80 216" stroke={detalhe} strokeWidth="3" />
      <rect x="50" y="150" width="60" height="7" rx="3" fill={detalhe} />
      {/* braços e mãos */}
      <path d="M52 124 Q34 146 38 172" stroke={tunica} strokeWidth="14" strokeLinecap="round" fill="none" />
      <path d="M108 124 Q126 146 122 172" stroke={tunica} strokeWidth="14" strokeLinecap="round" fill="none" />
      <circle cx="38" cy="176" r="7" fill="#f2c9a8" />
      <circle cx="122" cy="176" r="7" fill="#f2c9a8" />
      {/* cajado */}
      <line x1="128" y1="96" x2="122" y2="226" stroke="#8a5a2b" strokeWidth="4" strokeLinecap="round" />
      <circle cx="128" cy="92" r="7" fill={detalhe} opacity="0.9" />
      {/* cabeça grande de gnomo, orelhas pontudas e cabelo */}
      <path d="M38 78 L24 64 L44 72 Z" fill="#f2c9a8" />
      <path d="M122 78 L136 64 L116 72 Z" fill="#f2c9a8" />
      <circle cx="80" cy="78" r="38" fill="#f2c9a8" stroke="#0a1122" strokeWidth="2" />
      <path d="M44 66 Q50 30 80 32 Q112 30 118 66 Q104 46 80 48 Q58 46 44 66 Z" fill="#d9dbe3" />
      <path d="M70 34 Q80 6 92 36 Z" fill="#d9dbe3" />
      <circle cx="66" cy="80" r="5" fill="#1a2749" />
      <circle cx="94" cy="80" r="5" fill="#1a2749" />
      <circle cx="67.5" cy="78.5" r="1.6" fill="#fff" />
      <circle cx="95.5" cy="78.5" r="1.6" fill="#fff" />
      <path d="M58 98 Q80 126 102 98 Q92 108 80 108 Q68 108 58 98 Z" fill="#d9dbe3" />
      <path d="M72 98 Q80 103 88 98" stroke="#7a4a3a" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}
