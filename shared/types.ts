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
  /** Magias, talentos e guia da região (null se os arquivos ainda não existirem) */
  coach: DadosCoach | null;
  /** NPCs de serviço das cidades (data/meta/servicos-cidades.json), null se o arquivo não existir */
  servicos?: ServicosCidades | null;
  /** Lista de compras do leilão (data/meta/consumiveis.json), null se o arquivo não existir */
  consumiveis?: DadosConsumiveis | null;
}

// ---------- Compras: consumíveis por menu do leilão (data/meta/consumiveis.json) ----------

/** Um item de uma faixa de nível (nome e efeito copiados do tooltip do Wowhead Forever) */
export interface ItemConsumivel {
  /** id do item no Wowhead */
  id: number;
  nome: string;
  /** Nível exigido para usar */
  nivel: number;
  efeito: string;
  /** Pontos de Primeiros Socorros exigidos (só bandagens) */
  primeirosSocorros?: number;
}

/** Um tipo de consumível (ex.: "Poção de mana"), com as versões do mais fraco ao mais forte */
export interface LinhaConsumivel {
  id: string;
  nome: string;
  paraQue: string;
  /** Quantas levar na bolsa (sugestão do app) */
  levar: number;
  /** sempre = ter na bolsa; chefe = para elite e chefe; grupo = para masmorra; fuga = para fugir */
  quando: 'sempre' | 'chefe' | 'grupo' | 'fuga';
  /** Nome curto (até 7 letras) que o addon escreve em cima do botão da barra */
  rotulo: string;
  /** Cor do nome no botão (mesmas categorias das magias: cura, def, buff, dano, ctrl, util) */
  cor: 'cura' | 'def' | 'buff' | 'dano' | 'ctrl' | 'util';
  /** false = não vai para a barra 6 no /rafon consumiveis (comida e bebida já têm lugar na barra de baixo) */
  naBarra?: false;
  /** Só para estas classes (sem acento, minúsculas). Sem o campo = todas */
  classes?: string[];
  itens: ItemConsumivel[];
}

/** Uma aba = um menu do leilão (Consumíveis → ...) */
export interface AbaConsumiveis {
  id: string;
  /** Nome do menu no leilão */
  nome: string;
  /** Caminho no leilão, ex.: "Consumíveis → Poções" */
  caminho: string;
  icone: string;
  dica: string;
  linhas: LinhaConsumivel[];
}

export interface DadosConsumiveis {
  fonte: string;
  abas: AbaConsumiveis[];
}

/** GET /api/compras/precos: menor preço do Auctionator dos itens da lista */
export interface PrecosCompras {
  /** ok = tem preços; senão a mensagem explica o que fazer */
  situacao: 'ok' | 'sem-wow' | 'sem-arquivo' | 'erro';
  mensagem: string | null;
  varreduraEm: string | null;
  velha: boolean;
  /** id do item → menor preço de 1 unidade, em cobre */
  precos: Record<number, number>;
}

// ---------- Dados do Coach (data/meta/*.json) ----------

/** data/meta/sacerdote-magias.json */
export interface MagiaSacerdote {
  /** Nível em que fica disponível no treinador */
  nivel: number;
  nomePt: string;
  nomeEn: string;
  /** Grau (Rank) da magia, ou null se não tiver */
  grau: number | null;
  /** Custo no treinador, texto curto (ex.: "10 prata") ou null se não confirmado */
  custo: string | null;
  /** Custo em cobre para somar (1 ouro = 10000, 1 prata = 100) ou null */
  custoCobre: number | null;
  /** id da magia no Wowhead Classic */
  spellId: number | null;
  /** 1 frase simples do que faz */
  descricao: string;
  /** true = muito importante para subir solo de Magia Sombria */
  essencial: boolean;
  /** true = aprendida por talento ou quest, não no treinador */
  naoTreinador?: boolean;
  /** Como aprende quando não é no treinador (ex.: "missão de classe"). Sem isso, a tela diz "talento" */
  comoAprende?: string;
  fonte: string[];
  verificado: boolean;
}
export interface DadosMagias {
  versaoJogo: string;
  treinadores: LocalNpc[];
  magias: MagiaSacerdote[];
  fonte: string[];
  verificado: boolean;
  observacoes?: string;
}

