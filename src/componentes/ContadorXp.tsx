import { formatarDinheiro, tempoAtras } from './LigacaoJogo';
import { usePersonagem } from '../store';

/** Segundos em texto curto: "39 s", "25 min", "1h29" */
function tempoCurto(seg: number): string {
  if (seg < 60) return `${Math.round(seg)} s`;
  const min = Math.round(seg / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
}

function Numero({ titulo, valor, detalhe, cor }: { titulo: string; valor: string; detalhe?: string; cor?: string }) {
  return (
    <div className="rounded-xl border border-noite-700 bg-noite-800/60 px-3 py-2">
      <div className="text-xs text-texto-suave">{titulo}</div>
      <div className={`text-lg font-semibold ${cor ?? 'text-texto'}`}>{valor}</div>
      {detalhe && <div className="text-xs text-texto-suave">{detalhe}</div>}
    </div>
  );
}

/** Card "Contador de XP": a última leitura do quadro do jogo (/rafon xp), addon 1.42+ */
export function ContadorXp() {
  const p = usePersonagem();
  const c = p?.jogo?.contador;
  if (!c) return null;
  const n = (v: number) => v.toLocaleString('pt-BR');

  return (
    <section className="moldura rounded-2xl p-5 md:col-span-3">
      <h2 className="font-titulo text-lg font-bold text-ouro-200">
        🧮 Contador de XP{' '}
        <span className="font-corpo text-sm font-normal text-texto-suave">
          (médias dos últimos {c.bichos} bichos · leitura de {tempoAtras(c.quando)} · /reload no jogo atualiza)
        </span>
      </h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Numero titulo="XP por hora caçando" valor={c.xpHora ? `${n(c.xpHora)} XP/h` : '—'} cor="text-[#c9a6ff]" detalhe="sem contar paradas e quests" />
        <Numero titulo="Por bicho" valor={`${n(c.xpBicho)} XP`} detalhe={c.intervalo ? `1 a cada ${tempoCurto(c.intervalo)} · ${(60 / c.intervalo).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} por min` : 'ritmo: mate mais 1 bicho'} />
        <Numero
          titulo="Para subir de nível"
          valor={c.faltamBichos !== undefined ? `~${n(c.faltamBichos)} bichos` : '—'}
          detalhe={`faltam ${n(c.falta)} XP${c.tempo ? ` · ~${tempoCurto(c.tempo)}` : ''}`}
        />
        <Numero
          titulo="Saque por bicho"
          valor={formatarDinheiro(c.saqueBicho ?? 0)}
          cor="text-ouro-300"
          detalhe={c.lixoItens ? `lixo na bolsa: ${c.lixoItens} ${c.lixoItens === 1 ? 'item' : 'itens'} · vale ${formatarDinheiro(c.lixoValor ?? 0)}` : 'sem lixo na bolsa'}
        />
      </div>
      {c.bichosDescanso ? <p className="mt-2 text-sm text-[#c77dff]">💜 Descanso: ~{n(c.bichosDescanso)} bichos ainda com XP dobrado</p> : null}
    </section>
  );
}
