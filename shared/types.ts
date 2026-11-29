// Tipos compartilhados entre servidor e telas.
// Os dados das quests ficam em data/quests/*.json e seguem o tipo Quest abaixo.

export type TipoQuest =
  | 'matar' // ⚔️
  | 'coletar' // 📦
  | 'falar' // 🗣️ (inclui "entregar item / levar recado")
  | 'explorar' // 🧭
  | 'masmorra' // 🏰
  | 'usar'; // 🛠️ usar item/objeto no mundo

export interface LocalNpc {
  /** Nome do NPC ou objeto em PT-BR (ex.: "Montanhista Cervevada") */
  nome: string;
  /** Nome em inglês, ajuda a pesquisar (ex.: "Mountaineer Thunderbrew") */
  nomeEn?: string;
  /** Zona em PT-BR (ex.: "Loch Modan") */
  zona: string;
  /** Subárea opcional (ex.: "Torre de guarda sul") */
  local?: string;
  /** Coordenadas [x, y] do mapa da zona, ou null se não confirmadas */
  coords: [number, number] | null;
}

export interface ItemRecompensa {
  nome: string;
  nomeEn?: string;
  /** Ex.: "Tecido - Pulsos", "Cajado", "Varinha", "Consumível" */
  tipo: string;
  /** true se vale a pena para Sacerdote */
  bomParaSacerdote: boolean;
  /** Motivo curto (ex.: "tecido com Intelecto") */
  motivo?: string;
}

export interface Recompensas {
  /** Ex.: "25 cobre", "1 prata 50 cobre" */
  dinheiro?: string;
  /** true = você escolhe 1 item da lista; false = recebe todos */
  escolha: boolean;
  itens: ItemRecompensa[];
}

export interface Quest {
  /** "q" + id do Wowhead. Ex.: "q26131" */
  id: string;
  wowheadId: number | null;
  nomePt: string;
  nomeEn: string;
  /** Nível da quest (o número entre colchetes no diário) */
  nivel: number;
  /** Nível mínimo para pegar */
  nivelMin: number;
  /** id da zona (ver data/meta/mundo.json) */
  zona: string;
  /** id da cadeia (ver data/meta/mundo.json) */
  cadeia: string;
  /** Ordem sugerida dentro da zona (1, 2, 3...) para montar o roteiro */
  ordem: number;
  tipo: TipoQuest;
  /** true = cadeia principal da zona; false = secundária */
  principal: boolean;
  /** null = qualquer classe; "sacerdote" = só para Sacerdote; outra classe = não aparece para o Rafon */
  classe: string | null;
  /** null = qualquer raça; ex.: "gnomo", "anao" */
  raca: string | null;
  quemDa: LocalNpc;
  quemRecebe: LocalNpc;
  /** ids de quests que precisam estar concluídas antes */
  preRequisitos: string[];
  /** ids das quests que esta libera */
  proximas: string[];
  /** XP ao concluir no nível certo, ou null se não confirmado */
  xp: number | null;
  /** 🎯 1 linha */
  objetivo: string;
  /** ⚔️ passo a passo curto */
  oQueFazer: string;
  /** 🎁 */
  recompensas: Recompensas;
  /** 💡 */
  dica?: string;
  /** ⚠️ */
  cuidado?: string;
  /** true se dá equipamento útil para Sacerdote */
  equipamentoUtil: boolean;
  /** URLs das fontes */
  fonte: string[];
  /** true = núcleo confirmado: existe no Classic, nome PT-BR oficial e NPCs certos */
  verificado: boolean;
  /** Detalhes ainda sem confirmar (ex.: "coordenadas de entrega"). Aparecem com ⚠️ no cartão */
  naoVerificado?: string[];
  /** Objetivo oficial do Wowhead PT-BR (preenchido por npm run conferir:wowhead) */
  objetivoOficial?: string;
}

export interface Zona {
  id: string;
  nomePt: string;
  nomeEn: string;
  regiao: string;
  /** Faixa de nível */
  niveis: [number, number];
  /** Ordem no roteiro do Rafon */
  ordem: number;
  /** Texto curto sobre a zona */
  descricao: string;
  /** true = zona opcional (ex.: zona inicial de outra raça) */
  opcional?: boolean;
}

export interface Cadeia {
  id: string;
  zona: string;
  nomePt: string;
  principal: boolean;
  /** Cor da cadeia no mapa (hex) */
  cor?: string;
}

export interface Mundo {
  regioes: { id: string; nomePt: string; nomeEn: string }[];
  zonas: Zona[];
  cadeias: Cadeia[];
}

/** Tabela de XP: xpParaProximo[nivel] = XP necessário para ir de nivel para nivel+1 */
export interface TabelaXp {
  versaoJogo: string;
  fonte: string[];
  verificado: boolean;
  xpParaProximo: Record<string, number>;
}

export interface DadosJogo {
  versaoJogo: string;
  mundo: Mundo;
  quests: Quest[];
  xp: TabelaXp;
}

// ---------- Progresso (salvo no PC do usuário) ----------

export type StatusQuest = 'nao_iniciada' | 'andamento' | 'concluida' | 'pulada';

export interface ProgressoQuest {
  status: StatusQuest;
  /** Obrigatório quando status = "pulada" */
  motivo?: string;
  atualizadoEm: string;
}

export interface EventoHistorico {
  quando: string;
  tipo: 'quest' | 'nivel' | 'xp' | 'nota';
  texto: string;
}

export interface Personagem {
  id: string;
  nome: string;
  raca: string;
  classe: string;
  faccao: 'Aliança' | 'Horda';
  base: string;
  nivel: number;
  /** XP atual dentro do nível */
  xpAtual: number;
  quests: Record<string, ProgressoQuest>;
  historico: EventoHistorico[];
  criadoEm: string;
}

export interface Config {
  versaoJogo: string;
  porta: number;
  iniciarComWindows: boolean;
  tamanhoFonte: 'normal' | 'grande' | 'enorme';
  sons: boolean;
}

export interface EstadoSalvo {
  /** Versão do formato do arquivo, usada pelas migrações */
  versao: number;
  config: Config;
  personagemAtivo: string;
  personagens: Record<string, Personagem>;
}
