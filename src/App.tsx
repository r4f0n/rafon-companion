import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useLoja, type Tela } from './store';
import { TelaMapa } from './mapa/TelaMapa';
import { BarraPersonagem } from './componentes/BarraPersonagem';
import { Avisos } from './componentes/Avisos';
import { AvisoAddon } from './componentes/AvisoAddon';
import { ModalMotivo } from './componentes/ModalMotivo';
import { TelaPersonagem } from './telas/TelaPersonagem';
import { TelaEquipamento } from './telas/TelaEquipamento';
import { TelaCompras } from './telas/TelaCompras';
import { TelaConfig } from './telas/TelaConfig';
import { EmBreve } from './telas/EmBreve';
import { TelaHoje } from './telas/TelaHoje';
import { TelaCoach } from './telas/TelaCoach';
import { TelaDiario } from './telas/TelaDiario';
import { TelaLinhaDoTempo } from './telas/TelaLinhaDoTempo';
import { TelaAddons } from './telas/TelaAddons';
import { PainelCoach } from './componentes/PainelCoach';
import { useNotificacoesCoach, useProximoPassoDaBandeja, useSincronizacao } from './ganchos';
import { desktop } from './desktop';
import { NovaVersao } from './componentes/NovaVersao';
import { BotaoTradutor } from './componentes/BotaoTradutor';

const MENU: { tela: Tela; icone: string; nome: string; fase?: number }[] = [
  { tela: 'mapa', icone: '🗺️', nome: 'Mapa' },
  { tela: 'hoje', icone: '📅', nome: 'Hoje' },
  { tela: 'coach', icone: '🦉', nome: 'Coach' },
  { tela: 'personagem', icone: '🧙', nome: 'Personagem' },
  { tela: 'equipamento', icone: '🧥', nome: 'Equipamento' },
  { tela: 'compras', icone: '🛒', nome: 'Compras' },
  { tela: 'linha', icone: '⏳', nome: 'Linha do Tempo' },
  { tela: 'diario', icone: '📜', nome: 'Diário' },
  { tela: 'addons', icone: '🧩', nome: 'Addons' },
  { tela: 'config', icone: '⚙️', nome: 'Config' },
];

export function App() {
  const { dados, estado, erroCarga, tela } = useLoja();
  const personagemAtivo = estado?.personagemAtivo ?? '';
  const { carregar, irPara } = useLoja.getState();

  useEffect(() => {
    void carregar();
  }, [carregar]);
  useSincronizacao();
  useProximoPassoDaBandeja();
  useNotificacoesCoach();

  if (erroCarga) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="moldura max-w-md rounded-2xl p-6 text-center">
          <div className="text-4xl">🛠️</div>
          <h1 className="font-titulo mt-2 text-xl font-bold text-ouro-200">Não consegui abrir seus dados</h1>
          <p className="mt-2 text-texto-suave">{erroCarga}</p>
          <button onClick={() => void carregar()} className="mt-4 rounded-lg bg-ouro-500 px-4 py-2 font-bold text-noite-950 hover:bg-ouro-400">
            Tentar de novo
          </button>
        </div>
      </div>
    );
  }

  if (!dados || !estado) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-ouro-500 border-t-transparent" />
        <div className="font-titulo text-ouro-200">Abrindo o mapa…</div>
      </div>
    );
  }

  const item = MENU.find((m) => m.tela === tela)!;

  return (
    <div className="flex h-full">
      <nav className="flex w-20 shrink-0 flex-col items-center gap-1 border-r border-ouro-500/20 bg-noite-900/80 py-4 lg:w-52 lg:items-stretch lg:px-3" aria-label="Menu">
        <div className="mb-5 flex items-center justify-center gap-2 lg:justify-start lg:px-2">
          <img src="/icone.svg" alt="" className="h-9 w-9" />
          <div className="hidden lg:block">
            <div className="font-titulo text-sm leading-tight font-bold text-ouro-200">Bússola</div>
            <div className="font-titulo text-xs leading-tight text-ouro-400">de Azeroth</div>
          </div>
        </div>
        {MENU.map((m) => {
          const ativo = m.tela === tela;
          return (
            <button
              key={m.tela}
              onClick={() => irPara(m.tela)}
              aria-current={ativo ? 'page' : undefined}
              aria-label={m.fase ? `${m.nome} (em breve)` : m.nome}
              className={`relative flex flex-col items-center gap-0.5 rounded-xl px-2 py-2.5 text-xs transition-colors lg:flex-row lg:gap-3 lg:px-3 lg:text-sm ${
                ativo ? 'bg-noite-700 text-ouro-200' : 'text-texto-suave hover:bg-noite-800 hover:text-texto'
              }`}
            >
              {ativo && <span className="absolute inset-y-2 left-0 w-1 rounded-full bg-ouro-400" />}
              <span className="text-xl">{m.icone}</span>
              <span>{m.nome}</span>
              {m.fase && <span className="hidden rounded bg-noite-700 px-1.5 text-[0.65rem] text-texto-suave lg:ml-auto lg:inline">em breve</span>}
            </button>
          );
        })}
        <div className="mt-auto" />
        {desktop && <NovaVersao />}
        <BotaoTradutor />
        {desktop && (
          <button
            onClick={() => void desktop?.alternarHud()}
            className="mt-2 flex flex-col items-center gap-0.5 rounded-xl px-2 py-2.5 text-xs text-texto-suave transition-colors hover:bg-noite-800 hover:text-texto lg:flex-row lg:gap-3 lg:px-3 lg:text-sm"
            title="Janelinha sempre por cima do jogo (Ctrl+Alt+R mostra/esconde)"
            aria-label="Modo HUD"
          >
            <span className="text-xl">🗔</span>
            <span>Modo HUD</span>
          </button>
        )}
        <div className={`mt-2 hidden px-2 text-[0.7rem] leading-snug text-texto-suave lg:block`}>
          WoW Forever · conteúdo Classic
          <br />
          Não mexe no jogo 🔒
        </div>
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="relative z-30 border-b border-ouro-500/20 bg-noite-900/60 px-5 py-3 backdrop-blur">
          <BarraPersonagem />
        </header>
        <AvisoAddon />
        <main className="relative min-h-0 flex-1">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${tela}:${personagemAtivo}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="absolute inset-0"
            >
              {tela === 'mapa' && (
                <div className="flex h-full">
                  <div className="relative min-w-0 flex-1">
                    <TelaMapa />
                  </div>
                  <PainelCoach />
                </div>
              )}
              {tela === 'hoje' && <TelaHoje />}
              {tela === 'coach' && <TelaCoach />}
              {tela === 'diario' && <TelaDiario />}
              {tela === 'personagem' && <TelaPersonagem />}
              {tela === 'equipamento' && <TelaEquipamento />}
              {tela === 'compras' && <TelaCompras />}
              {tela === 'linha' && <TelaLinhaDoTempo />}
              {tela === 'addons' && <TelaAddons />}
              {tela === 'config' && <TelaConfig />}
              {item.fase && <EmBreve nome={item.nome} icone={item.icone} fase={item.fase} />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <ModalMotivo />
      <Avisos />
    </div>
  );
}
