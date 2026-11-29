import type { Config, DadosJogo, EstadoSalvo, Personagem, StatusQuest } from '../shared/types';

async function pedir<T>(url: string, opcoes?: RequestInit): Promise<T> {
  let resposta: Response;
  try {
    resposta = await fetch(url, {
      ...opcoes,
      headers: opcoes?.body ? { 'Content-Type': 'application/json' } : undefined,
    });
  } catch {
    throw new Error('Não consegui falar com o servidor local. Ele está aberto?');
  }
  const corpo = await resposta.json().catch(() => ({}));
  if (!resposta.ok) throw new Error((corpo as { erro?: string }).erro ?? 'Algo deu errado.');
  return corpo as T;
}

export const api = {
  dados: () => pedir<DadosJogo>('/api/dados'),
  estado: () => pedir<EstadoSalvo>('/api/estado'),
  mudarStatus: (personagemId: string, questId: string, status: StatusQuest, motivo?: string) =>
    pedir<{ personagem: Personagem; niveisGanhos: number }>(
      `/api/personagens/${personagemId}/quests/${questId}`,
      { method: 'PUT', body: JSON.stringify({ status, motivo }) },
    ),
  concluirAnteriores: (personagemId: string, questId: string) =>
    pedir<{ personagem: Personagem; marcadas: number }>(
      `/api/personagens/${personagemId}/quests/${questId}/concluir-anteriores`,
      { method: 'POST' },
    ),
  atualizarPersonagem: (personagemId: string, dados: { nivel?: number; xpAtual?: number }) =>
    pedir<Personagem>(`/api/personagens/${personagemId}`, { method: 'PATCH', body: JSON.stringify(dados) }),
  atualizarConfig: (dados: Partial<Config>) =>
    pedir<Config>('/api/config', { method: 'PATCH', body: JSON.stringify(dados) }),
};
