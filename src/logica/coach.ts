// Rafon Coach: calcula os alertas a partir do nível, das quests e do estado do Coach.
// Nada aqui inventa dado de jogo: magias, talentos, voos e estalagens vêm de data/meta.
import type { CorpoCoach } from '../api';
import type { DadosJogo, DadosMagias, MagiaSacerdote, PassoBuild, Personagem, Quest } from '../../shared/types';
import type { Tela } from '../store';
import { classeDe, ehSacerdote, formatarCoords, proximoPasso, questCinza, questServe, statusDe } from './quests';

export type Prioridade = 'urgente' | 'importante' | 'dica';

export interface AcaoAlerta {
  rotulo: string;
  corpo?: CorpoCoach;
  aviso?: string;
  ir?: Tela;
  /** Seção da tela para rolar até (id do elemento) */
  ancora?: string;
  focarQuest?: string;
}

export interface Alerta {
  id: string;
  prioridade: Prioridade;
  icone: string;
  titulo: string;
  texto: string;
  acoes: AcaoAlerta[];
}

export const INFO_PRIORIDADE: Record<Prioridade, { icone: string; nome: string; cor: string }> = {
  urgente: { icone: '🔴', nome: 'Urgente', cor: 'var(--color-st-perigo)' },
  importante: { icone: '🟡', nome: 'Importante', cor: 'var(--color-st-andamento)' },
  dica: { icone: '🟢', nome: 'Dica', cor: 'var(--color-st-concluida)' },
};

/** Dicas de iniciante (aparecem 2 por vez, somem ao clicar em "Entendi"). */
const DICAS: { id: string; nivelMin: number; icone: string; titulo: string; texto: string }[] = [
  {
    id: 'dica:item-quest',
    nivelMin: 1,
    icone: '📜',
    titulo: 'Nunca venda item de quest',
    texto: 'Itens com o texto "Item de missão" são da quest. Se vender ou destruir, a quest trava.',
  },
  {
    id: 'dica:combo-sombra',
    nivelMin: 4,
    icone: '🌑',
    titulo: 'Combo básico de Sombra',
    texto: 'Antes da luta: Escudo em você. Na luta: Palavra Sombria: Dor e depois Impacto Mental. Termine com a varinha para poupar mana.',
  },
  {
    id: 'dica:comer-beber',
    nivelMin: 5,
    icone: '🍞',
    titulo: 'Coma e beba entre as lutas',
    texto: 'Compre água e comida no estalajadeiro. Recuperar vida e mana sentado é bem mais rápido que esperar em pé.',
  },
  {
    id: 'dica:descansado',
    nivelMin: 6,
    icone: '😴',
    titulo: 'XP de descanso',
    texto: 'Saia do jogo dentro de uma estalagem ou cidade. Na volta, a barra de XP fica azul e você ganha XP em dobro matando monstros.',
  },
  {
    id: 'dica:bolsas',
    nivelMin: 8,
    icone: '🎒',
    titulo: 'Bolsa cheia atrapalha',
    texto: 'Venda os itens cinzas sempre que passar num vendedor. Bolsas pequenas e baratas já ajudam muito no começo.',
  },
  {
    id: 'dica:tecido',
    nivelMin: 8,
    icone: '🧵',
    titulo: 'Sacerdote só usa tecido',
    texto: 'Armaduras de couro, malha ou placa não servem para você. Prefira itens com Intelecto, Espírito e Vigor.',
  },
  {
    id: 'dica:varinha',
    nivelMin: 10,
    icone: '🪄',
    titulo: 'Varinha é sua melhor amiga',
    texto: 'Uma varinha boa vale mais que qualquer arma no início. Vale gastar um pouco de ouro numa varinha nova.',
  },
];

/** Magias do treinador da classe do personagem (Sacerdote ou Bruxo), ou null se a classe ainda não tem */
export function magiasDaClasse(dados: DadosJogo, p: Personagem): DadosMagias | null {
  if (!dados.coach) return null;
  const classe = classeDe(p);
  if (classe === 'sacerdote') return dados.coach.magias;
  if (classe === 'bruxo') return dados.coach.magiasBruxo;
  return null;
}

