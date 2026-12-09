// Linha do Tempo: transforma as fotos do dia, as sessões e os acontecimentos em cartões,
// resumos por semana/mês, séries para os gráficos e a comparação entre duas datas.
// Nada aqui inventa dado: o que não foi lido fica null e a tela mostra ⚠️.
import type { DadosJogo, EventoLinha, FichaJogo, FotoDia, LinhaDoTempo, PecaEquipada, SessaoJogo } from '../../shared/types';
import { dataDoDia, diaLocal, diasEntre, inicioDaSemana, mesDoDia } from '../../shared/dias';

// ---------- Nota de força ----------
/** Mesmos pesos da nota das peças do addon (Tooltips.lua) + dano mágico */
export const PESOS_NOTA = { intelecto: 1, espirito: 1, danoMagico: 1, vigor: 0.6, armadura: 0.02 } as const;

/** Int + Esp + Dano mágico + 0,6 × Vig + 0,02 × Armadura. null = a ficha ainda não foi lida */
export function notaForca(f: FichaJogo | null | undefined): number | null {
  if (!f || f.intelecto === null || f.espirito === null || f.vigor === null || f.armadura === null) return null;
  const n =
    f.intelecto * PESOS_NOTA.intelecto +
    f.espirito * PESOS_NOTA.espirito +
    (f.danoMagico ?? 0) * PESOS_NOTA.danoMagico +
    f.vigor * PESOS_NOTA.vigor +
    f.armadura * PESOS_NOTA.armadura;
  return Math.round(n * 10) / 10;
}

// ---------- Evolução desde a criação ----------
export const NIVEL_MAXIMO = 60;

/** % do caminho do nível 1 ao 60: (nível − 1 + parte do nível) ÷ 59. Sem XP máx. lida, conta só os níveis inteiros */
export function evolucaoDaFoto(f: Pick<FotoDia, 'nivel' | 'xp' | 'xpMax'>): { pct: number; aproximado: boolean } {
  if (f.nivel >= NIVEL_MAXIMO) return { pct: 100, aproximado: false };
  const temParte = !!f.xpMax && f.xpMax > 0;
  const parte = temParte ? Math.min(1, Math.max(0, f.xp / f.xpMax!)) : 0;
  return { pct: ((f.nivel - 1 + parte) / (NIVEL_MAXIMO - 1)) * 100, aproximado: !temParte };
}

// ---------- Ajudantes ----------
export function fotosEmOrdem(lt: LinhaDoTempo): FotoDia[] {
  return Object.values(lt.fotos).sort((a, b) => a.dia.localeCompare(b.dia));
}

/** Dia (local) em que a sessão terminou: é quando o jogo grava a foto */
const diaDaSessao = (s: SessaoJogo) => diaLocal(new Date(s.fim));
const minutosDe = (s: SessaoJogo) => Math.max(0, Math.round((new Date(s.fim).getTime() - new Date(s.inicio).getTime()) / 60000));

const NOME_ATRIB = { int: 'Int', esp: 'Esp', vig: 'Vig', armadura: 'Armadura' } as const;
function ganhoDaPeca(nova: PecaEquipada | undefined, velha: PecaEquipada | undefined): string | null {
  if (!nova) return null;
  const partes: string[] = [];
  for (const k of ['int', 'esp', 'vig', 'armadura'] as const) {
    const d = (nova[k] ?? 0) - (velha?.[k] ?? 0);
    if (d) partes.push(`${d > 0 ? '+' : ''}${d} ${NOME_ATRIB[k]}`);
  }
  return partes.length ? partes.join(', ') : null;
}

export const NOME_SLOT: Record<number, string> = {
  1: 'Cabeça', 2: 'Pescoço', 3: 'Ombros', 5: 'Peito', 6: 'Cintura', 7: 'Pernas', 8: 'Pés', 9: 'Pulsos', 10: 'Mãos',
  11: 'Dedo 1', 12: 'Dedo 2', 13: 'Berloque 1', 14: 'Berloque 2', 15: 'Costas', 16: 'Mão principal', 17: 'Mão secundária', 18: 'Longo alcance',
};

