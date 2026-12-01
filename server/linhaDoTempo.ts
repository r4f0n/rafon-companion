// Linha do Tempo: guarda uma foto por dia, as sessões e os acontecimentos do addon.
// Só registra o que foi lido de verdade (jogo, cópias de segurança ou o próprio app).
// Mudanças no meio do dia: a foto do dia é trocada pela mais nova e os acontecimentos
// entram com uma chave única, então ler o mesmo arquivo várias vezes não duplica nada.
import fs from 'node:fs';
import path from 'node:path';
import type { EventoLinha, FichaJogo, FotoDia, LinhaDoTempo, Personagem, SessaoJogo } from '../shared/types';
import { diaLocal } from '../shared/dias';

export function linhaVazia(): LinhaDoTempo {
  return { fotos: {}, eventos: [], sessoes: [] };
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Foto do personagem como ele está agora (p pode vir de uma cópia antiga, então tudo é conferido) */
export function fotoDoPersonagem(p: Partial<Personagem>, origem: FotoDia['origem']): FotoDia | null {
  const j = p.jogo;
  const em = j?.fotoEm ?? p.historico?.at(-1)?.quando ?? p.criadoEm;
  if (!em || !Number.isInteger(p.nivel)) return null;
  const quests = Object.entries(p.quests ?? {})
    .filter(([, q]) => q?.status === 'concluida')
    .map(([id]) => id)
    .sort();
  return {
    dia: diaLocal(new Date(em)),
    em,
    origem,
    nivel: p.nivel!,
    xp: num(p.xpAtual) ?? 0,
    xpMax: num(j?.xpMax),
    dinheiroCobre: j ? num(j.dinheiroCobre) : null,
    tempoJogadoMin: p.tempoJogadoMin ? p.tempoJogadoMin : null,
    zona: j?.zona || null,
    quests,
    totalConcluidas: j ? num(j.totalConcluidas) : null,
    magias: j?.magias?.length ? [...j.magias] : (p.coach?.magiasConhecidas ?? null),
    talentosGastos: j ? num(p.coach?.talentosGastos) : null,
    equipamento: j?.equipamento ? j.equipamento.map((e) => ({ ...e })) : null,
    reputacoes: j?.reputacoes ? j.reputacoes.map((r) => ({ nome: r.nome, nivel: r.nivel, valor: r.valor })) : null,
    mortesTotal: j ? num(j.mortesTotal) : null,
    ficha: j?.ficha ? { ...j.ficha } : null,
  };
}

/** Guarda a foto se ela for a mais nova daquele dia */
export function guardarFoto(lt: LinhaDoTempo, foto: FotoDia | null): boolean {
  if (!foto) return false;
  const atual = lt.fotos[foto.dia];
  if (atual && atual.em > foto.em) return false;
  if (atual && atual.em === foto.em && atual.origem === 'jogo') return false;
  lt.fotos[foto.dia] = foto;
  return true;
}

/** Junta sessões novas às já guardadas (a mesma sessão cresce: a versão mais nova vence) */
export function juntarSessoes(lt: LinhaDoTempo, sessoes: SessaoJogo[] | undefined) {
  if (!sessoes?.length) return;
  const porInicio = new Map(lt.sessoes.map((s) => [s.inicio, s]));
  for (const s of sessoes) {
    const antes = porInicio.get(s.inicio);
    if (!antes || s.fim >= antes.fim) porInicio.set(s.inicio, { ...s });
  }
  lt.sessoes = [...porInicio.values()].sort((a, b) => a.inicio.localeCompare(b.inicio));
}

const TIPOS: EventoLinha['tipo'][] = ['nivel', 'quest', 'peca', 'morte', 'zona'];
const texto = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

/** Converte os acontecimentos do addon ({t, em, ...}) e junta sem duplicar */
export function juntarEventos(lt: LinhaDoTempo, brutos: Record<string, unknown>[]): number {
  const chaves = new Set(lt.eventos.map((e) => e.chave));
  let novos = 0;
  for (const b of brutos) {
    const tipo = b.t as EventoLinha['tipo'];
    const em = num(b.em);
    if (!TIPOS.includes(tipo) || !em) continue;
    const ref = b.id ?? b.s ?? b.z ?? b.v ?? '';
    const chave = `${tipo}|${em}|${String(ref)}`;
    if (chaves.has(chave)) continue;
    const e: EventoLinha = { chave, quando: new Date(em * 1000).toISOString(), tipo };
    if (num(b.nv) !== null) e.nivel = num(b.nv)!;
    if (tipo === 'nivel' && num(b.v) !== null) e.nivel = num(b.v)!;
    if (num(b.id) !== null) e.questId = num(b.id)!;
    if (num(b.xp) !== null) e.xp = num(b.xp)!;
    if (num(b.din) !== null) e.dinheiro = num(b.din)!;
    if (num(b.s) !== null) e.slot = num(b.s)!;
    if (tipo === 'peca') {
      e.de = texto(b.de);
      e.para = texto(b.para);
      if (num(b.q) !== null) e.qualidade = num(b.q)!;
    }
    if (texto(b.z)) e.zona = texto(b.z)!;
    lt.eventos.push(e);
    chaves.add(chave);
    novos++;
  }
  if (novos) lt.eventos.sort((a, b) => a.quando.localeCompare(b.quando));
  return novos;
}

/** Ficha do addon: só números de verdade; o resto fica null */
export function lerFicha(bruto: unknown): FichaJogo | undefined {
  if (!bruto || typeof bruto !== 'object') return undefined;
  const f = bruto as Record<string, unknown>;
  const ficha: FichaJogo = {
    forca: num(f.forca),
    agilidade: num(f.agilidade),
    vigor: num(f.vigor),
    intelecto: num(f.intelecto),
    espirito: num(f.espirito),
    armadura: num(f.armadura),
    vida: num(f.vida),
    mana: num(f.mana),
    danoMagico: num(f.danoMagico),
    cura: num(f.cura),
    critico: num(f.critico),
  };
  return Object.values(ficha).some((v) => v !== null) ? ficha : undefined;
}

/**
 * Aproveita as cópias de segurança antigas (backups/progresso-AAAA-MM-DD.json) como fotos de dias passados.
 * Roda uma vez por personagem. Não muda nada além da linha do tempo.
 */
export function importarCopiasAntigas(personagens: Record<string, Personagem>, pastaBackups: string): boolean {
  const faltam = Object.values(personagens).filter((p) => !p.linhaDoTempo.copiasImportadasEm);
  if (!faltam.length) return false;
  let arquivos: string[];
  try {
    arquivos = fs.readdirSync(pastaBackups).filter((n) => /^progresso-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort();
  } catch {
    arquivos = [];
  }
  for (const nome of arquivos) {
    let antigo: { personagens?: Record<string, Partial<Personagem>> };
    try {
      antigo = JSON.parse(fs.readFileSync(path.join(pastaBackups, nome), 'utf8').replace(/^\uFEFF/, ''));
    } catch {
      continue; // cópia ilegível: só ignora
    }
    for (const p of faltam) {
      const velho = antigo.personagens?.[p.id];
      if (!velho) continue;
      guardarFoto(p.linhaDoTempo, fotoDoPersonagem(velho, 'copia'));
      juntarSessoes(p.linhaDoTempo, velho.jogo?.sessoes);
    }
  }
  const agora = new Date().toISOString();
  for (const p of faltam) p.linhaDoTempo.copiasImportadasEm = agora;
  return true;
}
