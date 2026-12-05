import { useEffect, useState } from 'react';
import type { AnaliseLeilao, StatusLeilao } from '../../shared/types';
import { DEPOSITO_PORCENTO } from '../../shared/leilao';
import { api } from '../api';
import { formatarDinheiro, tempoAtras } from './LigacaoJogo';
import { usePersonagem } from '../store';

const COR_QUALIDADE: Record<number, string> = { 0: 'text-st-pulada', 1: 'text-texto', 2: 'text-st-concluida', 3: 'text-alianca-300', 4: 'text-[#c69bff]' };
const moeda = (cobre: number) => (cobre < 0 ? `-${formatarDinheiro(-cobre)}` : formatarDinheiro(cobre));

function Linha({ a }: { a: AnaliseLeilao }) {
  const leiloar = a.dica === 'leiloar';
  return (
    <tr className="border-t border-noite-700/70 align-top">
      <td className="py-2 pr-3">
        <span className={COR_QUALIDADE[a.item.qualidade] ?? 'text-texto'}>{a.item.nome}</span>
        {a.item.qtd > 1 && <span className="text-texto-suave"> ×{a.item.qtd}</span>}
      </td>
      <td className="py-2 pr-3 text-right whitespace-nowrap">
        {moeda(a.totalLeilao)}
        {a.item.qtd > 1 && <span className="block text-[0.7rem] text-texto-suave">{moeda(a.leilaoUnidade)} cada</span>}
      </td>
      <td className="py-2 pr-3 text-right whitespace-nowrap">{a.totalVendedor ? moeda(a.totalVendedor) : <span className="text-texto-suave">não compra</span>}</td>
      <td className="py-2">
        <span
          className={`inline-block rounded-lg px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${
            leiloar ? 'bg-st-concluida/15 text-st-concluida' : 'bg-noite-700 text-texto-suave'
          }`}
        >
          {leiloar ? `💰 Vale leiloar (+${moeda(a.diferenca)})` : '🏪 Vende no vendedor'}
        </span>
        <span className="mt-0.5 block text-[0.7rem] text-texto-suave">
          leilão − 5% ({moeda(a.taxa)}) − depósito ⚠️ ({moeda(a.deposito)}) = {moeda(a.liquido)}
        </span>
      </td>
    </tr>
  );
}

/** Card "Mochila e leilão" (tela Personagem): preços do Auctionator x preço de vendedor. Só leitura. */
export function MochilaLeilao() {
  const p = usePersonagem();
  const [status, setStatus] = useState<StatusLeilao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [todos, setTodos] = useState(false);
  const sincronizado = p?.jogo?.sincronizadoEm;

  useEffect(() => {
    api
      .leilao()
      .then((s) => {
        setStatus(s);
        setErro(null);
      })
      .catch((e: Error) => setErro(e.message));
  }, [sincronizado]);

  const leiloar = status?.analises.filter((a) => a.dica === 'leiloar') ?? [];
  const ganhoExtra = leiloar.reduce((s, a) => s + a.diferenca, 0);
  const lista = todos ? (status?.analises ?? []) : (status?.analises ?? []).slice(0, 12);

  return (
    <section className="moldura rounded-2xl p-5 md:col-span-3">
      <h2 className="font-titulo text-lg font-bold text-ouro-200">💰 Mochila e leilão</h2>
      <p className="mt-1 text-sm text-texto-suave">Preços que o Auctionator viu no leilão comparados com o que o vendedor paga. O Companion só lê o arquivo do Auctionator.</p>

      {erro && <p className="mt-3 text-sm text-st-perigo">❌ {erro}</p>}
      {!status && !erro && <p className="mt-3 text-sm text-texto-suave">Lendo os preços…</p>}
      {status && status.situacao !== 'ok' && status.situacao !== 'sem-mochila' && <p className="mt-3 rounded-xl bg-noite-900/50 px-4 py-3 text-sm">ℹ️ {status.mensagem}</p>}

      {status?.varreduraEm && (
        <div className="mt-3 text-sm">
          🔎 Última varredura: <strong className="text-texto">{tempoAtras(status.varreduraEm)}</strong>{' '}
          <span className="text-texto-suave">
            ({new Date(status.varreduraEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}) · {status.itensConhecidos.toLocaleString('pt-BR')} itens com preço
            {status.reino ? ` · leilão ${status.reino}` : ''}
          </span>
          {status.velha && (
            <div className="mt-2 rounded-xl border border-st-andamento/50 bg-st-andamento/10 px-4 py-2 text-st-andamento">
              ⚠️ A varredura tem mais de 3 dias: os preços podem ter mudado. Faça outra no leilão e digite /reload.
            </div>
          )}
        </div>
      )}

      {status?.situacao === 'sem-mochila' && <p className="mt-3 rounded-xl bg-noite-900/50 px-4 py-3 text-sm">ℹ️ {status.mensagem}</p>}

      {status?.situacao === 'ok' && (
        <>
          {status.analises.length === 0 ? (
            <p className="mt-3 text-sm text-texto-suave">Nenhum item da sua mochila tem preço no Auctionator ainda.</p>
          ) : (
            <>
              <p className="mt-3 text-sm">
                {leiloar.length ? (
                  <>
                    💰 <strong className="text-st-concluida">{leiloar.length}</strong> {leiloar.length === 1 ? 'item vale' : 'itens valem'} leiloar: cerca de{' '}
                    <strong className="text-ouro-200">{moeda(ganhoExtra)}</strong> a mais do que no vendedor.
                  </>
                ) : (
                  '🏪 Agora nada da mochila vale o leilão: venda no vendedor.'
                )}
              </p>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-texto-suave">
                      <th className="pb-1 font-normal">Item</th>
                      <th className="pb-1 text-right font-normal">Leilão</th>
                      <th className="pb-1 text-right font-normal">Vendedor</th>
                      <th className="pb-1 pl-0 font-normal">Dica</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lista.map((a) => (
                      <Linha key={a.item.id} a={a} />
                    ))}
                  </tbody>
                </table>
              </div>
              {status.analises.length > 12 && (
                <button onClick={() => setTodos(!todos)} className="mt-2 text-xs text-alianca-300 hover:underline">
                  {todos ? 'Mostrar menos' : `Mostrar todos (${status.analises.length})`}
                </button>
              )}
            </>
          )}
          <ul className="mt-3 space-y-1 text-xs text-texto-suave">
            {status.depositoEstimado && (
              <li>
                ⚠️ Depósito <strong>estimado</strong>: {Math.round(DEPOSITO_PORCENTO * 100)}% do preço de vendedor (mínimo 1 prata), pela regra antiga do jogo. Ainda não confirmado no WoW
                Forever: ao colocar um item no leilão, o jogo mostra o depósito. Se for diferente, avise.
              </li>
            )}
            <li>Conta: vale leiloar quando o leilão, tirando 5% de taxa e o depósito, paga mais que o vendedor (vendendo o monte inteiro de uma vez).</li>
            {status.semPreco > 0 && <li>{status.semPreco} itens da mochila ainda não têm preço no Auctionator.</li>}
            <li>Itens presos ao personagem e itens de missão não aparecem (não vão para o leilão).</li>
          </ul>
        </>
      )}
    </section>
  );
}
