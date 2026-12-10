import { useEffect, useMemo, useState } from 'react';
import type { PrecosCompras } from '../../shared/types';
import { api } from '../api';
import { listaDeCompras, type LinhaCompra } from '../logica/compras';
import { formatarDinheiro, tempoAtras } from '../componentes/LigacaoJogo';
import { useLoja, usePersonagem } from '../store';

const QUANDO = {
  sempre: { texto: 'Sempre na bolsa', cor: 'bg-st-concluida/15 text-st-concluida' },
  chefe: { texto: 'Para elite e chefe', cor: 'bg-st-andamento/15 text-st-andamento' },
  grupo: { texto: 'Para masmorra em grupo', cor: 'bg-alianca-500/15 text-alianca-300' },
  fuga: { texto: 'Para fugir', cor: 'bg-noite-700 text-texto' },
} as const;

function Icone({ id }: { id: number }) {
  const [falhou, setFalhou] = useState(false);
  return (
    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-ouro-500/30 bg-noite-900">
      {!falhou && <img src={`/api/icone-item/${id}`} alt="" className="h-full w-full object-cover" onError={() => setFalhou(true)} loading="lazy" />}
    </div>
  );
}

function CartaoLinha({ c, preco, socorros }: { c: LinhaCompra; preco: number | undefined; socorros: number | null }) {
  const { linha, recomendado, proximo, tenho, faltam, antigos } = c;
  const quando = QUANDO[linha.quando];
  const completo = recomendado !== null && faltam === 0;
  return (
    <div className={`moldura rounded-2xl p-4 ${completo ? 'border-st-concluida/40' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-titulo font-bold text-ouro-200">{linha.nome}</h3>
        <span className={`rounded-lg px-2 py-0.5 text-xs font-semibold ${quando.cor}`}>{quando.texto}</span>
      </div>
      <p className="mt-0.5 text-xs text-texto-suave">{linha.paraQue}</p>

      {recomendado ? (
        <div className="mt-3 flex gap-3">
          <Icone id={recomendado.id} />
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-texto">{recomendado.nome}</div>
            <div className="text-xs text-texto-suave">
              {recomendado.primeirosSocorros !== undefined ? `Primeiros Socorros ${recomendado.primeirosSocorros}` : `Nível ${recomendado.nivel}`} · {recomendado.efeito}
            </div>
          </div>
        </div>
      ) : (
        <p className="mt-3 rounded-xl bg-noite-900/50 px-3 py-2 text-sm">
          {linha.itens[0]?.primeirosSocorros !== undefined
            ? socorros === null
              ? '🩹 Você ainda não tem Primeiros Socorros. Aprenda com o treinador de Primeiros Socorros na cidade (é barato).'
              : `🩹 Suba Primeiros Socorros para ${linha.itens[0].primeirosSocorros} para usar bandagens.`
            : `Ainda não dá para usar: a primeira é do nível ${linha.itens[0]?.nivel}.`}
        </p>
      )}

      {recomendado && (
        <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="text-xs text-texto-suave">Na bolsa</div>
            <div className={`font-titulo text-xl font-bold ${completo ? 'text-st-concluida' : tenho > 0 ? 'text-st-andamento' : 'text-st-perigo'}`}>
              {tenho} <span className="text-sm font-normal text-texto-suave">/ levar {linha.levar}</span>
            </div>
          </div>
          <div className="text-right text-sm">
            {completo ? (
              <span className="text-st-concluida">✅ Já tem o suficiente</span>
            ) : (
              <>
                <div>
                  🛒 Comprar <strong className="text-ouro-200">{faltam}</strong>
                </div>
                {preco !== undefined ? (
                  <div className="text-xs text-texto-suave">
                    {formatarDinheiro(preco)} cada · total ≈ <strong className="text-texto">{formatarDinheiro(preco * faltam)}</strong>
                  </div>
                ) : (
                  <div className="text-xs text-texto-suave">sem preço do Auctionator</div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {antigos.length > 0 && (
        <p className="mt-2 text-xs text-texto-suave">
          ♻️ Você também tem {antigos.map((a) => `${a.qtd}× ${a.item.nome}`).join(', ')} (mais fraco{antigos.length > 1 ? 's' : ''}): use primeiro.
        </p>
      )}
      {proximo && recomendado && (
        <p className="mt-1 text-xs text-texto-suave">
          ⬆️ {proximo.primeirosSocorros !== undefined ? `Com Primeiros Socorros ${proximo.primeirosSocorros}` : `No nível ${proximo.nivel}`}: troque para{' '}
          <span className="text-texto">{proximo.nome}</span>.
        </p>
      )}
    </div>
  );
}

/** Aba Compras: o que comprar no leilão, por menu, com a contagem da bolsa e o preço do Auctionator */
export function TelaCompras() {
  const p = usePersonagem()!;
  const dados = useLoja((s) => s.dados)!;
  const [abaId, setAbaId] = useState<string | null>(null);
  const [precos, setPrecos] = useState<PrecosCompras | null>(null);
  const sincronizado = p.jogo?.sincronizadoEm;

  useEffect(() => {
    api
      .precosCompras()
      .then(setPrecos)
      .catch(() => setPrecos(null));
  }, [sincronizado]);

  const lista = useMemo(() => (dados.consumiveis ? listaDeCompras(dados.consumiveis, p) : null), [dados.consumiveis, p]);

  if (!lista) {
    return <div className="p-6 text-texto-suave">A lista de compras não veio com o app (falta data/meta/consumiveis.json).</div>;
  }

  const atual = lista.abas.find((a) => a.aba.id === abaId) ?? lista.abas[0];
  const precoDe = (id: number | undefined) => (id !== undefined ? precos?.precos[id] : undefined);
  const totalAba = atual.linhas.reduce((s, c) => s + (c.faltam > 0 ? (precoDe(c.recomendado?.id) ?? 0) * c.faltam : 0), 0);
  const essenciais = lista.abas.flatMap((a) => a.linhas).filter((c) => c.linha.quando === 'sempre' && c.faltam > 0);

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <section className="moldura rounded-2xl p-5">
          <h2 className="font-titulo text-lg font-bold text-ouro-200">🛒 Compras no leilão</h2>
          <p className="mt-1 text-sm text-texto-suave">
            O que um {p.classe.toLowerCase()} de nível {p.nivel} deve levar. As abas são os menus do leilão (Consumíveis → …). A bolsa vem do addon e o preço,
            do Auctionator.
          </p>
          {!lista.temBolsa && (
            <p className="mt-3 rounded-xl border border-st-andamento/50 bg-st-andamento/10 px-4 py-2 text-sm">
              ⚠️ O addon ainda não anotou a sua bolsa. Ligue o addon em <strong>Config → Ligação com o jogo</strong> e digite <code>/reload</code> no jogo.
            </p>
          )}
          {lista.temBolsa && (
            <p className="mt-3 text-sm">
              {essenciais.length ? (
                <>
                  🔴 Faltam itens de uso diário: <strong className="text-texto">{essenciais.map((c) => c.recomendado?.nome).join(', ')}</strong>.
                </>
              ) : (
                <span className="text-st-concluida">✅ O básico (bebida, comida e poções) está completo.</span>
              )}
              <span className="block text-xs text-texto-suave">
                A bolsa atualiza quando o jogo salva: digite <code>/reload</code> depois de comprar.
                {p.jogo?.fotoEm ? ` Última leitura: ${tempoAtras(p.jogo.fotoEm)}.` : ''}
              </span>
            </p>
          )}
          {precos && precos.situacao !== 'ok' && <p className="mt-2 text-xs text-texto-suave">ℹ️ {precos.mensagem}</p>}
          {precos?.situacao === 'ok' && Object.keys(precos.precos).length === 0 && (
            <p className="mt-2 text-xs text-texto-suave">
              ℹ️ O Auctionator ainda não viu nenhum destes itens. No leilão, abra a aba do Auctionator e faça a varredura completa (Full Scan), espere terminar e
              digite <code>/reload</code>. Aí os preços aparecem aqui.
            </p>
          )}
          {precos?.situacao === 'ok' && precos.velha && (
            <p className="mt-2 text-xs text-st-andamento">⚠️ A varredura do Auctionator tem mais de 3 dias: os preços podem ter mudado.</p>
          )}
        </section>

        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Menus do leilão">
          {lista.abas.map((a) => (
            <button
              key={a.aba.id}
              role="tab"
              aria-selected={a === atual}
              onClick={() => setAbaId(a.aba.id)}
              className={`rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                a === atual ? 'border-ouro-400 bg-ouro-500/20 text-ouro-200' : 'border-noite-700 bg-noite-900/60 text-texto-suave hover:border-ouro-500/40'
              }`}
            >
              {a.aba.icone} {a.aba.nome}
              {a.pendentes > 0 && <span className="ml-1.5 rounded-full bg-st-perigo/80 px-1.5 text-xs text-white">{a.pendentes}</span>}
            </button>
          ))}
        </div>

        <section aria-label={atual.aba.nome}>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div className="text-sm">
              📍 No leilão: <strong className="text-ouro-200">{atual.aba.caminho}</strong>
              <span className="block text-xs text-texto-suave">{atual.aba.dica}</span>
            </div>
            {totalAba > 0 && (
              <div className="text-sm">
                Total desta aba ≈ <strong className="text-ouro-200">{formatarDinheiro(totalAba)}</strong>
              </div>
            )}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {atual.linhas.map((c) => (
              <CartaoLinha key={c.linha.id} c={c} preco={precoDe(c.recomendado?.id)} socorros={lista.primeirosSocorros} />
            ))}
          </div>
        </section>

        <p className="text-xs text-texto-suave">Nomes e efeitos conferidos no Wowhead Forever. A quantidade para levar é sugestão do app.</p>
      </div>
    </div>
  );
}
