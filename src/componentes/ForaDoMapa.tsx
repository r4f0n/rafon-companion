import { useCallback, useEffect, useState } from 'react';
import { useLoja, usePersonagem } from '../store';

interface Item {
  id: number;
  nome: string | null;
  objetivo: string | null;
  nivel: number | null;
  origem: 'diario' | 'concluida';
  semPagina?: boolean;
}

async function pedir<T>(url: string, metodo = 'GET'): Promise<T> {
  const r = await fetch(url, metodo === 'POST' ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' } : undefined);
  const j = await r.json();
  if (!r.ok) throw new Error((j as { erro?: string }).erro ?? 'Falhou.');
  return j as T;
}

/** Fase G: quests que o jogo conhece e o mapa ainda não tem + pedido pronto para o Claude */
export function ForaDoMapa() {
  const p = usePersonagem();
  const { avisar } = useLoja.getState();
  const [lista, setLista] = useState<Item[]>([]);
  const [pedido, setPedido] = useState('');
  const [buscando, setBuscando] = useState(false);
  const [todas, setTodas] = useState(false);

  const carregar = useCallback(() => {
    void pedir<{ lista: Item[]; pedido: string }>('/api/jogo/fora-do-mapa')
      .then((r) => {
        setLista(r.lista);
        setPedido(r.pedido);
      })
      .catch(() => undefined);
  }, []);
  useEffect(carregar, [carregar, p?.jogo?.sincronizadoEm]);

  const internas = lista.filter((q) => q.semPagina);
  const uteis = lista.filter((q) => !q.semPagina);
  if (!p?.jogo || uteis.length === 0) return null;

  const semNome = uteis.filter((q) => !q.nome).length;
  const doDiario = uteis.filter((q) => q.origem === 'diario');
  const concluidas = uteis.filter((q) => q.origem === 'concluida');
  const visiveis = todas ? concluidas : concluidas.slice(0, 12);

  const buscarNomes = async () => {
    setBuscando(true);
    try {
      const r = await pedir<{ buscados: number; lista: Item[]; pedido: string }>('/api/jogo/fora-do-mapa/nomes', 'POST');
      setLista(r.lista);
      setPedido(r.pedido);
      avisar('sucesso', `🔎 Busquei ${r.buscados} nomes no Wowhead.`);
    } catch (e) {
      avisar('erro', (e as Error).message);
    } finally {
      setBuscando(false);
    }
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(pedido);
      avisar('sucesso', '📋 Pedido copiado! Cole numa conversa com o Claude Code neste projeto.');
    } catch {
      avisar('erro', 'Não consegui copiar. Selecione o texto do pedido e copie com Ctrl+C.');
    }
  };

  const Linha = ({ q }: { q: Item }) => (
    <li className="flex items-baseline gap-2 text-sm">
      <a href={`https://www.wowhead.com/classic/pt/quest=${q.id}`} target="_blank" rel="noreferrer" className="text-alianca-300 hover:underline">
        {q.nome ?? `Quest ${q.id}`} ↗
      </a>
      {q.nivel ? <span className="text-xs text-texto-suave">[{q.nivel}]</span> : null}
      {q.objetivo && <span className="truncate text-xs text-texto-suave">{q.objetivo}</span>}
    </li>
  );

  return (
    <section className="moldura rounded-2xl p-5 md:col-span-3">
      <h2 className="font-titulo text-lg font-bold text-ouro-200">
        🗺️ O mapa pode crescer <span className="font-corpo text-sm font-normal text-texto-suave">({uteis.length} quests do jogo ainda fora do mapa)</span>
      </h2>
      <div className="mt-3 grid gap-5 md:grid-cols-2">
        <div>
          {doDiario.length > 0 && (
            <>
              <div className="text-sm font-semibold text-st-andamento">🟡 No seu diário agora</div>
              <ul className="mt-1 space-y-0.5">
                {doDiario.map((q) => (
                  <Linha key={q.id} q={q} />
                ))}
              </ul>
            </>
          )}
          {concluidas.length > 0 && (
            <>
              <div className="mt-3 text-sm font-semibold">✅ Já concluídas no jogo</div>
              <ul className="mt-1 space-y-0.5">
                {visiveis.map((q) => (
                  <Linha key={q.id} q={q} />
                ))}
              </ul>
              {concluidas.length > 12 && (
                <button onClick={() => setTodas((v) => !v)} className="mt-1 text-xs text-alianca-300 hover:underline">
                  {todas ? 'Mostrar menos' : `Mostrar todas (${concluidas.length})`}
                </button>
              )}
            </>
          )}
        </div>
        <div className="text-sm">
          <p className="text-texto-suave">
            Para colocar essas quests no mapa, eu pesquiso no Wowhead Classic (com fonte e conferência, como no resto do mapa). É só me mandar o pedido abaixo numa conversa do Claude Code
            neste projeto.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {semNome > 0 && (
              <button
                onClick={() => void buscarNomes()}
                disabled={buscando}
                className="rounded-lg border border-noite-600 px-3 py-2 hover:bg-noite-700 disabled:opacity-40"
                title="Usa a internet só agora, para buscar os nomes em PT-BR"
              >
                {buscando ? 'Buscando…' : `🔎 Buscar ${semNome} nomes no Wowhead`}
              </button>
            )}
            <button onClick={() => void copiar()} className="rounded-lg bg-ouro-500 px-3 py-2 font-bold text-noite-950 hover:bg-ouro-400">
              📋 Copiar pedido para o Claude
            </button>
          </div>
          {internas.length > 0 && (
            <p className="mt-3 text-xs text-texto-suave">
              🔒 {internas.length} quests internas do WoW Forever (sem página no Wowhead, provavelmente marcadores invisíveis do jogo) foram deixadas de fora.
            </p>
          )}
          <details className="mt-3">
            <summary className="cursor-pointer text-xs text-texto-suave">Ver o pedido</summary>
            <pre className="mt-2 max-h-48 overflow-auto rounded-lg bg-noite-950 p-3 text-xs whitespace-pre-wrap text-texto-suave">{pedido}</pre>
          </details>
        </div>
      </div>
    </section>
  );
}
