import { useEffect, useMemo, useRef } from 'react';
import { calcularAlertas, lembretesPausados } from './logica/coach';
import { proximoPasso } from './logica/quests';
import { desktop } from './desktop';
import { useLoja, usePersonagem } from './store';

/**
 * Mantém a janela principal e o HUD com o mesmo progresso:
 * busca de novo ao ganhar foco, a cada 4s (se visível) e quando o app desktop pedir.
 */
export function useSincronizacao() {
  useEffect(() => {
    const { sincronizar } = useLoja.getState();
    const aoFocar = () => void sincronizar();
    window.addEventListener('focus', aoFocar);
    const intervalo = window.setInterval(() => {
      if (document.visibilityState === 'visible') void sincronizar();
    }, 4000);
    const parar = desktop?.aoRecarregar(() => void sincronizar());
    return () => {
      window.removeEventListener('focus', aoFocar);
      window.clearInterval(intervalo);
      parar?.();
    };
  }, []);
}

/** No app desktop: "Próximo passo" da bandeja leva ao mapa e foca a quest. */
export function useProximoPassoDaBandeja() {
  useEffect(() => {
    return desktop?.aoPedirProximo(() => {
      const { dados, estado, focar } = useLoja.getState();
      if (!dados || !estado) return;
      const q = proximoPasso(dados, estado.personagens[estado.personagemAtivo]);
      if (q) focar(q.id);
    });
  }, []);
}

/**
 * Notificação discreta do Windows quando aparece um alerta 🔴 novo
 * (ex.: subiu de nível → magias no treinador). Alertas que já existiam
 * quando o app abriu não geram notificação.
 */
export function useNotificacoesCoach() {
  const dados = useLoja((s) => s.dados);
  const p = usePersonagem();
  const vistos = useRef<Set<string> | null>(null);
  const urgentes = useMemo(
    () => (dados && p ? calcularAlertas(dados, p).filter((a) => a.prioridade === 'urgente') : []),
    [dados, p],
  );

  useEffect(() => {
    if (!dados || !p) return;
    const chave = (id: string, titulo: string) => `${id}|${titulo}`;
    if (vistos.current === null) {
      vistos.current = new Set(urgentes.map((a) => chave(a.id, a.titulo)));
      return;
    }
    for (const a of urgentes) {
      const k = chave(a.id, a.titulo);
      if (vistos.current.has(k)) continue;
      vistos.current.add(k);
      if (desktop && !lembretesPausados(p)) void desktop.notificar(`🦉 ${a.titulo}`, a.texto);
    }
  }, [urgentes, dados, p]);
}