/** data/meta/sacerdote-talentos.json */
export interface Talento {
  /** id curto em kebab-case, ex.: "transfusao-de-espirito" */
  id: string;
  arvore: 'disciplina' | 'sagrado' | 'sombra';
  nomePt: string;
  /** vazio quando não foi conferido */
  nomeEn: string;
  /** Linha da árvore (1 = topo) */
  linha: number;
  /** Coluna da árvore (0 = esquerda), lida do jogo */
  coluna?: number;
  maxPontos: number;
  /** O que faz, como o jogo mostrou (vazio = o jogo não mostrou o texto) */
  descricao: string;
  spellId: number | null;
  /** id do nó no sistema de talentos do jogo (C_Traits), para o addon achar o talento na janela */
  no?: number;
  /** ids dos talentos que este libera (setas da árvore) */
  libera?: string[];
}
export interface PassoBuild {
  /** Nível do personagem em que gastar o ponto */
  nivel: number;
  talentoId: string;
  /** Qual ponto deste talento (1, 2, 3...) */
  ponto: number;
  motivo?: string;
}
export interface DadosTalentos {
  versaoJogo: string;
  /** Nível em que ganha o 1º ponto */
  nivelPrimeiroPonto: number;
  talentos: Talento[];
  /** Build solo (Varinha + Defesa desde 08/12/2026), ponto a ponto */
  buildSolo: PassoBuild[];
  /** Resumo da build de cura para grupo/guild */
  buildCura: { titulo: string; passos: string[] };
  reset: { onde: string; custos: string[]; observacao: string };
  fonte: string[];
  verificado: boolean;
  naoVerificado?: string[];
}

/** data/meta/guia-regiao.json */
export interface PontoDeVoo {
  id: string;
  nome: string;
  zona: string;
  /** id da zona do mapa, se existir */
  zonaId: string | null;
  npc: LocalNpc;
  fonte: string[];
  verificado: boolean;
}
export interface Estalagem {
  id: string;
  nome: string;
  zona: string;
  zonaId: string | null;
  npc: LocalNpc;
  fonte: string[];
  verificado: boolean;
}
export interface Profissao {
  id: string;
  nomePt: string;
  nomeEn: string;
  tipo: 'principal' | 'secundaria';
  recomendada: boolean;
  motivo: string;
  treinador: LocalNpc | null;
  fonte: string[];
}
export interface GuiaRegiao {
  pontosDeVoo: PontoDeVoo[];
  estalagens: Estalagem[];
  profissoes: Profissao[];
  dicasGold: string[];
  fonte: string[];
}

/** data/meta/servicos-cidades.json: NPCs de serviço das cidades (pinos do mapa no addon) */
export type CategoriaServico =
  | 'leilao' | 'banco' | 'correio' | 'conserto' | 'reagentes' | 'varinhas' | 'tecido' | 'comida' | 'vendedor' | 'transmog'
  | 'classe' | 'profissao' | 'armas' | 'montaria'
  | 'voo' | 'estalagem' | 'estabulo' | 'guilda' | 'batalha';
/** Filtro da aba Opções do addon */
export type GrupoServico = 'comercio' | 'treino' | 'viagem' | 'outros';
export interface ServicoCidade {
  id: string;
  categoria: CategoriaServico;
  grupo: GrupoServico;
  /** O que é (ex.: "Leilão", "Treinador de Sacerdote") */
  titulo: string;
  /** O que faz, em 1 frase simples */
  descricao: string;
  /** NPCs juntos neste pino (ex.: os 3 leiloeiros lado a lado) */
  npcs: string[];
  cidade: string;
  zonaId: string;
  /** uiMapID do mapa do jogo (vem do Wowhead) */
  uiMapId: number;
  coords: [number, number];
  fonte: string[];
  verificado: boolean;
  naoVerificado?: string[];
  /** Posição confirmada pelo Rafa no jogo (ex.: Transmogrificador do WoW Forever); a busca não apaga */
  manual?: boolean;
}
export interface ServicosCidades {
  atualizadoEm: string;
  fonte: string[];
  zonas: { id: string; nome: string; onde: string; zonaWowhead: number }[];
  servicos: ServicoCidade[];
}

export interface DadosCoach {
  /** Magias do treinador de Sacerdote */
  magias: DadosMagias;
  /** Magias do treinador de Bruxo (data/meta/bruxo-magias.json), ou null se o arquivo não existir */
  magiasBruxo: DadosMagias | null;
  talentos: DadosTalentos;
  guia: GuiaRegiao;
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
  /** Estado do Coach (desde a versão 2 do arquivo) */
  coach: EstadoCoach;
  /** Anotações do Diário */
  diario: NotaDiario[];
  /** Tempo jogado informado pelo usuário, em minutos */
  tempoJogadoMin: number;
  /** Última leitura do addon RafonCompanion (opcional) */
  jogo?: InfoJogo;
  /** Código único do personagem no jogo (GUID, addon 1.48+). Separa personagens com o mesmo nome. */
  idJogo?: string;
  /** Histórico dia a dia (desde a versão 3 do arquivo) */
  linhaDoTempo: LinhaDoTempo;
}

