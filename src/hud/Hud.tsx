// Modo HUD: janelinha compacta sempre no topo (só no app desktop).
// Mostra: próxima quest, XP e o alerta mais importante do Coach.
import { useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { xpParaProximo } from '../../shared/xp';
import { calcularAlertas, INFO_PRIORIDADE, lembretesPausados } from '../logica/coach';
import { corDoNivel, ICONE_TIPO, proximoPasso, statusDe } from '../logica/quests';
import { desktop } from '../desktop';
import { useSincronizacao } from '../ganchos';
import { useLoja, usePersonagem } from '../store';

export function Hud() {
  const dados = useLoja((s) => s.dados);
  const erro = useLoja((s) => s.erroCarga);
  const p = usePersonagem();
  const { carregar, mudarStatus, coach } = useLoja.getState();
  useSincronizacao();

  useEffect(() => {
    void carregar();
    document.title = 'Rafon HUD';
  }, [carregar]);

  const proximo = useMemo(() => (dados && p ? proximoPasso(dados, p) : null), [dados, p]);
  const alerta = useMemo(() => {
    if (!dados || !p || lembretesPausados(p)) return null;
    return calcularAlertas(dados, p).find((a) => a.prioridade !== 'dica') ?? null;
  }, [dados, p]);

  if (erro) return <div className="p-4 text-sm text-st-perigo">😕 {erro}</div>;
  if (!dados || !p) return <div className="p-4 text-sm text-texto-suave">Carregando…</div>;

  const total = xpParaProximo(dados.xp, p.nivel);
  const pct = total ? Math.min(100, (p.xpAtual / total) * 100) : 100;
  const st = proximo ? statusDe(p, proximo.id) : null;
  const acaoAlerta = alerta?.acoes.find((a) => a.corpo);

  return (
    <div className="flex h-full flex-col overflow-hidden border border-ouro-500/40 bg-noite-900 text-texto">
      {/* Barra de arrastar */}
      <div className="arrastavel flex items-center gap-2 border-b border-ouro-500/20 bg-noite-850 px-3 py-1.5">
        <img src="/icone.svg" alt="" className="h-4 w-4" />
        <span className="font-titulo flex-1 text-xs font-bold text-ouro-200">Rafon HUD</span>
        <span className="text-xs font-bold text-ouro-300">Nv {p.nivel}</span>
        <button
          onClick={() => void desktop?.abrirPrincipal()}
          className="nao-arrastavel rounded px-1.5 text-texto-suave hover:bg-noite-700 hover:text-texto"
          title="Abrir o app completo"
          aria-label="Abrir o app completo"
        >
          ⤢
        </button>
        <button
          onClick={() => void desktop?.alternarHud()}
          className="nao-arrastavel rounded px-1.5 text-texto-suave hover:bg-noite-700 hover:text-st-perigo"
          title="Fechar HUD"
          aria-label="Fechar HUD"
        >
          ✕
        </button>
      </div>

      {/* XP */}
      <div className="px-3 pt-2">
        <div className="flex justify-between text-[0.7rem] text-texto-suave">
          <span>
            {p.xpAtual.toLocaleString('pt-BR')} / {total.toLocaleString('pt-BR')} XP
          </span>
          <span>{pct.toFixed(0)}%</span>
        </div>
        <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-noite-700">
          <motion.div
            className="h-full rounded-full"
            style={{ background: 'linear-gradient(90deg, #6b3fd6, #c9a6ff)' }}
            initial={false}
            animate={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Próximo passo */}
      <div className="min-h-0 flex-1 px-3 pt-2">
        {proximo ? (
          <>
            <div className="text-[0.65rem] font-bold tracking-widest text-ouro-300 uppercase">🧭 Próximo passo</div>
            <div className="flex items-start gap-1.5">
              <span>{ICONE_TIPO[proximo.tipo]}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">
                  {proximo.principal && '⭐ '}
                  {proximo.nomePt}{' '}
                  <span className="text-xs" style={{ color: corDoNivel(proximo.nivel, p.nivel) }}>
                    [{proximo.nivel}]
                  </span>
                </div>
                <div className="line-clamp-2 text-xs leading-snug text-texto-suave">{proximo.objetivo}</div>
              </div>
            </div>
            <div className="mt-1.5 flex gap-1.5">
              {st !== 'andamento' && (
                <button
                  onClick={() => void mudarStatus(proximo.id, 'andamento')}
                  className="rounded-md border border-noite-600 px-2 py-0.5 text-xs hover:bg-noite-700"
                >
                  🟡 Fazendo
                </button>
              )}
              <button
                onClick={() => void mudarStatus(proximo.id, 'concluida')}
                className="rounded-md bg-ouro-500 px-2 py-0.5 text-xs font-bold text-noite-950 hover:bg-ouro-400"
              >
                ✅ Feita {proximo.xp ? `(+${proximo.xp} XP)` : ''}
              </button>
            </div>
          </>
        ) : (
          <div className="text-xs text-texto-suave">🏁 Trecho concluído! Mande um print das próximas quests.</div>
        )}
      </div>

      {/* Alerta do Coach */}
      {alerta && (
        <div className="m-2 mt-1 flex items-center gap-2 rounded-lg border border-noite-600 bg-noite-850 px-2 py-1.5 text-xs" style={{ borderLeft: `3px solid ${INFO_PRIORIDADE[alerta.prioridade].cor}` }}>
          <span>{alerta.icone}</span>
          <span className="min-w-0 flex-1 truncate" title={alerta.texto}>
            {alerta.titulo}
          </span>
          {acaoAlerta && (
            <button onClick={() => void coach(acaoAlerta.corpo!, acaoAlerta.aviso)} className="shrink-0 rounded bg-noite-700 px-1.5 py-0.5 hover:bg-noite-600">
              {acaoAlerta.rotulo}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