// ---------- Cartão do dia ----------
export interface PecaTrocada {
  local: string;
  de: string | null;
  para: string | null;
  qualidade: number | null;
  ganho: string | null;
}
export interface Marco {
  icone: string;
  texto: string;
}
export interface DiaLinha {
  dia: string;
  foto: FotoDia | null;
  anterior: FotoDia | null;
  /** Primeira foto de todas: o começo do acompanhamento (não dá para saber o que mudou nesse dia) */
  comeco: boolean;
  minutos: number;
  xp: number;
  nivelIni: number;
  nivelFim: number;
  mortes: number;
  quests: { id: string; nome: string }[];
  pecas: PecaTrocada[];
  magias: string[];
  talentos: number | null;
  reputacao: { nome: string; ganho: number; subiu: boolean }[];
  ouro: number | null;
  marcos: Marco[];
  nota: number | null;
  evolucao: number | null;
  /** Quanto o % de evolução andou desde o dia anterior com foto */
  evolucaoGanha: number | null;
  sessoes: number;
}

export function montarDias(lt: LinhaDoTempo, dados: DadosJogo): DiaLinha[] {
  const fotos = fotosEmOrdem(lt);
  const sessoesPorDia = new Map<string, SessaoJogo[]>();
  for (const s of lt.sessoes) {
    const d = diaDaSessao(s);
    sessoesPorDia.set(d, [...(sessoesPorDia.get(d) ?? []), s]);
  }
  const eventosPorDia = new Map<string, EventoLinha[]>();
  for (const e of lt.eventos) {
    const d = diaLocal(new Date(e.quando));
    eventosPorDia.set(d, [...(eventosPorDia.get(d) ?? []), e]);
  }
  const dias = [...new Set([...fotos.map((f) => f.dia), ...sessoesPorDia.keys(), ...eventosPorDia.keys()])].sort();

  const nomeQuest = new Map(dados.quests.map((q) => [q.id, q.nomePt]));
  const todasMagias = [...(dados.coach?.magias.magias ?? []), ...(dados.coach?.magiasBruxo?.magias ?? [])];
  const nomeMagia = new Map(todasMagias.filter((m) => m.spellId).map((m) => [m.spellId!, m.nomePt]));
  const zonasVistas = new Set<string>();
  let jaTeveAzul = false;
  let ultimaFoto: FotoDia | null = null;
  const primeiraFoto = fotos[0]?.dia;

  return dias.map((dia) => {
    const foto = lt.fotos[dia] ?? null;
    const anterior = ultimaFoto;
    const sess = sessoesPorDia.get(dia) ?? [];
    const evs = eventosPorDia.get(dia) ?? [];
    const comeco = dia === primeiraFoto && !anterior;
    const marcos: Marco[] = [];

    // Tempo, XP, mortes e níveis
    const minutos = sess.reduce((s, x) => s + minutosDe(x), 0);
    const xp = sess.reduce((s, x) => s + x.xp, 0);
    const mortes = sess.length ? sess.reduce((s, x) => s + x.mortes, 0) : evs.filter((e) => e.tipo === 'morte').length;
    const nivelIni = anterior?.nivel ?? (sess.length ? Math.min(...sess.map((s) => s.nivelIni)) : (foto?.nivel ?? 1));
    const nivelFim = foto?.nivel ?? (sess.length ? Math.max(...sess.map((s) => s.nivelFim)) : nivelIni);

    // Quests entregues: diferença entre as fotos + acontecimentos do addon
    const quests = new Map<string, string>();
    if (foto && anterior) {
      const antes = new Set(anterior.quests);
      for (const id of foto.quests) if (!antes.has(id)) quests.set(id, nomeQuest.get(id) ?? id);
    }
    for (const e of evs) {
      if (e.tipo !== 'quest' || !e.questId) continue;
      const id = `q${e.questId}`;
      if (!quests.has(id)) quests.set(id, nomeQuest.get(id) ?? `Quest nº ${e.questId} (fora do mapa)`);
    }

    // Peças: acontecimentos primeiro; o que mudou entre as fotos completa o resto
    const pecas: PecaTrocada[] = [];
    const slotsVistos = new Set<number>();
    for (const e of evs) {
      if (e.tipo !== 'peca' || !e.slot) continue;
      slotsVistos.add(e.slot);
      const nova = foto?.equipamento?.find((p) => p.slot === e.slot && p.nome === e.para);
      const velha = anterior?.equipamento?.find((p) => p.slot === e.slot && p.nome === e.de);
      pecas.push({ local: NOME_SLOT[e.slot] ?? `Lugar ${e.slot}`, de: e.de ?? null, para: e.para ?? null, qualidade: e.qualidade ?? nova?.qualidade ?? null, ganho: ganhoDaPeca(nova, velha) });
    }
    if (foto?.equipamento && anterior?.equipamento) {
      for (const slot of Object.keys(NOME_SLOT).map(Number)) {
        if (slotsVistos.has(slot)) continue;
        const nova = foto.equipamento.find((p) => p.slot === slot);
        const velha = anterior.equipamento.find((p) => p.slot === slot);
        if ((nova?.nome ?? null) === (velha?.nome ?? null)) continue;
        pecas.push({ local: NOME_SLOT[slot], de: velha?.nome ?? null, para: nova?.nome ?? null, qualidade: nova?.qualidade ?? null, ganho: ganhoDaPeca(nova, velha) });
      }
    }

    // Magias, talentos, reputação e ouro (só com as duas fotos)
    const magias: string[] = [];
    let talentos: number | null = null;
    const reputacao: DiaLinha['reputacao'] = [];
    let ouro: number | null = null;
    if (foto && anterior) {
      if (foto.magias && anterior.magias) {
        const antes = new Set(anterior.magias);
        const novas = foto.magias.filter((id) => !antes.has(id));
        const conhecidas = novas.map((id) => nomeMagia.get(id)).filter((n): n is string => !!n);
        magias.push(...new Set(conhecidas));
        const outras = novas.length - conhecidas.length;
        if (outras > 0) magias.push(`+${outras} outra${outras > 1 ? 's' : ''} (fora da lista do app)`);
      }
      if (foto.talentosGastos !== null && anterior.talentosGastos !== null) talentos = foto.talentosGastos - anterior.talentosGastos;
      if (foto.reputacoes && anterior.reputacoes) {
        for (const r of foto.reputacoes) {
          const a = anterior.reputacoes.find((x) => x.nome === r.nome);
          if (!a) continue;
          if (r.nivel !== a.nivel) reputacao.push({ nome: r.nome, ganho: 0, subiu: r.nivel > a.nivel });
          else if (r.valor !== a.valor) reputacao.push({ nome: r.nome, ganho: r.valor - a.valor, subiu: false });
        }
      }
      if (foto.dinheiroCobre !== null && anterior.dinheiroCobre !== null) ouro = foto.dinheiroCobre - anterior.dinheiroCobre;
    }

    // Marcos
    if (comeco) marcos.push({ icone: '🚩', texto: `Começo do acompanhamento: nível ${foto!.nivel} e ${foto!.quests.length} quests do mapa já feitas` });
    if (!comeco && nivelFim > nivelIni) marcos.push({ icone: '⬆️', texto: nivelFim - nivelIni > 1 ? `Subiu ${nivelFim - nivelIni} níveis: agora é ${nivelFim}!` : `Subiu para o nível ${nivelFim}!` });
    const azulHoje = pecas.some((p) => (p.qualidade ?? 0) >= 3) || (foto?.equipamento ?? []).some((p) => p.qualidade >= 3);
    if (azulHoje && !jaTeveAzul) {
      jaTeveAzul = true;
      if (!comeco) marcos.push({ icone: '💎', texto: 'Primeira peça azul (rara)!' });
    }
    const zonasDoDia = [...evs.filter((e) => e.tipo === 'zona' && e.zona).map((e) => e.zona!), ...sess.map((s) => s.zona), ...(foto?.zona ? [foto.zona] : [])].filter(Boolean);
    for (const z of zonasDoDia) {
      if (zonasVistas.has(z)) continue;
      zonasVistas.add(z);
      if (!comeco && dia !== dias[0]) marcos.push({ icone: '🧭', texto: `Primeira vez em ${z}` });
    }
    if (mortes > 0) marcos.push({ icone: '💀', texto: mortes === 1 ? 'Morreu 1 vez' : `Morreu ${mortes} vezes` });

    const evolucao = foto ? evolucaoDaFoto(foto).pct : null;
    const evolucaoGanha = foto && anterior ? evolucaoDaFoto(foto).pct - evolucaoDaFoto(anterior).pct : null;
    if (foto) ultimaFoto = foto;

    return {
      dia,
      foto,
      anterior,
      comeco,
      minutos,
      xp,
      nivelIni,
      nivelFim,
      mortes,
      quests: [...quests].map(([id, nome]) => ({ id, nome })),
      pecas,
      magias,
      talentos,
      reputacao,
      ouro,
      marcos,
      nota: notaForca(foto?.ficha),
      evolucao,
      evolucaoGanha,
      sessoes: sess.length,
    };
  });
}