export function magiasPendentes(dados: DadosJogo, p: Personagem): MagiaSacerdote[] {
  const daClasse = magiasDaClasse(dados, p);
  if (!daClasse) return [];
  const doTreinador = daClasse.magias.filter((m) => !m.naoTreinador && m.nivel <= p.nivel);
  // Com o addon: compara com as magias que o personagem realmente conhece
  const conhecidas = p.coach.magiasConhecidas;
  if (conhecidas?.length) {
    const set = new Set(conhecidas);
    return doTreinador.filter((m) => m.spellId !== null && !set.has(m.spellId));
  }
  return doTreinador.filter((m) => m.nivel > p.coach.nivelTreinado);
}

export function pontosDeTalento(dados: DadosJogo, p: Personagem): number {
  const primeiro = dados.coach?.talentos.nivelPrimeiroPonto ?? 10;
  return Math.max(0, p.nivel - primeiro + 1);
}

export function proximosPassosBuild(dados: DadosJogo, p: Personagem, quantos: number): PassoBuild[] {
  if (!ehSacerdote(p)) return [];
  return (dados.coach?.talentos.buildSolo ?? []).slice(p.coach.talentosGastos, p.coach.talentosGastos + quantos);
}

export function nomeTalento(dados: DadosJogo, id: string): string {
  return dados.coach?.talentos.talentos.find((t) => t.id === id)?.nomePt ?? id;
}

export function formatarCobre(cobre: number): string {
  const ouro = Math.floor(cobre / 10000);
  const prata = Math.floor((cobre % 10000) / 100);
  const c = cobre % 100;
  return [ouro && `${ouro} ouro`, prata && `${prata} prata`, c && `${c} cobre`].filter(Boolean).join(' ') || '0';
}

/** Zonas onde o personagem está ativo: quests em andamento/feitas + zona do próximo passo. */
function zonasAtivas(dados: DadosJogo, p: Personagem, proximo: Quest | null): Set<string> {
  const zonas = new Set<string>();
  for (const q of dados.quests) {
    const s = statusDe(p, q.id);
    if (s === 'andamento' || s === 'concluida') zonas.add(q.zona);
  }
  if (proximo) zonas.add(proximo.zona);
  return zonas;
}

export function lembretesPausados(p: Personagem): boolean {
  return !!p.coach.pausadoAte && new Date(p.coach.pausadoAte).getTime() > Date.now();
}

