import { useCallback, useEffect, useRef, useState } from 'react';
import type { AcaoAddon, AddonNaPasta, ResultadoInstalacaoAddon, StatusAddons } from '../../shared/types';
import { api } from '../api';
import { useLoja } from '../store';

const LINK_AUCTIONATOR = 'https://www.curseforge.com/wow/addons/auctionator';

const FONTE: Record<string, string> = {
  addon: 'pelo que o addon Bússola de Azeroth anotou dentro do jogo',
  toc: 'pelo .toc da Bússola de Azeroth instalada',
  exe: 'pela versão do Wow.exe',
};

const ICONE_RESULTADO: Record<ResultadoInstalacaoAddon['acao'], string> = { instalado: '✅', atualizado: '⬆️', erro: '❌' };
const NOME_RESULTADO: Record<ResultadoInstalacaoAddon['acao'], string> = { instalado: 'Instalado', atualizado: 'Atualizado', erro: 'Erro' };

function AvisoJogoAberto() {
  return (
    <div className="rounded-xl border border-st-andamento/50 bg-st-andamento/10 px-4 py-3 text-sm text-st-andamento">
      ⚠️ O WoW está aberto. Feche o WoW ou digite <strong>/reload</strong> no jogo para carregar o addon.
    </div>
  );
}