// ---------- Agrupar por dia, semana e mês ----------
export type Agrupamento = 'dia' | 'semana' | 'mes';
export interface Grupo {
  chave: string;
  titulo: string;
  dias: DiaLinha[];
  resumo: {
    nivelIni: number;
    nivelFim: number;
    quests: number;
    minutos: number;
    xp: number;
    mortes: number;
    notaIni: number | null;
    notaFim: number | null;
    evolIni: number | null;
    evolFim: number | null;
  };
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DIAS_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

export function tituloDoDia(dia: string): string {
  const d = dataDoDia(dia);
  return `${DIAS_SEMANA[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
}
export function diaCurto(dia: string): string {
  const d = dataDoDia(dia);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}
const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function agrupar(dias: DiaLinha[], como: Agrupamento): Grupo[] {
  const chaveDe = (d: string) => (como === 'dia' ? d : como === 'semana' ? inicioDaSemana(d) : mesDoDia(d));
  const mapa = new Map<string, DiaLinha[]>();
  for (const d of dias) mapa.set(chaveDe(d.dia), [...(mapa.get(chaveDe(d.dia)) ?? []), d]);
  return [...mapa]
    .sort(([a], [b]) => b.localeCompare(a)) // mais novo em cima
    .map(([chave, lista]) => {
      const comNota = lista.filter((d) => d.nota !== null);
      const comEvol = lista.filter((d) => d.evolucao !== null);
      const primeiro = lista[0];
      const titulo =
        como === 'dia'
          ? maiuscula(tituloDoDia(chave))
          : como === 'semana'
            ? `Semana de ${diaCurto(chave)}`
            : `${maiuscula(MESES[Number(chave.slice(5, 7)) - 1])} de ${chave.slice(0, 4)}`;
      return {
        chave,
        titulo,
        dias: [...lista].reverse(),
        resumo: {
          nivelIni: primeiro.nivelIni,
          nivelFim: lista[lista.length - 1].nivelFim,
          quests: lista.reduce((s, d) => s + d.quests.length, 0),
          minutos: lista.reduce((s, d) => s + d.minutos, 0),
          xp: lista.reduce((s, d) => s + d.xp, 0),
          mortes: lista.reduce((s, d) => s + d.mortes, 0),
          notaIni: primeiro.anterior ? notaForca(primeiro.anterior.ficha) ?? comNota[0]?.nota ?? null : (comNota[0]?.nota ?? null),
          notaFim: comNota[comNota.length - 1]?.nota ?? null,
          evolIni: primeiro.anterior ? evolucaoDaFoto(primeiro.anterior).pct : (comEvol[0]?.evolucao ?? null),
          evolFim: comEvol[comEvol.length - 1]?.evolucao ?? null,
        },
      };
    });
}

// ---------- Séries para os gráficos ----------
export interface PontoSerie {
  dia: string;
  evolucao: number;
  aproximado: boolean;
  nivel: number;
  nota: number | null;
  intelecto: number | null;
  espirito: number | null;
  vigor: number | null;
}
export function serie(lt: LinhaDoTempo): PontoSerie[] {
  return fotosEmOrdem(lt).map((f) => {
    const e = evolucaoDaFoto(f);
    return {
      dia: f.dia,
      evolucao: e.pct,
      aproximado: e.aproximado,
      nivel: f.nivel + (f.xpMax ? Math.min(1, f.xp / f.xpMax) : 0),
      nota: notaForca(f.ficha),
      intelecto: f.ficha?.intelecto ?? null,
      espirito: f.ficha?.espirito ?? null,
      vigor: f.ficha?.vigor ?? null,
    };
  });
}

/** Variação da nota de força: hoje contra a foto de ~7 dias atrás (ou a mais antiga com nota) */
export function variacaoNota(lt: LinhaDoTempo): { pct: number; desde: string; semana: boolean } | null {
  const comNota = fotosEmOrdem(lt).filter((f) => notaForca(f.ficha) !== null);
  if (comNota.length < 2) return null;
  const hoje = comNota[comNota.length - 1];
  const semanaPassada = [...comNota].reverse().find((f) => diasEntre(f.dia, hoje.dia) >= 7);
  const base = semanaPassada ?? comNota[0];
  const a = notaForca(base.ficha)!;
  const b = notaForca(hoje.ficha)!;
  if (!a) return null;
  return { pct: ((b - a) / a) * 100, desde: base.dia, semana: !!semanaPassada };
}

// ---------- Comparar duas datas ----------
export interface LinhaComparacao {
  nome: string;
  a: number | null;
  b: number | null;
  /** Como mostrar o valor */
  formato: 'numero' | 'pct' | 'ouro' | 'tempo';
  /** b − a (null quando falta um dos dois) */
  diferenca: number | null;
  pct: number | null;
}

export function comparar(a: FotoDia, b: FotoDia): LinhaComparacao[] {
  const linha = (nome: string, va: number | null, vb: number | null, formato: LinhaComparacao['formato'] = 'numero'): LinhaComparacao => ({
    nome,
    a: va,
    b: vb,
    formato,
    diferenca: va !== null && vb !== null ? vb - va : null,
    pct: va !== null && vb !== null && va !== 0 ? ((vb - va) / Math.abs(va)) * 100 : null,
  });
  const fa = a.ficha;
  const fb = b.ficha;
  return [
    linha('Nível', a.nivel, b.nivel),
    linha('Evolução até o 60', evolucaoDaFoto(a).pct, evolucaoDaFoto(b).pct, 'pct'),
    linha('Nota de força', notaForca(fa), notaForca(fb)),
    linha('Intelecto', fa?.intelecto ?? null, fb?.intelecto ?? null),
    linha('Espírito', fa?.espirito ?? null, fb?.espirito ?? null),
    linha('Vigor', fa?.vigor ?? null, fb?.vigor ?? null),
    linha('Armadura', fa?.armadura ?? null, fb?.armadura ?? null),
    linha('Vida', fa?.vida ?? null, fb?.vida ?? null),
    linha('Mana', fa?.mana ?? null, fb?.mana ?? null),
    linha('Dano mágico', fa?.danoMagico ?? null, fb?.danoMagico ?? null),
    linha('Cura', fa?.cura ?? null, fb?.cura ?? null),
    linha('Crítico com magia', fa?.critico ?? null, fb?.critico ?? null, 'pct'),
    linha('Quests do mapa feitas', a.quests.length, b.quests.length),
    linha('Ouro', a.dinheiroCobre, b.dinheiroCobre, 'ouro'),
    linha('Tempo jogado', a.tempoJogadoMin, b.tempoJogadoMin, 'tempo'),
  ];
}

export function formatarMinutos(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
