import type {
  AcaoAddon,
  Config,
  DadosJogo,
  EstadoSalvo,
  GrupoNuvem,
  NotaDiario,
  Personagem,
  PersonagemNuvem,
  ResultadoInstalacaoAddon,
  ResultadoSincronia,
  StatusAddons,
  PrecosCompras,
  StatusLeilao,
  StatusJogo,
  StatusNuvem,
  StatusQuest,
  StatusTradutor,
} from '../shared/types';

export interface CorpoCoach {
  nivelTreinado?: number;
  talentosGastos?: number;
  pedraRegresso?: string | null;
  pontoDeVoo?: { id: string; tem: boolean };
  marcarFeito?: string;
  desmarcarFeito?: string;
  pausarHoras?: number | null;
}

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

/** Manda o .zip do addon direto para o servidor local (sem JSON) */
async function enviarZip(arquivo: File): Promise<{ resultados: ResultadoInstalacaoAddon[]; status: StatusAddons }> {
  let resposta: Response;
  try {
    resposta = await fetch('/api/addons/instalar', { method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: arquivo });
  } catch {
    throw new Error('Não consegui falar com o servidor local. Ele está aberto?');
  }
  const corpo = await resposta.json().catch(() => ({}));
  if (resposta.status === 413) throw new Error('O zip passa de 50 MB. Isso não parece um addon.');
  if (!resposta.ok) throw new Error((corpo as { erro?: string }).erro ?? 'Não consegui instalar.');
  return corpo as { resultados: ResultadoInstalacaoAddon[]; status: StatusAddons };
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
  trocarPersonagem: (id: string) => pedir<{ personagemAtivo: string }>('/api/personagem-ativo', { method: 'POST', body: JSON.stringify({ id }) }),
  atualizarPersonagem: (personagemId: string, dados: { nivel?: number; xpAtual?: number; tempoJogadoMin?: number; nome?: string }) =>
    pedir<Personagem>(`/api/personagens/${personagemId}`, { method: 'PATCH', body: JSON.stringify(dados) }),
  coach: (personagemId: string, dados: CorpoCoach) =>
    pedir<Personagem>(`/api/personagens/${personagemId}/coach`, { method: 'PATCH', body: JSON.stringify(dados) }),
  anotar: (personagemId: string, texto: string, tipo: NotaDiario['tipo']) =>
    pedir<Personagem>(`/api/personagens/${personagemId}/diario`, { method: 'POST', body: JSON.stringify({ texto, tipo }) }),
  apagarNota: (personagemId: string, notaId: string) =>
    pedir<Personagem>(`/api/personagens/${personagemId}/diario/${notaId}`, { method: 'DELETE' }),
  statusJogo: () => pedir<StatusJogo>('/api/jogo/status'),
  sincronizarJogo: () => pedir<ResultadoSincronia & { personagem: Personagem }>('/api/jogo/sincronizar', { method: 'POST', body: '{}' }),
  instalarAddon: () => pedir<{ ok: boolean; destino: string; status: StatusJogo }>('/api/jogo/instalar-addon', { method: 'POST', body: '{}' }),
  // Gerenciador de addons (aba Addons)
  addons: () => pedir<StatusAddons>('/api/addons'),
  // Tradutor de Call (programa separado): liga e desliga
  tradutor: () => pedir<StatusTradutor>('/api/tradutor'),
  ligarTradutor: () => pedir<StatusTradutor>('/api/tradutor/ligar', { method: 'POST', body: '{}' }),
  desligarTradutor: () => pedir<StatusTradutor>('/api/tradutor/desligar', { method: 'POST', body: '{}' }),
  leilao: () => pedir<StatusLeilao>('/api/leilao'),
  precosCompras: () => pedir<PrecosCompras>('/api/compras/precos'),
  instalarAddonZip: enviarZip,
  acaoAddon: (nome: string, acao: AcaoAddon) =>
    pedir<{ mensagem: string; status: StatusAddons }>('/api/addons/acao', { method: 'POST', body: JSON.stringify({ nome, acao }) }),
  abrirPastaAddon: (nome?: string, onde?: 'ativos' | 'desativados' | 'backup') =>
    pedir<{ ok: boolean }>('/api/addons/abrir-pasta', { method: 'POST', body: JSON.stringify({ nome, onde }) }),
  atualizarConfig: (dados: Partial<Config>) =>
    pedir<Config>('/api/config', { method: 'PATCH', body: JSON.stringify(dados) }),
  // Nuvem e dupla (Supabase)
  nuvem: () => pedir<StatusNuvem>('/api/nuvem'),
  nuvemConfig: (url: string, chave: string) =>
    pedir<StatusNuvem>('/api/nuvem/config', { method: 'POST', body: JSON.stringify({ url, chave }) }),
  nuvemEntrar: (email: string, senha: string, criarConta: boolean) =>
    pedir<{ precisaConfirmar: boolean; status: StatusNuvem }>('/api/nuvem/entrar', {
      method: 'POST',
      body: JSON.stringify({ email, senha, criarConta }),
    }),
  nuvemSair: () => pedir<StatusNuvem>('/api/nuvem/sair', { method: 'POST', body: '{}' }),
  nuvemEnviar: () => pedir<StatusNuvem>('/api/nuvem/enviar', { method: 'POST', body: '{}' }),
  dupla: () => pedir<{ grupos: GrupoNuvem[]; personagens: PersonagemNuvem[] }>('/api/nuvem/dupla'),
  duplaCriar: (nome: string) => pedir<{ codigo: string }>('/api/nuvem/dupla/criar', { method: 'POST', body: JSON.stringify({ nome }) }),
  duplaEntrar: (codigo: string) => pedir<{ nome: string }>('/api/nuvem/dupla/entrar', { method: 'POST', body: JSON.stringify({ codigo }) }),
  duplaSair: (grupoId: string) => pedir<{ ok: boolean }>('/api/nuvem/dupla/sair', { method: 'POST', body: JSON.stringify({ grupoId }) }),
};
