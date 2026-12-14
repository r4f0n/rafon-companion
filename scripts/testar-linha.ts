// Testes da Linha do Tempo (sem jogo e sem tocar no progresso real): migração v2 → v3,
// fotos do dia, acontecimentos sem duplicar, cartões, nota de força, evolução e comparação.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { FotoDia } from '../shared/types';
import { carregarDadosJogo } from '../server/dados';
import { migrar } from '../server/armazenamento';
import { guardarFoto, importarCopiasAntigas, juntarEventos, juntarSessoes, linhaVazia } from '../server/linhaDoTempo';
import { agrupar, comparar, evolucaoDaFoto, montarDias, notaForca, variacaoNota } from '../src/logica/linhaDoTempo';

const falhas: string[] = [];
const ok = (cond: unknown, msg: string) => {
  console.log(`  ${cond ? '✅' : '❌'} ${msg}`);
  if (!cond) falhas.push(msg);
};

const dados = carregarDadosJogo();
const ficha = (int: number, esp: number, vig: number, arm: number, dano: number | null = 0) => ({
  forca: 10, agilidade: 10, vigor: vig, intelecto: int, espirito: esp, armadura: arm, vida: null, mana: 500, danoMagico: dano, cura: 0, critico: 1.5,
});
const foto = (dia: string, hora: string, extra: Partial<FotoDia> = {}): FotoDia => ({
  dia, em: `${dia}T${hora}`, origem: 'jogo', nivel: 12, xp: 0, xpMax: 10000, dinheiroCobre: 1000, tempoJogadoMin: 600, zona: 'Loch Modan',
  quests: ['q413'], totalConcluidas: 30, magias: [589], talentosGastos: 2, equipamento: [], reputacoes: [], mortesTotal: 1, ficha: null, ...extra,
});

console.log('\nMigração v2 → v3 (nunca perder progresso):');
const v2 = {
  versao: 2,
  personagemAtivo: 'rafon-bruxo',
  personagens: {
    'rafon-bruxo': {
      id: 'rafon-bruxo', nome: 'Rafon Bruxo', raca: 'Gnomo', classe: 'Sacerdote', faccao: 'Aliança', base: 'Altaforja', nivel: 14, xpAtual: 50,
      quests: { q413: { status: 'concluida', atualizadoEm: '2026-11-29T10:00:00Z' } }, historico: [{ quando: '2026-11-29T10:00:00Z', tipo: 'nota', texto: 'oi' }],
      criadoEm: '2026-11-29T00:00:00Z', coach: { nivelTreinado: 0, talentosGastos: 4, pedraRegresso: null, pontosDeVoo: [], feitos: {}, pausadoAte: null },
      diario: [{ id: 'n1', quando: '2026-11-29T10:00:00Z', texto: 'nota', tipo: 'nota' }], tempoJogadoMin: 900,
      jogo: { fotoEm: '2026-12-01T03:46:08Z', dinheiroCobre: 851, sessoes: [{ inicio: '2026-11-30T20:00:00Z', fim: '2026-11-30T22:00:00Z', xp: 900, quests: 2, mortes: 1, nivelIni: 12, nivelFim: 13, zona: 'Loch Modan' }] },
    },
  },
};
const e3 = migrar(JSON.parse(JSON.stringify(v2)));
const p3 = e3.personagens['rafon-bruxo'];
ok(e3.versao === 4, 'arquivo vai para a versão mais nova (4: vários personagens)');
ok(p3.nivel === 14 && p3.xpAtual === 50 && p3.quests.q413?.status === 'concluida' && p3.diario.length === 1 && p3.historico.length === 1, 'nível, XP, quests, diário e histórico intactos');
ok(Object.keys(p3.linhaDoTempo.fotos).length === 1 && p3.linhaDoTempo.sessoes.length === 1, 'linha do tempo começa com a foto de agora e as sessões já lidas');