function LinhaAddon({
  a,
  desativado,
  cliente,
  ocupado,
  onAcao,
  onAbrir,
}: {
  a: AddonNaPasta;
  desativado: boolean;
  cliente: number | null;
  ocupado: boolean;
  onAcao: (nome: string, acao: AcaoAddon) => void;
  onAbrir: (nome: string, desativado: boolean) => void;
}) {
  const [confirmar, setConfirmar] = useState(false);
  const amarelo = a.diferente || a.semToc;
  return (
    <li className={`rounded-xl border px-4 py-3 ${amarelo ? 'border-st-andamento/50 bg-st-andamento/5' : 'border-noite-600 bg-noite-900/40'}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <div className={`font-semibold ${amarelo ? 'text-st-andamento' : 'text-texto'}`}>
            {a.titulo}
            {a.versao && <span className="ml-2 text-xs font-normal text-texto-suave">v{a.versao}</span>}
            {a.protegido && <span className="ml-2 rounded bg-ouro-500/20 px-1.5 py-0.5 text-[0.65rem] font-normal text-ouro-200">do app</span>}
          </div>
          <div className="text-xs text-texto-suave">
            📁 {a.pasta}
            {a.interfaces.length > 0 && <> · Interface {a.interfaces.join(', ')}</>}
          </div>
          {a.semToc && <div className="mt-1 text-xs text-st-andamento">⚠️ Não tem um .toc com o nome da pasta: o jogo ignora esta pasta.</div>}
          {a.diferente && (
            <div className="mt-1 text-xs text-st-andamento">
              ⚠️ Feito para outra versão do jogo{cliente ? ` (o seu é ${cliente})` : ''}. Na tela de personagens, em AddOns, marque <em>Carregar addons desatualizados</em>.
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button onClick={() => onAbrir(a.pasta, desativado)} className="rounded-lg border border-noite-600 px-2.5 py-1.5 text-xs hover:bg-noite-700">
            📂 Abrir pasta
          </button>
          {!a.protegido &&
            (desativado ? (
              <button
                disabled={ocupado}
                onClick={() => onAcao(a.pasta, 'reativar')}
                className="rounded-lg border border-noite-600 px-2.5 py-1.5 text-xs hover:bg-noite-700 disabled:opacity-40"
              >
                ▶️ Reativar
              </button>
            ) : (
              <button
                disabled={ocupado}
                onClick={() => onAcao(a.pasta, 'desativar')}
                className="rounded-lg border border-noite-600 px-2.5 py-1.5 text-xs hover:bg-noite-700 disabled:opacity-40"
              >
                ⏸️ Desativar
              </button>
            ))}
          {!a.protegido && !confirmar && (
            <button
              disabled={ocupado}
              onClick={() => setConfirmar(true)}
              className="rounded-lg border border-st-perigo/40 px-2.5 py-1.5 text-xs text-st-perigo hover:bg-st-perigo/10 disabled:opacity-40"
            >
              🗑️ Remover
            </button>
          )}
        </div>
      </div>
      {confirmar && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-st-perigo/40 bg-st-perigo/10 px-3 py-2 text-xs">
          <span className="flex-1">
            Remover <strong>{a.titulo}</strong>? A pasta vai para <code>AddOns\_backup</code> (não é apagada).
          </span>
          <button
            disabled={ocupado}
            onClick={() => {
              setConfirmar(false);
              onAcao(a.pasta, 'remover');
            }}
            className="rounded-lg bg-st-perigo px-3 py-1.5 font-bold text-noite-950 hover:opacity-90 disabled:opacity-40"
          >
            Sim, remover
          </button>
          <button onClick={() => setConfirmar(false)} className="rounded-lg border border-noite-600 px-3 py-1.5 hover:bg-noite-700">
            Cancelar
          </button>
        </div>
      )}
    </li>
  );
}

export function TelaAddons() {
  const { avisar, irPara } = useLoja.getState();
  const [status, setStatus] = useState<StatusAddons | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [resultados, setResultados] = useState<{ arquivo: string; lista: ResultadoInstalacaoAddon[] } | null>(null);
  const entrada = useRef<HTMLInputElement>(null);

  const atualizar = useCallback(() => {
    void api
      .addons()
      .then((s) => {
        setStatus(s);
        setErro(null);
      })
      .catch((e: Error) => setErro(e.message));
  }, []);
  useEffect(atualizar, [atualizar]);

  const instalar = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    if (!arquivo.name.toLowerCase().endsWith('.zip')) {
      avisar('erro', 'Escolha um arquivo .zip (o addon baixado).');
      return;
    }
    setOcupado(true);
    try {
      const r = await api.instalarAddonZip(arquivo);
      setStatus(r.status);
      setResultados({ arquivo: arquivo.name, lista: r.resultados });
      const deuCerto = r.resultados.filter((x) => x.acao !== 'erro').length;
      if (deuCerto) avisar('sucesso', `🧩 ${deuCerto === 1 ? 'Addon pronto' : `${deuCerto} addons prontos`}! ${r.status.jogoAberto ? 'No jogo, digite /reload.' : ''}`);
      else avisar('erro', 'Nenhum addon foi instalado. Veja o motivo na lista.');
    } catch (e) {
      setResultados({ arquivo: arquivo.name, lista: [{ pasta: arquivo.name, acao: 'erro', mensagem: (e as Error).message }] });
      avisar('erro', (e as Error).message);
    } finally {
      setOcupado(false);
      if (entrada.current) entrada.current.value = '';
    }
  };

  const acao = async (nome: string, qual: AcaoAddon) => {
    setOcupado(true);
    try {
      const r = await api.acaoAddon(nome, qual);
      setStatus(r.status);
      avisar('sucesso', r.mensagem + (r.status.jogoAberto && qual !== 'remover' ? ' No jogo, digite /reload.' : ''));
    } catch (e) {
      avisar('erro', (e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  const abrir = (nome?: string, onde?: 'ativos' | 'desativados' | 'backup') => {
    api.abrirPastaAddon(nome, onde).catch((e: Error) => avisar('erro', e.message));
  };

  const cliente = status?.cliente;
  const semPasta = status && !status.pastaWow;

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-titulo text-2xl font-bold text-ouro-200">🧩 Addons</h1>
          <button onClick={atualizar} className="rounded-lg border border-noite-600 px-3 py-1.5 text-sm hover:bg-noite-700">
            🔄 Atualizar lista
          </button>
        </div>

        {erro && <div className="rounded-xl border border-st-perigo/40 bg-st-perigo/10 px-4 py-3 text-sm text-st-perigo">❌ {erro}</div>}
        {!status && !erro && <div className="text-texto-suave">Lendo a pasta de addons…</div>}

        {semPasta && (
          <section className="moldura rounded-2xl p-5 text-sm">
            <h2 className="text-base font-semibold">❌ Não achei a pasta do WoW</h2>
            <p className="mt-1 text-texto-suave">Escolha a pasta em Config, na seção "Ligação com o jogo".</p>
            <button onClick={() => irPara('config')} className="mt-3 rounded-lg bg-ouro-500 px-4 py-2 font-bold text-noite-950 hover:bg-ouro-400">
              ⚙️ Ir para Config
            </button>
          </section>
        )}

        {status?.pastaWow && (
          <>
            <section className="moldura rounded-2xl p-5 text-sm">
              <h2 className="text-base font-semibold">🎮 Seu jogo</h2>
              <ul className="mt-2 space-y-1.5">
                <li>
                  ✅ Pasta: <code className="text-xs text-alianca-300">{status.pastaWow}</code>
                </li>
                <li>
                  {cliente?.interface ? (
                    <>
                      🏷️ Versão: <strong className="text-ouro-200">WoW Forever {cliente.versao}</strong> · Interface <strong className="text-texto">{cliente.interface}</strong>
                      {cliente.familia && <> · {cliente.familia}</>}
                      {cliente.fonte && <span className="block text-xs text-texto-suave">Descoberto {FONTE[cliente.fonte]}.</span>}
                    </>
                  ) : (
                    '⚠️ Não consegui descobrir a versão do jogo. Instale o addon Bússola de Azeroth (Config) e entre no jogo uma vez.'
                  )}
                </li>
                <li>{status.jogoAberto ? '🟢 O WoW está aberto agora' : '⚪ O WoW está fechado'}</li>
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => abrir()} className="rounded-lg border border-noite-600 px-3 py-1.5 text-xs hover:bg-noite-700">
                  📂 Abrir pasta AddOns
                </button>
                <button onClick={() => abrir(undefined, 'backup')} className="rounded-lg border border-noite-600 px-3 py-1.5 text-xs hover:bg-noite-700">
                  🗄️ Abrir backups
                </button>
              </div>
            </section>

            <section className="moldura rounded-2xl p-5 text-sm">
              <h2 className="text-base font-semibold">📥 Instalar addon (.zip)</h2>
              <p className="mt-1 text-texto-suave">
                Escolha o .zip que você baixou. O app acha a pasta certa (mesmo se vier como "Auctionator-main"). Se o addon já existir, a versão antiga vai para{' '}
                <code>AddOns\_backup</code> antes.
              </p>
              <input ref={entrada} type="file" accept=".zip,application/zip" className="hidden" onChange={(e) => void instalar(e.target.files?.[0])} />
              <button
                disabled={ocupado}
                onClick={() => entrada.current?.click()}
                className="mt-3 rounded-lg bg-ouro-500 px-4 py-2 font-bold text-noite-950 hover:bg-ouro-400 disabled:opacity-40"
              >
                {ocupado ? 'Instalando…' : '📦 Escolher arquivo .zip'}
              </button>
              {resultados && (
                <div className="mt-4 rounded-xl border border-noite-600 bg-noite-900/40 p-3">
                  <div className="text-xs text-texto-suave">Resultado de {resultados.arquivo}:</div>
                  <ul className="mt-1.5 space-y-1">
                    {resultados.lista.map((r) => (
                      <li key={r.pasta + r.acao}>
                        {ICONE_RESULTADO[r.acao]} <strong className={r.acao === 'erro' ? 'text-st-perigo' : 'text-texto'}>{r.pasta}</strong>: {NOME_RESULTADO[r.acao]}.{' '}
                        <span className="text-texto-suave">{r.acao === 'instalado' ? '' : r.mensagem}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {resultados?.lista.some((r) => r.acao !== 'erro') && status.jogoAberto && (
                <div className="mt-3">
                  <AvisoJogoAberto />
                </div>
              )}
            </section>

            <section className="moldura rounded-2xl p-5 text-sm">
              <h2 className="text-base font-semibold">🧩 Instalados ({status.ativos.length})</h2>
              {status.ativos.some((a) => a.diferente) && (
                <p className="mt-1 text-xs text-st-andamento">Em amarelo: feitos para outra versão do jogo. Costumam funcionar, mas precisam de "Carregar addons desatualizados".</p>
              )}
              {status.ativos.length === 0 ? (
                <p className="mt-2 text-texto-suave">Nenhum addon na pasta AddOns.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {status.ativos.map((a) => (
                    <LinhaAddon key={a.pasta} a={a} desativado={false} cliente={cliente?.interface ?? null} ocupado={ocupado} onAcao={(n, q) => void acao(n, q)} onAbrir={(n) => abrir(n, 'ativos')} />
                  ))}
                </ul>
              )}
            </section>

            {status.desativados.length > 0 && (
              <section className="moldura rounded-2xl p-5 text-sm">
                <h2 className="text-base font-semibold">⏸️ Desativados ({status.desativados.length})</h2>
                <p className="mt-1 text-xs text-texto-suave">
                  Guardados em <code>AddOns\_desativados</code>. O jogo não carrega.
                </p>
                <ul className="mt-3 space-y-2">
                  {status.desativados.map((a) => (
                    <LinhaAddon
                      key={a.pasta}
                      a={a}
                      desativado
                      cliente={cliente?.interface ?? null}
                      ocupado={ocupado}
                      onAcao={(n, q) => void acao(n, q)}
                      onAbrir={(n) => abrir(n, 'desativados')}
                    />
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        <section className="moldura rounded-2xl p-5 text-sm">
          <h2 className="text-base font-semibold">💰 Onde baixar o Auctionator</h2>
          <p className="mt-1 text-texto-suave">
            Addon de leilão: mostra o preço dos itens e facilita vender e comprar. Na próxima fase, a Bússola vai ler esses preços e dizer o que vale leiloar.
          </p>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-texto-suave">
            <li>
              Abra a página do Auctionator na CurseForge:{' '}
              <a href={LINK_AUCTIONATOR} target="_blank" rel="noreferrer" className="text-alianca-300 hover:underline">
                curseforge.com/wow/addons/auctionator
              </a>
            </li>
            <li>
              Em <strong className="text-texto">Files</strong>, escolha a versão de jogo <strong className="text-texto">Forever</strong>
              {cliente?.interface ? <> (o seu jogo é Interface {cliente.interface})</> : null}. Se não tiver, use a de <strong className="text-texto">Classic</strong>.
            </li>
            <li>Baixe o .zip e clique em "Escolher arquivo .zip" aqui em cima.</li>
            <li>
              No jogo: tela de personagens → <strong className="text-texto">AddOns</strong> → confira se o Auctionator está ligado.
            </li>
          </ol>
          <p className="mt-3 text-xs text-texto-suave">🔒 A Bússola só mexe na pasta Interface\AddOns quando você clica. Nunca apaga: tudo vai para AddOns\_backup.</p>
        </section>
      </div>
    </div>
  );
}