// ---------- Linha do Tempo (histórico do personagem) ----------

/** Atributos da ficha lidos pelo addon (1.24+). null = o jogo não deixou ler */
export interface FichaJogo {
  forca: number | null;
  agilidade: number | null;
  vigor: number | null;
  intelecto: number | null;
  espirito: number | null;
  armadura: number | null;
  vida: number | null;
  mana: number | null;
  danoMagico: number | null;
  cura: number | null;
  /** chance de crítico com magia, em % */
  critico: number | null;
}

export interface PecaEquipada {
  slot: number;
  local: string;
  nome: string;
  qualidade: number;
  nivelItem: number;
  int: number;
  esp: number;
  vig: number;
  armadura: number;
  // ---- Addon 1.44+ (tela Equipamento). Ausentes em addon antigo ----
  /** id do item no Wowhead (tirado do link do jogo) */
  id?: number;
  nivelReq?: number;
  /** INVTYPE_* do jogo (ex.: INVTYPE_ROBE) */
  equip?: string;
  /** classe e subclasse do item no jogo (4 = armadura: 1 tecido, 2 couro, 3 malha, 4 placas, 6 escudo; 2 = arma) */
  classe?: number;
  subclasse?: number;
  /** todos os atributos que o jogo deu (chave do GetItemStats → valor) */
  atributos?: Record<string, number>;
  durAtual?: number;
  durMax?: number;
  /** nota de 0 a 100 calculada pelo addon (a mesma do bonequinho do jogo) */
  nota?: number;
}

export interface SessaoJogo {
  inicio: string;
  fim: string;
  xp: number;
  quests: number;
  mortes: number;
  nivelIni: number;
  nivelFim: number;
  zona: string;
  /** Addon 1.41+: moedas ganhas na sessão, em cobre (já descontando gastos). Sessões antigas não têm */
  ouro?: number;
  /** Addon 1.42+: XP por hora caçando (o do Contador de XP, sem as paradas) no fim da sessão */
  xpHoraCaca?: number;
}

/** Addon 1.42+: última leitura do Contador de XP (médias dos últimos 40 bichos) */
export interface ContadorJogo {
  /** Quando o addon leu (ISO) */
  quando: string;
  bichos: number;
  xpBicho: number;
  /** Segundos entre um bicho e o próximo (sem pausas) */
  intervalo?: number;
  xpHora?: number;
  falta: number;
  faltamBichos?: number;
  /** Segundos para subir de nível no ritmo atual */
  tempo?: number;
  bichosDescanso?: number;
  /** Moedas por bicho, em cobre */
  saqueBicho?: number;
  lixoItens?: number;
  lixoValor?: number;
}

/** Foto de um dia: o último estado lido naquele dia (hora do PC). null = não havia como saber */
export interface FotoDia {
  /** AAAA-MM-DD, no horário do PC */
  dia: string;
  /** Momento da leitura (ISO) */
  em: string;
  /** De onde veio: leitura do jogo, cópia de segurança antiga ou estado do app */
  origem: 'jogo' | 'copia' | 'app';
  nivel: number;
  xp: number;
  /** XP para o próximo nível (só nas leituras novas) */
  xpMax: number | null;
  dinheiroCobre: number | null;
  tempoJogadoMin: number | null;
  zona: string | null;
  /** ids das quests do mapa concluídas (ex.: "q413") */
  quests: string[];
  /** Total de quests concluídas no jogo (inclui as de fora do mapa) */
  totalConcluidas: number | null;
  magias: number[] | null;
  talentosGastos: number | null;
  equipamento: PecaEquipada[] | null;
  reputacoes: { nome: string; nivel: number; valor: number }[] | null;
  mortesTotal: number | null;
  ficha: FichaJogo | null;
}

/** Acontecimento com horário anotado pelo addon (1.24+) */
export interface EventoLinha {
  /** Única: evita duplicar quando o app lê o arquivo várias vezes */
  chave: string;
  quando: string;
  tipo: 'nivel' | 'quest' | 'peca' | 'morte' | 'zona';
  nivel?: number;
  questId?: number;
  xp?: number;
  dinheiro?: number;
  slot?: number;
  de?: string | null;
  para?: string | null;
  qualidade?: number;
  zona?: string;
}