console.log('\nCópias de segurança antigas:');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rafon-linha-'));
try {
  const velho = JSON.parse(JSON.stringify(v2));
  velho.personagens['rafon-bruxo'].nivel = 11;
  velho.personagens['rafon-bruxo'].jogo.fotoEm = '2026-11-29T15:00:00Z';
  fs.writeFileSync(path.join(tmp, 'progresso-2026-11-30.json'), '﻿' + JSON.stringify(velho));
  fs.writeFileSync(path.join(tmp, 'progresso-2026-11-31.json'), '{ quebrado');
  importarCopiasAntigas(e3.personagens, tmp);
  const dias = Object.keys(p3.linhaDoTempo.fotos).sort();
  ok(dias.length === 2 && p3.linhaDoTempo.fotos[dias[0]].nivel === 11 && p3.linhaDoTempo.fotos[dias[0]].origem === 'copia', 'cópia antiga vira a foto do dia dela (arquivo quebrado é ignorado)');
  const antes = JSON.stringify(p3.linhaDoTempo.fotos);
  importarCopiasAntigas(e3.personagens, tmp);
  ok(JSON.stringify(p3.linhaDoTempo.fotos) === antes && !!p3.linhaDoTempo.copiasImportadasEm, 'roda uma vez só');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('\nFotos, sessões e acontecimentos:');
const lt = linhaVazia();
guardarFoto(lt, foto('2026-12-01', '10:00:00Z', { nivel: 12 }));
guardarFoto(lt, foto('2026-12-01', '18:00:00Z', { nivel: 13 }));
guardarFoto(lt, foto('2026-12-01', '12:00:00Z', { nivel: 99 }));
ok(lt.fotos['2026-12-01'].nivel === 13, 'a foto mais nova do dia vence (uma antiga não volta por cima)');
juntarSessoes(lt, [{ inicio: 'a', fim: '2026-12-01T10:00:00Z', xp: 1, quests: 0, mortes: 0, nivelIni: 12, nivelFim: 12, zona: '' }]);
juntarSessoes(lt, [{ inicio: 'a', fim: '2026-12-01T11:00:00Z', xp: 5, quests: 0, mortes: 0, nivelIni: 12, nivelFim: 12, zona: '' }]);
ok(lt.sessoes.length === 1 && lt.sessoes[0].xp === 5, 'a mesma sessão não duplica (a versão mais nova vence)');
const brutos = [
  { t: 'quest', em: 1796100000, id: 416, xp: 875, nv: 12 },
  { t: 'peca', em: 1796100100, s: 15, de: 'Capa Simples', para: 'Capa Rígida da Coruja', q: 2 },
  { t: 'nivel', em: 1796100200, v: 13 },
  { t: 'inventado', em: 1796100300 },
];
const n1 = juntarEventos(lt, brutos);
const n2 = juntarEventos(lt, brutos);
ok(n1 === 3 && n2 === 0 && lt.eventos.length === 3, 'acontecimentos entram uma vez só (tipo desconhecido é ignorado)');

console.log('\nNota de força e evolução:');
ok(notaForca(ficha(40, 30, 20, 100, 5)) === 89, 'nota = Int + Esp + Dano + 0,6 Vig + 0,02 Armadura (40+30+5+12+2 = 89)');
ok(notaForca(ficha(40, 30, 20, 100, null)) === 84 && notaForca(null) === null, 'sem dano mágico conta 0; sem ficha = sem nota');
ok(Math.abs(evolucaoDaFoto({ nivel: 14, xp: 5000, xpMax: 10000 }).pct - (13.5 / 59) * 100) < 1e-9, 'evolução = (nível − 1 + parte do nível) ÷ 59');
ok(evolucaoDaFoto({ nivel: 12, xp: 5000, xpMax: null }).aproximado === true && evolucaoDaFoto({ nivel: 60, xp: 0, xpMax: null }).pct === 100, 'sem XP máx. fica aproximado; nível 60 = 100%');

console.log('\nCartões do dia, agrupamento e comparação:');
const lt2 = linhaVazia();
guardarFoto(lt2, foto('2026-11-20', '15:00:00Z', { nivel: 10, ficha: ficha(30, 30, 20, 100) }));
guardarFoto(
  lt2,
  foto('2026-11-28', '15:00:00Z', {
    nivel: 12,
    xp: 5000,
    quests: ['q413', 'q416'],
    dinheiroCobre: 3000,
    ficha: ficha(33, 31, 22, 110),
    equipamento: [{ slot: 15, local: 'Costas', nome: 'Capa Rígida da Coruja', qualidade: 2, nivelItem: 12, int: 2, esp: 2, vig: 0, armadura: 6 }],
  }),
);
lt2.fotos['2026-11-20'].equipamento = [{ slot: 15, local: 'Costas', nome: 'Capa Simples', qualidade: 1, nivelItem: 5, int: 0, esp: 0, vig: 0, armadura: 4 }];
const dias = montarDias(lt2, dados);
const d2 = dias[1];
ok(dias[0].comeco && dias[0].quests.length === 0, '1º dia = começo do acompanhamento (não lista o passado como se fosse do dia)');
ok(d2.quests.length === 1 && d2.quests[0].id === 'q416' && d2.quests[0].nome !== 'q416', `quest entregue com o nome em PT-BR (${d2.quests[0]?.nome})`);
ok(d2.pecas.length === 1 && d2.pecas[0].de === 'Capa Simples' && d2.pecas[0].ganho === '+2 Int, +2 Esp, +2 Armadura', `peça trocada com o ganho (${d2.pecas[0]?.ganho})`);
ok(d2.ouro === 2000 && d2.marcos.some((m) => m.texto.includes('nível 12') || m.texto.includes('2 níveis')), 'ouro do dia e marco de nível');
const meses = agrupar(dias, 'mes');
ok(meses.length === 1 && meses[0].resumo.nivelIni === 10 && meses[0].resumo.nivelFim === 12 && meses[0].resumo.quests === 1, 'resumo do mês: nível 10 → 12, 1 quest');
const vn = variacaoNota(lt2);
ok(vn !== null && vn.semana && Math.abs(vn.pct - ((79.4 - 74) / 74) * 100) < 0.01, `variação da nota desde a semana passada (${vn?.pct.toFixed(1)}%)`);
const cmp = comparar(lt2.fotos['2026-11-20'], lt2.fotos['2026-11-28']);
const int = cmp.find((l) => l.nome === 'Intelecto')!;
ok(int.a === 30 && int.b === 33 && int.diferenca === 3 && Math.abs(int.pct! - 10) < 1e-9, 'comparar: Intelecto 30 → 33 (+10%)');
ok(cmp.find((l) => l.nome === 'Vida')!.pct === null, 'comparar: dado não lido fica sem % (⚠️ na tela)');

if (falhas.length) {
  console.log(`\n❌ ${falhas.length} falha(s)`);
  process.exit(1);
}
console.log('\n✅ Linha do Tempo OK');
