import { useCallback, useEffect, useState } from 'react';
import type { StatusJogo } from '../../shared/types';
import { api } from '../api';
import { useLoja, usePersonagem } from '../store';
import { desktop } from '../desktop';

export function tempoAtras(iso: string | null | undefined): string {
  if (!iso) return 'nunca';
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'agora há pouco';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  return new Date(iso).toLocaleDateString('pt-BR');
}

/** Seção "Ligação com o jogo" (Configurações) */
export function LigacaoJogo() {
  const p = usePersonagem()!;
  const config = useLoja((s) => s.estado!.config);
  const { sincronizarJogo, atualizarConfig, avisar } = useLoja.getState();
  const [status, setStatus] = useState<StatusJogo | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [pasta, setPasta] = useState(config.pastaWow ?? '');

  const atualizar = useCallback(() => {
    void api
      .statusJogo()
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);
  useEffect(atualizar, [atualizar, p.jogo?.sincronizadoEm]);

  const instalar = async () => {
    setOcupado(true);
    try {
      const r = await api.instalarAddon();
      setStatus(r.status);
      avisar('sucesso', '🎮 Addon instalado! No jogo, digite /reload (ou entre de novo no personagem).');
    } catch (e) {
      avisar('erro', (e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  const sincronizar = async () => {
    setOcupado(true);
    await sincronizarJogo();
    atualizar();
    setOcupado(false);
  };

  const salvarPasta = async (valor: string) => {
    await atualizarConfig({ pastaWow: valor.trim() || null });
    // O servidor pode ter trocado para a _forever_ de dentro da pasta escolhida
    const salva = useLoja.getState().estado?.config.pastaWow;
    const base = valor.trim().replace(/[\\/]+$/, '').toLowerCase();
    if (salva && base && salva.toLowerCase().startsWith(base)) setPasta(salva);
    atualizar();
  };

  const procurar = async () => {
    const escolhida = await desktop?.escolherPasta?.(pasta || status?.pastaWow || undefined);
    if (!escolhida) return;
    setPasta(escolhida);
    await salvarPasta(escolhida);
  };

  const desatualizado = status?.addonInstalado && status.versaoAddonInstalada !== status.versaoAddonApp;

  return (
    <section className="moldura rounded-2xl p-5 text-sm">
      <h2 className="text-base font-semibold">🎮 Ligação com o jogo (addon)</h2>
      <p className="mt-1 text-texto-suave">
        O addon <strong className="text-texto">Bússola de Azeroth</strong> só anota seus dados dentro do jogo (quests, nível, XP, talentos, magias, Pedra de Regresso). O app lê esse arquivo e marca tudo
        sozinho. Não automatiza nada e não lê a memória do jogo.
      </p>

      <ul className="mt-3 space-y-1.5">
        <li>{status?.pastaWow ? <>✅ Pasta do WoW: <code className="text-xs text-alianca-300">{status.pastaWow}</code></> : '❌ Não achei a pasta do WoW (informe abaixo).'}</li>
        <li>
          {status?.addonInstalado ? (
            desatualizado ? (
              <span className="text-st-andamento">⚠️ Addon instalado, mas desatualizado (v{status.versaoAddonInstalada} → v{status.versaoAddonApp})</span>
            ) : (
              <>✅ Addon instalado (v{status.versaoAddonInstalada})</>
            )
          ) : (
            '⬜ Addon ainda não instalado'
          )}
        </li>
        <li>{status?.arquivoEm ? <>✅ O jogo gravou os dados {tempoAtras(status.arquivoEm)}</> : '⬜ O jogo ainda não gravou dados do addon'}</li>
        <li>{p.jogo ? <>🔄 Última sincronização: {tempoAtras(p.jogo.sincronizadoEm)}</> : '⬜ Ainda não sincronizado'}</li>
      </ul>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          onClick={() => void instalar()}
          disabled={ocupado || !status?.pastaWow}
          className="rounded-lg bg-ouro-500 px-4 py-2 font-bold text-noite-950 hover:bg-ouro-400 disabled:opacity-40"
        >
          {status?.addonInstalado ? (desatualizado ? '⬆️ Atualizar addon' : '🔁 Reinstalar addon') : '📥 Instalar addon no WoW'}
        </button>
        <button
          onClick={() => void sincronizar()}
          disabled={ocupado}
          className="rounded-lg border border-noite-600 px-4 py-2 hover:bg-noite-700 disabled:opacity-40"
        >
          🔄 Sincronizar agora
        </button>
      </div>

      <label className="mt-4 flex cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          checked={config.sincronizarAuto}
          onChange={() => void atualizarConfig({ sincronizarAuto: !config.sincronizarAuto })}
          className="accent-[var(--color-ouro-400)]"
        />
        Sincronizar sozinho sempre que o jogo salvar (recomendado)
      </label>

      <div className="mt-4">
        <label htmlFor="pasta-wow" className="text-texto-suave">
          Pasta do WoW <span className="text-xs">(a <strong className="text-texto">_forever_</strong> dentro de World of Warcraft, onde fica o Wow.exe)</span>
        </label>
        <div className="mt-1.5 flex gap-2">
          <input
            id="pasta-wow"
            value={pasta}
            onChange={(e) => setPasta(e.target.value)}
            placeholder="C:\Program Files (x86)\World of Warcraft\_forever_"
            className="min-w-0 flex-1 rounded-lg border border-noite-600 bg-noite-900 px-3 py-2 text-xs focus:border-ouro-400 focus:outline-none"
          />
          {desktop?.escolherPasta && (
            <button onClick={() => void procurar()} className="rounded-lg border border-noite-600 px-3 py-2 text-xs hover:bg-noite-700">
              📂 Procurar
            </button>
          )}
          <button onClick={() => void salvarPasta(pasta)} className="rounded-lg border border-noite-600 px-3 py-2 text-xs hover:bg-noite-700">
            Salvar pasta
          </button>
        </div>
      </div>

      <details className="mt-3">
        <summary className="cursor-pointer text-texto-suave">Como usar</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-texto-suave">
          <li>Clique em "Instalar addon no WoW" (com o jogo fechado ou aberto).</li>
          <li>
            No jogo, na tela de personagens, abra <strong className="text-texto">AddOns</strong> e confira se "Bússola de Azeroth" está ligado. Se aparecer "desatualizado", marque{' '}
            <em>Carregar addons desatualizados</em>.
          </li>
          <li>
            Jogando, digite <strong className="text-texto">/reload</strong> quando quiser atualizar o app (o WoW só grava ao recarregar, deslogar ou fechar). <strong className="text-texto">/rafon</strong> mostra
            um resumo no chat.
          </li>
        </ol>
      </details>
    </section>
  );
}

/** Indicador pequeno no topo: estado da sincronização com o jogo */
export function IndicadorJogo() {
  const p = usePersonagem();
  const { sincronizarJogo, irPara } = useLoja.getState();
  if (!p) return null;
  if (!p.jogo) {
    return (
      <button onClick={() => irPara('config')} className="shrink-0 rounded-lg border border-noite-600 px-2.5 py-1.5 text-xs text-texto-suave hover:bg-noite-700 hover:text-texto" title="Ligar o app ao jogo com o addon">
        🎮 Ligar ao jogo
      </button>
    );
  }
  return (
    <button
      onClick={() => void sincronizarJogo()}
      className="shrink-0 rounded-lg border border-noite-600 px-2.5 py-1.5 text-left text-xs text-texto-suave hover:bg-noite-700 hover:text-texto"
      title={`Dados do jogo de ${new Date(p.jogo.fotoEm).toLocaleString('pt-BR')}. Clique para sincronizar. No jogo: /reload`}
    >
      🎮 {tempoAtras(p.jogo.fotoEm)}
      <span className="block text-[0.65rem] text-ouro-300">💰 {formatarDinheiro(p.jogo.dinheiroCobre)}</span>
    </button>
  );
}

export function formatarDinheiro(cobre: number): string {
  const o = Math.floor(cobre / 10000);
  const pr = Math.floor((cobre % 10000) / 100);
  const c = cobre % 100;
  return [o && `${o}o`, pr && `${pr}p`, `${c}c`].filter(Boolean).join(' ');
}