export interface LinhaDoTempo {
  /** Uma foto por dia: chave = AAAA-MM-DD */
  fotos: Record<string, FotoDia>;
  eventos: EventoLinha[];
  /** Todas as sessões já lidas (o addon só guarda as 30 últimas) */
  sessoes: SessaoJogo[];
  /** Quando as cópias de segurança antigas foram aproveitadas (uma vez só) */
  copiasImportadasEm?: string;
}

/** O que veio do addon na última sincronização */
export interface InfoJogo {
  sincronizadoEm: string;
  /** Quando o WoW gravou o arquivo (ISO) */
  arquivoEm: string;
  /** Quando o addon tirou a "foto" (ISO) */
  fotoEm: string;
  nomeNoJogo: string;
  dinheiroCobre: number;
  xpDescansado: number;
  zona: string;
  subzona: string;
  pedra: string;
  profissoes: { nome: string; nivel: number; maximo: number }[];
  /** Diário de quests do jogo, com progresso dos objetivos */
  diario: { id: number; titulo: string; nivel: number; completa: boolean; objetivos: { texto: string; feito: boolean }[] }[];
  /** Ids (Wowhead) de quests concluídas no jogo que o mapa ainda não tem */
  concluidasForaDoMapa: number[];
  totalConcluidas: number;
  talentos: { livres: number; arvores: { nome: string; pontos: number; talentos: { nome: string; pontos: number; maximo: number }[] }[] };
  /** Magias conhecidas (ids) */
  magias: number[];
  /** Fase F: equipamento vestido */
  equipamento?: PecaEquipada[];
  bolsas?: {
    livres: number;
    total: number;
    missao: { id: number; nome: string; qtd: number }[];
    /** Addon 1.34+: todos os itens da mochila (somados por id), com preço de vendedor em cobre */
    itens?: ItemMochila[];
  };
  reputacoes?: { nome: string; nivel: number; valor: number; max: number }[];
  /** Últimas sessões de jogo (horários em ISO) */
  sessoes?: SessaoJogo[];
  mortesTotal?: number;
  /** XP para o próximo nível (addon) */
  xpMax?: number;
  /** Atributos da ficha (addon 1.24+) */
  ficha?: FichaJogo;
  /** Contador de XP (addon 1.42+) */
  contador?: ContadorJogo;
}

export interface ResultadoSincronia {
  ok: boolean;
  mensagem: string;
  questsNovas: number;
  emAndamento: number;
  mudouNivel: boolean;
  /** O app trocou o personagem ativo para quem está no jogo (nome do perfil) */
  trocouPara?: string;
  /** Criou um perfil novo para um personagem que o app ainda não conhecia */
  perfilNovo?: boolean;
}

export interface StatusJogo {
  pastaWow: string | null;
  addonInstalado: boolean;
  versaoAddonInstalada: string | null;
  versaoAddonApp: string;
  arquivo: string | null;
  arquivoEm: string | null;
  sincronizarAuto: boolean;
  /** O que o addon anotou sobre si mesmo dentro do jogo */
  diagnostico: { versaoAddon: string; versaoJogo: string; tocJogo: number | null; eventosIgnorados: string[]; temDados: boolean } | null;
  erros: { onde: string; msg: string; quando: string }[];
}

// ---------- Mochila e leilão (Fase 2 da aba Addons) ----------
export interface ItemMochila {
  id: number;
  nome: string;
  qtd: number;
  /** Preço de vendedor de 1 unidade, em cobre (0 = vendedor não compra) */
  venda: number;
  qualidade: number;
  /** Preso ao personagem ou item de missão: não vai para o leilão */
  preso?: boolean;
}

export interface AnaliseLeilao {
  item: ItemMochila;
  /** Menor preço visto no leilão, 1 unidade, em cobre */
  leilaoUnidade: number;
  /** Dia em que o Auctionator viu esse preço (ISO) */
  leilaoVistoEm: string | null;
  totalLeilao: number;
  /** 5% do leilão */
  taxa: number;
  /** Estimativa: ⚠️ conta não confirmada no WoW Forever */
  deposito: number;
  /** leilão - taxa - depósito */
  liquido: number;
  totalVendedor: number;
  dica: 'leiloar' | 'vendedor';
  /** Quanto a melhor opção ganha a mais (cobre) */
  diferenca: number;
}

export interface StatusLeilao {
  situacao: 'sem-wow' | 'sem-arquivo' | 'sem-mochila' | 'erro' | 'ok';
  mensagem: string | null;
  arquivo: string | null;
  reino: string | null;
  /** Hora da última varredura (ISO) */
  varreduraEm: string | null;
  /** Mais de 3 dias desde a varredura */
  velha: boolean;
  /** Quantos itens o Auctionator conhece */
  itensConhecidos: number;
  /** A conta do depósito ainda não foi confirmada no WoW Forever */
  depositoEstimado: boolean;
  analises: AnaliseLeilao[];
  /** Itens da mochila sem preço no leilão (e que poderiam ir) */
  semPreco: number;
}

