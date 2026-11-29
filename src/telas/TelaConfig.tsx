import type { Config } from '../../shared/types';
import { useLoja } from '../store';

const TAMANHOS: { valor: Config['tamanhoFonte']; nome: string }[] = [
  { valor: 'normal', nome: 'Normal' },
  { valor: 'grande', nome: 'Grande' },
  { valor: 'enorme', nome: 'Enorme' },
];

export function TelaConfig() {
  const config = useLoja((s) => s.estado!.config);
  const dados = useLoja((s) => s.dados!);
  const { atualizarConfig } = useLoja.getState();
  const naoVerificadas = dados.quests.filter((q) => !q.verificado).length;

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-2xl space-y-5">
        <h1 className="font-titulo text-2xl font-bold text-ouro-200">⚙️ Configurações</h1>

        <section className="moldura rounded-2xl p-5">
          <h2 className="font-semibold">Tamanho do texto</h2>
          <div className="mt-3 flex gap-2" role="radiogroup" aria-label="Tamanho do texto">
            {TAMANHOS.map((t) => (
              <button
                key={t.valor}
                role="radio"
                aria-checked={config.tamanhoFonte === t.valor}
                onClick={() => void atualizarConfig({ tamanhoFonte: t.valor })}
                className={`rounded-lg border px-4 py-2 ${
                  config.tamanhoFonte === t.valor ? 'border-ouro-400 bg-ouro-500/20 text-ouro-200' : 'border-noite-600 text-texto-suave hover:bg-noite-700'
                }`}
              >
                {t.nome}
              </button>
            ))}
          </div>
        </section>

        <section className="moldura flex items-center justify-between rounded-2xl p-5">
          <div>
            <h2 className="font-semibold">Sons</h2>
            <p className="text-sm text-texto-suave">Somzinho ao concluir quest e subir de nível.</p>
          </div>
          <button
            role="switch"
            aria-checked={config.sons}
            onClick={() => void atualizarConfig({ sons: !config.sons })}
            className={`relative h-7 w-12 rounded-full transition-colors ${config.sons ? 'bg-ouro-500' : 'bg-noite-600'}`}
          >
            <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${config.sons ? 'left-6' : 'left-1'}`} />
            <span className="sr-only">Sons</span>
          </button>
        </section>

        <section className="moldura rounded-2xl p-5 text-sm">
          <h2 className="font-semibold text-base">Sobre os dados</h2>
          <ul className="mt-2 space-y-1.5 text-texto-suave">
            <li>🎮 Versão do jogo: <strong className="text-texto">conteúdo Classic (WoW Forever)</strong></li>
            <li>📚 {dados.quests.length} quests no roteiro · ⚠️ {naoVerificadas} ainda não verificadas</li>
            <li>🌐 Endereço: <strong className="text-texto">http://127.0.0.1:{config.porta}</strong> (só neste PC)</li>
            <li>🪟 Iniciar com o Windows: <strong className="text-texto">{config.iniciarComWindows ? 'sim' : 'não'}</strong> (liga na Fase 3)</li>
            <li>🔒 O app não lê nem mexe no jogo. Só guarda o que você marca.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