export function calcularAlertas(dados: DadosJogo, p: Personagem): Alerta[] {
  const alertas: Alerta[] = [];
  const c = p.coach;
  const coach = dados.coach;
  const proximo = proximoPasso(dados, p);

  // 🔴 Magias novas no treinador
  const magias = magiasPendentes(dados, p);
  if (magias.length) {
    const ordenadas = [...magias].sort((a, b) => Number(b.essencial) - Number(a.essencial) || a.nivel - b.nivel);
    const custo = magias.reduce((s, m) => s + (m.custoCobre ?? 0), 0);
    const semCusto = magias.some((m) => m.custoCobre === null);
    const nomes = ordenadas
      .slice(0, 4)
      .map((m) => `${m.essencial ? '⭐ ' : ''}${m.nomePt}${m.grau ? ` (grau ${m.grau})` : ''}`)
      .join(', ');
    alertas.push({
      id: 'treinador',
      prioridade: 'urgente',
      icone: '📖',
      titulo: `${magias.length} ${magias.length === 1 ? 'magia nova' : 'magias novas'} no treinador`,
      texto: `${nomes}${magias.length > 4 ? ` e mais ${magias.length - 4}` : ''}. ${
        custo === 0 && semCusto
          ? 'Custo: ⚠️ confira no treinador (preços ainda não confirmados).'
          : `Custo: ${formatarCobre(custo)}${semCusto ? ' + algumas sem preço confirmado ⚠️' : ''}.`
      } Treinadores em: ${[...new Set((magiasDaClasse(dados, p)?.treinadores ?? []).map((t) => t.zona))].join(' ou ')}.`,
      acoes: [
        { rotulo: '✔️ Treinei', corpo: { nivelTreinado: p.nivel }, aviso: 'Treinador em dia! 📖' },
        { rotulo: 'Ver lista', ir: 'coach', ancora: 'treinador' },
      ],
    });
  }

  // 🔴 Pontos de talento
  const pontos = pontosDeTalento(dados, p);
  const sobrando = pontos - c.talentosGastos;
  if (coach && sobrando > 0) {
    const passos = proximosPassosBuild(dados, p, sobrando);
    const lista = passos.map((ps) => `${nomeTalento(dados, ps.talentoId)} (${ps.ponto})`).join(', ');
    alertas.push({
      id: 'talento',
      prioridade: 'urgente',
      icone: '🌳',
      titulo: `${sobrando} ${sobrando === 1 ? 'ponto de talento sobrando' : 'pontos de talento sobrando'}`,
      texto: lista ? `Build Varinha + Defesa: ${lista}.` : 'Abra os talentos (tecla N) e gaste o ponto.',
      acoes: [
        { rotulo: '✔️ Gastei', corpo: { talentosGastos: pontos }, aviso: 'Talentos em dia! 🌳' },
        ...(ehSacerdote(p) ? [{ rotulo: 'Ver build', ir: 'coach' as const, ancora: 'talentos' }] : []),
      ],
    });
  }

  // 🟡 Pedra de Regresso
  if (coach) {
    const estalagens = coach.guia.estalagens;
    if (!c.pedraRegresso) {
      alertas.push({
        id: 'pedra',
        prioridade: 'importante',
        icone: '🪨',
        titulo: 'Onde está sua Pedra de Regresso?',
        texto: 'Marque a estalagem onde você vinculou a pedra. Assim eu aviso quando valer a pena trocar.',
        acoes: [{ rotulo: 'Marcar', ir: 'coach', ancora: 'viagem' }],
      });
    } else if (proximo) {
      const atual = estalagens.find((e) => e.id === c.pedraRegresso);
      const naZona = estalagens.find((e) => e.zonaId === proximo.zona);
      const chave = `pedra:${proximo.zona}`;
      if (atual && naZona && atual.zonaId !== proximo.zona && !c.feitos[chave]) {
        alertas.push({
          id: 'pedra-trocar',
          prioridade: 'importante',
          icone: '🪨',
          titulo: 'Troque a Pedra de Regresso',
          texto: `Sua pedra está em ${atual.nome}, mas suas quests agora são em ${naZona.zona}. Fale com ${naZona.npc.nome} (${formatarCoords(naZona.npc.coords)}) e escolha "Vincular aqui".`,
          acoes: [
            { rotulo: '✔️ Troquei', corpo: { pedraRegresso: naZona.id }, aviso: 'Pedra de Regresso atualizada.' },
            { rotulo: 'Agora não', corpo: { marcarFeito: chave } },
          ],
        });
      }
    }

    // 🟡 Pontos de voo nas zonas onde está jogando
    const zonas = zonasAtivas(dados, p, proximo);
    for (const v of coach.guia.pontosDeVoo) {
      if (!v.zonaId || !zonas.has(v.zonaId) || c.pontosDeVoo.includes(v.id)) continue;
      alertas.push({
        id: `voo:${v.id}`,
        prioridade: 'importante',
        icone: '🦅',
        titulo: /^ponto de voo/i.test(v.nome) ? `Pegue o ${v.nome.charAt(0).toLowerCase()}${v.nome.slice(1)}` : `Pegue o ponto de voo: ${v.nome}`,
        texto: `Fale com ${v.npc.nome} em ${v.npc.local ?? v.zona} (${formatarCoords(v.npc.coords)}). Voar economiza muito tempo.`,
        acoes: [{ rotulo: '✔️ Já tenho', corpo: { pontoDeVoo: { id: v.id, tem: true } }, aviso: `Ponto de voo ${v.nome} marcado.` }],
      });
    }
  }

  // 🟡 Quests que ficaram cinzas
  const cinzas = dados.quests.filter((q) => {
    const s = statusDe(p, q.id);
    return questServe(q, p) && s !== 'concluida' && s !== 'pulada' && questCinza(q, p.nivel);
  });
  const chaveCinzas = `cinzas:${p.nivel}`;
  if (cinzas.length && !c.feitos[chaveCinzas]) {
    alertas.push({
      id: 'cinzas',
      prioridade: 'importante',
      icone: '🩶',
      titulo: `${cinzas.length} ${cinzas.length === 1 ? 'quest ficou cinza' : 'quests ficaram cinzas'}`,
      texto: 'Dão pouca XP agora. Faça só se estiverem no caminho; se não, marque como "Pular".',
      acoes: [{ rotulo: 'Entendi', corpo: { marcarFeito: chaveCinzas } }],
    });
  }

  // 🟡 Bolsa quase cheia (dado do addon)
  const bolsas = p.jogo?.bolsas;
  if (bolsas && bolsas.total > 0 && bolsas.livres <= 2 && !c.feitos[`bolsa:${p.jogo?.fotoEm ?? ''}`]) {
    const missao = bolsas.missao.length ? ` Itens de missão (não venda): ${bolsas.missao.map((m) => `${m.nome} x${m.qtd}`).join(', ')}.` : '';
    alertas.push({
      id: 'bolsa',
      prioridade: 'importante',
      icone: '🎒',
      titulo: `Bolsa quase cheia (${bolsas.livres} livres)`,
      texto: `Venda os itens cinza no próximo vendedor.${missao}`,
      acoes: [{ rotulo: 'Entendi', corpo: { marcarFeito: `bolsa:${p.jogo?.fotoEm ?? ''}` } }],
    });
  }

  // 🟢 Dicas (2 por vez)
  const soSacerdote = new Set(['dica:combo-sombra', 'dica:tecido']);
  const dicas = DICAS.filter((d) => ehSacerdote(p) || !soSacerdote.has(d.id));
  for (const d of dicas.filter((d) => p.nivel >= d.nivelMin && !c.feitos[d.id]).slice(0, 2)) {
    alertas.push({
      id: d.id,
      prioridade: 'dica',
      icone: d.icone,
      titulo: d.titulo,
      texto: d.texto,
      acoes: [{ rotulo: 'Entendi', corpo: { marcarFeito: d.id } }],
    });
  }

  return alertas;
}

// ---------- Checklist de guild / grupo ----------
export function checklistGrupo(dados: DadosJogo): { id: string; texto: string }[] {
  const reset = dados.coach?.talentos.reset;
  return [
    { id: 'guild:reset', texto: `Resetar os talentos no treinador de Sacerdote${reset?.custos[0] ? ` (1º reset: ${reset.custos[0]})` : ''}.` },
    { id: 'guild:build', texto: 'Gastar os pontos na build de cura (veja abaixo).' },
    { id: 'guild:itens', texto: 'Trocar itens: priorizar Intelecto e Espírito (e +Cura quando aparecer).' },
    { id: 'guild:barra', texto: 'Montar a barra de cura: Cura, Renovar, Escudo, Dissipar Magia, Fortitude e Ressurreição.' },
    { id: 'guild:agua', texto: 'Levar bastante água (mana) e algumas poções de cura e mana.' },
    { id: 'guild:fortitude', texto: 'Dar Fortitude em todo mundo do grupo antes de começar.' },
    { id: 'guild:sombra', texto: 'Guardar a build Varinha + Defesa anotada no Diário para voltar a subir solo depois.' },
  ];
}