// ---------- Gerenciador de addons (aba Addons) ----------
export interface AddonNaPasta {
  /** Nome da pasta dentro de Interface\AddOns (ou de _desativados) */
  pasta: string;
  /** Title do .toc (sem códigos de cor) */
  titulo: string;
  versao: string | null;
  /** Todos os números "## Interface:" dos .toc da pasta */
  interfaces: number[];
  tocs: string[];
  /** Nenhum .toc declara a mesma Interface do cliente (fica amarelo) */
  diferente: boolean;
  /** Pasta sem .toc com o mesmo nome: o jogo ignora */
  semToc: boolean;
  /** Gerenciado pelo app (RafonCompanion): sem desativar/remover aqui */
  protegido: boolean;
}

export interface ClienteWow {
  /** Ex.: 16001 */
  interface: number | null;
  /** Ex.: "1.60.1" */
  versao: string | null;
  /** De onde veio a informação */
  fonte: 'addon' | 'toc' | 'exe' | null;
  /** Ex.: "Classic (família 1.x)" */
  familia: string | null;
}

/** Tradutor de Call (programa separado): o app só liga e desliga */
export interface StatusTradutor {
  instalado: boolean;
  ligado: boolean;
  pasta: string;
}

export interface StatusAddons {
  pastaWow: string | null;
  pastaAddons: string | null;
  cliente: ClienteWow;
  jogoAberto: boolean;
  ativos: AddonNaPasta[];
  desativados: AddonNaPasta[];
}

export interface ResultadoInstalacaoAddon {
  pasta: string;
  acao: 'instalado' | 'atualizado' | 'erro';
  mensagem: string;
  /** Pasta do backup feito antes de substituir */
  backup?: string;
}

export type AcaoAddon = 'desativar' | 'reativar' | 'remover';

export interface EstadoCoach {
  /** Último nível em que passou no treinador */
  nivelTreinado: number;
  /** Pontos de talento já gastos */
  talentosGastos: number;
  /** id da estalagem onde está a Pedra de Regresso, ou null */
  pedraRegresso: string | null;
  /** ids dos pontos de voo já descobertos */
  pontosDeVoo: string[];
  /** Avisos/dicas dispensados e itens de checklist feitos: chave → quando */
  feitos: Record<string, string>;
  /** Pausa os lembretes até esta data (ISO) */
  pausadoAte: string | null;
  /** Magias conhecidas vindas do jogo (ids). Quando existe, o alerta do treinador fica exato */
  magiasConhecidas?: number[];
}

export interface NotaDiario {
  id: string;
  quando: string;
  texto: string;
  tipo: 'aprendi' | 'errei' | 'nota';
}

export interface Config {
  versaoJogo: string;
  porta: number;
  iniciarComWindows: boolean;
  tamanhoFonte: 'normal' | 'grande' | 'enorme';
  sons: boolean;
  /** Pasta do WoW (ex.: ...\World of Warcraft\_forever_). null = detectar sozinho */
  pastaWow: string | null;
  /** Ler o arquivo do addon sozinho quando o jogo salvar */
  sincronizarAuto: boolean;
}

export interface EstadoSalvo {
  /** Versão do formato do arquivo, usada pelas migrações */
  versao: number;
  config: Config;
  personagemAtivo: string;
  personagens: Record<string, Personagem>;
}

// ---------- Nuvem e dupla (Supabase) ----------
export interface GrupoNuvem {
  id: string;
  nome: string;
  codigo: string;
}

export interface PersonagemNuvem {
  user_id: string;
  id_local: string;
  nome: string;
  classe: string | null;
  raca: string | null;
  nivel: number;
  xp_atual: number;
  zona: string | null;
  atualizado_em: string;
  dados: {
    quests?: Personagem['quests'];
    jogo?: Personagem['jogo'];
    /** Resumo por dia da Linha do Tempo (app 0.5+) */
    linhaDoTempo?: (Pick<FotoDia, 'dia' | 'nivel' | 'xp' | 'xpMax' | 'dinheiroCobre' | 'tempoJogadoMin' | 'ficha'> & { quests: number })[];
  };
  meu: boolean;
}

export interface StatusNuvem {
  configurada: boolean;
  url: string | null;
  logado: boolean;
  email: string | null;
  ultimoEnvio: string | null;
  erro: string | null;
}
