import { create } from 'zustand';
import type { Config, DadosJogo, EstadoSalvo, NotaDiario, Personagem, StatusQuest } from '../shared/types';
import { api, type CorpoCoach } from './api';
import { comemorar, tocarSom } from './efeitos';

export type Tela = 'mapa' | 'hoje' | 'coach' | 'personagem' | 'equipamento' | 'compras' | 'linha' | 'diario' | 'addons' | 'config';

export interface Filtros {
  meuNivel: boolean;
  importantes: boolean;
  equipamento: boolean;
  sacerdote: boolean;
  mostrarConcluidas: boolean;
}

export interface Aviso {
  id: number;
  tipo: 'sucesso' | 'erro' | 'info';
  texto: string;
}

interface Loja {
  dados: DadosJogo | null;
  estado: EstadoSalvo | null;
  erroCarga: string | null;
  tela: Tela;
  filtros: Filtros;
  /** Quest aberta (expandida) no mapa */
  questAberta: string | null;
  /** Pedido para o mapa centralizar numa quest (muda o "pedido" para repetir) */
  foco: { questId: string; pedido: number } | null;
  avisos: Aviso[];
  pedirMotivoDe: string | null;

  carregar: () => Promise<void>;
  /** Busca só o progresso de novo (sincroniza janela principal e HUD) */
  sincronizar: () => Promise<void>;
  irPara: (tela: Tela) => void;
  alternarFiltro: (f: keyof Filtros) => void;
  abrirQuest: (id: string | null) => void;
  focar: (questId: string) => void;
  mudarStatus: (questId: string, status: StatusQuest, motivo?: string) => Promise<void>;
  concluirAnteriores: (questId: string) => Promise<void>;
  atualizarPersonagem: (d: { nivel?: number; xpAtual?: number; nome?: string }) => Promise<boolean>;
  /** Vários personagens: troca quem a tela mostra */
  escolherPersonagem: (id: string) => Promise<void>;
  atualizarConfig: (d: Partial<Config>) => Promise<void>;
  coach: (d: CorpoCoach, aviso?: string) => Promise<void>;
  anotar: (texto: string, tipo: NotaDiario['tipo']) => Promise<boolean>;
  apagarNota: (notaId: string) => Promise<void>;
  atualizarTempo: (minutos: number) => Promise<void>;
  sincronizarJogo: () => Promise<void>;
  avisar: (tipo: Aviso['tipo'], texto: string) => void;
  fecharAviso: (id: number) => void;
  setPedirMotivo: (questId: string | null) => void;
}

let contadorAviso = 0;

const trocarPersonagem = (estado: EstadoSalvo, p: Personagem): EstadoSalvo => ({
  ...estado,
  personagens: { ...estado.personagens, [p.id]: p },
});

export const useLoja = create<Loja>((set, get) => ({
  dados: null,
  estado: null,
  erroCarga: null,
  tela: 'mapa',
  filtros: { meuNivel: false, importantes: false, equipamento: false, sacerdote: false, mostrarConcluidas: true },
  questAberta: null,
  foco: null,
  avisos: [],
  pedirMotivoDe: null,

  carregar: async () => {
    try {
      const [dados, estado] = await Promise.all([api.dados(), api.estado()]);
      document.documentElement.dataset.fonte = estado.config.tamanhoFonte;
      set({ dados, estado, erroCarga: null });
    } catch (e) {
      set({ erroCarga: (e as Error).message });
    }
  },

  sincronizar: async () => {
    try {
      const estado = await api.estado();
      if (JSON.stringify(estado) !== JSON.stringify(get().estado)) {
        document.documentElement.dataset.fonte = estado.config.tamanhoFonte;
        set({ estado });
      }
    } catch {
      // servidor fora do ar por um instante: tenta de novo no próximo ciclo
    }
  },

  irPara: (tela) => set({ tela }),

  alternarFiltro: (f) => set((s) => ({ filtros: { ...s.filtros, [f]: !s.filtros[f] } })),

  abrirQuest: (id) => set({ questAberta: id }),

  focar: (questId) =>
    set((s) => ({ tela: 'mapa', questAberta: questId, foco: { questId, pedido: (s.foco?.pedido ?? 0) + 1 } })),

  mudarStatus: async (questId, status, motivo) => {
    const { estado, dados, avisar } = get();
    if (!estado || !dados) return;
    try {
      const r = await api.mudarStatus(estado.personagemAtivo, questId, status, motivo);
      set({ estado: trocarPersonagem(estado, r.personagem) });
      const sons = estado.config.sons;
      if (status === 'concluida') {
        const quest = dados.quests.find((q) => q.id === questId);
        comemorar(r.niveisGanhos > 0 ? 'grande' : 'pequena');
        if (sons) tocarSom(r.niveisGanhos > 0 ? 'nivel' : 'quest');
        if (r.niveisGanhos > 0) {
          avisar('sucesso', `🎉 Subiu para o nível ${r.personagem.nivel}! Passe no treinador de ${r.personagem.classe} para aprender magias novas.`);
        } else {
          avisar('sucesso', `✅ "${quest?.nomePt}" concluída${quest?.xp ? ` (+${quest.xp} XP)` : ''}.`);
        }
      }
    } catch (e) {
      avisar('erro', (e as Error).message);
    }
  },

  concluirAnteriores: async (questId) => {
    const { estado, avisar } = get();
    if (!estado) return;
    try {
      const r = await api.concluirAnteriores(estado.personagemAtivo, questId);
      set({ estado: trocarPersonagem(estado, r.personagem) });
      avisar('info', r.marcadas ? `Marquei ${r.marcadas} quests anteriores como concluídas.` : 'As anteriores já estavam marcadas.');
    } catch (e) {
      avisar('erro', (e as Error).message);
    }
  },

  atualizarPersonagem: async (d) => {
    const { estado, avisar } = get();
    if (!estado) return false;
    try {
      const p = await api.atualizarPersonagem(estado.personagemAtivo, d);
      set({ estado: trocarPersonagem(estado, p) });
      avisar('sucesso', 'Personagem atualizado.');
      return true;
    } catch (e) {
      avisar('erro', (e as Error).message);
      return false;
    }
  },

  escolherPersonagem: async (id) => {
    const { estado, avisar } = get();
    if (!estado || estado.personagemAtivo === id) return;
    try {
      await api.trocarPersonagem(id);
      set({ estado: { ...estado, personagemAtivo: id }, questAberta: null, foco: null });
      avisar('info', `Mostrando ${estado.personagens[id]?.nome ?? 'outro personagem'}.`);
    } catch (e) {
      avisar('erro', (e as Error).message);
    }
  },

  atualizarConfig: async (d) => {
    const { estado, avisar } = get();
    if (!estado) return;
    try {
      const config = await api.atualizarConfig(d);
      document.documentElement.dataset.fonte = config.tamanhoFonte;
      set({ estado: { ...estado, config } });
    } catch (e) {
      avisar('erro', (e as Error).message);
    }
  },

  coach: async (d, aviso) => {
    const { estado, avisar } = get();
    if (!estado) return;
    try {
      const p = await api.coach(estado.personagemAtivo, d);
      set({ estado: trocarPersonagem(estado, p) });
      if (aviso) avisar('sucesso', aviso);
    } catch (e) {
      avisar('erro', (e as Error).message);
    }
  },

  anotar: async (texto, tipo) => {
    const { estado, avisar } = get();
    if (!estado) return false;
    try {
      const p = await api.anotar(estado.personagemAtivo, texto, tipo);
      set({ estado: trocarPersonagem(estado, p) });
      return true;
    } catch (e) {
      avisar('erro', (e as Error).message);
      return false;
    }
  },

  apagarNota: async (notaId) => {
    const { estado, avisar } = get();
    if (!estado) return;
    try {
      const p = await api.apagarNota(estado.personagemAtivo, notaId);
      set({ estado: trocarPersonagem(estado, p) });
    } catch (e) {
      avisar('erro', (e as Error).message);
    }
  },

  atualizarTempo: async (minutos) => {
    const { estado, avisar } = get();
    if (!estado) return;
    try {
      const p = await api.atualizarPersonagem(estado.personagemAtivo, { tempoJogadoMin: minutos });
      set({ estado: trocarPersonagem(estado, p) });
      avisar('sucesso', 'Tempo jogado atualizado.');
    } catch (e) {
      avisar('erro', (e as Error).message);
    }
  },

  sincronizarJogo: async () => {
    const { estado, avisar } = get();
    if (!estado) return;
    try {
      const r = await api.sincronizarJogo();
      // A sincronização pode trocar o personagem ativo ou criar um perfil novo: busca tudo de novo
      const novo = await api.estado().catch(() => trocarPersonagem(estado, r.personagem));
      set({ estado: novo });
      avisar(r.ok ? 'sucesso' : 'info', r.ok ? `🎮 ${r.mensagem}` : `🎮 ${r.mensagem}`);
    } catch (e) {
      avisar('erro', (e as Error).message);
    }
  },

  avisar: (tipo, texto) => {
    const id = ++contadorAviso;
    set((s) => ({ avisos: [...s.avisos.slice(-3), { id, tipo, texto }] }));
    setTimeout(() => get().fecharAviso(id), tipo === 'erro' ? 7000 : 4500);
  },

  fecharAviso: (id) => set((s) => ({ avisos: s.avisos.filter((a) => a.id !== id) })),

  setPedirMotivo: (questId) => set({ pedirMotivoDe: questId }),
}));

/** Personagem ativo (atalho) */
export function usePersonagem(): Personagem | undefined {
  return useLoja((s) => (s.estado ? s.estado.personagens[s.estado.personagemAtivo] : undefined));
}
