// Testes do "app do amigo" (sem jogo e sem internet): o personagem padrão vira o do jogo,
// o Coach de Sacerdote some em outra classe e a leitura da versão nova do GitHub.
import { carregarDadosJogo } from '../server/dados';
import { definirQuestAtualInicial, estadoInicial } from '../server/armazenamento';
import { adotarPersonagemDoJogo, perfilDoJogo } from '../server/jogo';
import { calcularAlertas, magiasDaClasse, magiasPendentes, proximosPassosBuild } from '../src/logica/coach';
import { ehSacerdote, questServe, resumoRecompensa } from '../src/logica/quests';
import { questVisivel } from '../src/logica/layoutMapa';
import { lerLancamento, versaoMaior } from '../electron/atualizacao';
import { analisarEquipamento, notaPeca } from '../src/logica/equipamento';
import { listaDeCompras } from '../src/logica/compras';
import type { PecaEquipada } from '../shared/types';

const falhas: string[] = [];
const ok = (cond: unknown, msg: string) => {
  console.log(`  ${cond ? '✅' : '❌'} ${msg}`);
  if (!cond) falhas.push(msg);
};

const dados = carregarDadosJogo();
const agora = new Date().toISOString();
definirQuestAtualInicial('q413'); // como o servidor faz ao abrir (Cerveja Tremeluz)

console.log('\nPersonagem do jogo (app recém-instalado):');
{
  const p = Object.values(estadoInicial().personagens)[0]!;
  const sementes = Object.keys(p.quests).length;
  const trocou = adotarPersonagemDoJogo(p, { nome: 'Maanta', classe: 'WARLOCK', raca: 'Human', faccao: 'Alliance' }, agora);
  ok(trocou, 'app nunca ligado ao jogo passa a ser do personagem do jogo');
  ok(p.nome === 'Maanta' && p.classe === 'Bruxo' && p.raca === 'Humano' && p.base === 'Ventobravo' && p.faccao === 'Aliança', 'nome, classe, raça, cidade e facção em PT-BR');
  ok(sementes > 0 && Object.keys(p.quests).length === 0, 'tira a quest "em andamento" do perfil padrão');
  ok(p.historico.some((h) => h.texto.includes('Maanta')), 'anota a troca no histórico');
}
{
  const p = Object.values(estadoInicial().personagens)[0]!;
  p.jogo = { nomeNoJogo: 'Rafon' } as never; // já sincronizou antes com o próprio personagem (o app do Rafa)
  const trocou = adotarPersonagemDoJogo(p, { nome: 'Maanta', classe: 'WARLOCK', raca: 'Human' }, agora);
  ok(!trocou && p.nome === 'Rafon Bruxo' && p.classe === 'Sacerdote', 'app que já sincronizou nunca troca de personagem');
}
{
  const p = Object.values(estadoInicial().personagens)[0]!;
  p.jogo = { nomeNoJogo: 'Maanta' } as never; // app 0.8.12 do amigo: sincronizou com o Bruxo dele, mas o nome ficou "Rafon Bruxo"
  const trocou = adotarPersonagemDoJogo(p, { nome: 'Maanta', classe: 'WARLOCK', raca: 'Human' }, agora);
  ok(trocou && p.nome === 'Maanta' && p.classe === 'Bruxo', 'app que sincronizou com outro personagem sem trocar o nome: troca agora');
}
{
  const p = Object.values(estadoInicial().personagens)[0]!;
  ok(!adotarPersonagemDoJogo(p, { nome: 'Rafon Bruxo', classe: 'PRIEST', raca: 'Gnome' }, agora), 'mesmo nome: nada muda');
  ok(!adotarPersonagemDoJogo(p, {}, agora), 'sem nome no jogo: nada muda');
  ok(!adotarPersonagemDoJogo(p, { nome: 'Rafon', classe: 'PRIEST', raca: 'Gnome' }, agora) && p.nome === 'Rafon Bruxo', 'nome do jogo "Rafon" é o mesmo "Rafon Bruxo": nada muda');
}

console.log('\nVários personagens (app 0.8.23):');
{
  // O caso real: o Rafon Bruxo (Sacerdote Gnomo) e o Rafon Bugslayer (Caçador Celonato) se chamam "Rafon" no jogo
  const estado = estadoInicial();
  const bruxo = estado.personagens['rafon-bruxo']!;
  bruxo.nivel = 34;
  bruxo.jogo = { nomeNoJogo: 'Rafon' } as never;
  const cacador = { nome: 'Rafon', guid: 'Player-1-B', classe: 'HUNTER', raca: 'Skyborne', faccao: 'Alliance', nivel: 1 };
  const r1 = perfilDoJogo(estado, cacador, agora);
  ok(r1.novo && r1.p.id !== 'rafon-bruxo', 'outro personagem com o mesmo nome ganha perfil novo');
  ok(r1.p.classe === 'Caçador' && r1.p.raca === 'Celonato Moldavento' && r1.p.nome === 'Rafon (Caçador)' && r1.p.idJogo === 'Player-1-B', 'perfil novo com classe e raça em PT-BR e o código do jogo');
  ok(bruxo.nivel === 34 && bruxo.classe === 'Sacerdote' && bruxo.nome === 'Rafon Bruxo', 'o Rafon Bruxo não é tocado');
  const r2 = perfilDoJogo(estado, { nome: 'Rafon', guid: 'Player-1-A', classe: 'PRIEST', raca: 'Gnome' }, agora);
  ok(r2.p === bruxo && !r2.novo, 'o Sacerdote "Rafon" continua indo para o Rafon Bruxo');
  bruxo.idJogo = 'Player-1-A';
  ok(perfilDoJogo(estado, cacador, agora).p === r1.p && Object.keys(estado.personagens).length === 2, 'o Caçador volta sempre para o próprio perfil');
  r1.p.jogo = { nomeNoJogo: 'Rafon' } as never; // a sincronização que criou o perfil já grava o que leu
  ok(perfilDoJogo(estado, { nome: 'Rafon', classe: 'HUNTER', raca: 'Skyborne' }, agora).p === r1.p, 'addon antigo (sem código): acha pelo nome, classe e raça');
  r1.p.nome = 'Rafon Bugslayer';
  ok(perfilDoJogo(estado, { nome: 'Rafon', guid: 'Player-1-B', classe: 'HUNTER', raca: 'Skyborne' }, agora).p === r1.p, 'renomear o perfil no app não perde a ligação');
}
{
  const estado = estadoInicial();
  const unico = estado.personagens['rafon-bruxo']!;
  unico.nome = 'Meu Bruxo';
  unico.classe = 'Bruxo';
  unico.jogo = { nomeNoJogo: 'Maanta' } as never;
  unico.idJogo = 'Player-2-A';
  const r = perfilDoJogo(estado, { nome: 'Zeca', guid: 'Player-2-B', classe: 'MAGE', raca: 'Human' }, agora);
  ok(r.novo && unico.nome === 'Meu Bruxo' && unico.classe === 'Bruxo', 'perfil que já leu o jogo nunca é trocado por outro personagem');
}
{
  const estado = estadoInicial();
  const r = perfilDoJogo(estado, { nome: 'Maanta', guid: 'Player-3-A', classe: 'WARLOCK', raca: 'Human' }, agora);
  ok(!r.novo && r.adotou && r.p.nome === 'Maanta' && Object.keys(estado.personagens).length === 1, 'app recém-instalado: o perfil padrão vira o personagem do jogo');
}

console.log('\nCoach por classe:');
{
  const sac = Object.values(estadoInicial().personagens)[0]!;
  sac.nivel = 20;
  const bruxo = structuredClone(sac);
  bruxo.classe = 'Bruxo';
  ok(ehSacerdote(sac) && !ehSacerdote(bruxo), 'reconhece Sacerdote e outra classe');
  ok(magiasPendentes(dados, sac).length > 0, 'Sacerdote nível 20 tem magias no treinador');
  const doBruxo = magiasPendentes(dados, bruxo);
  const idsSac = new Set(dados.coach!.magias.magias.map((m) => m.spellId));
  ok(doBruxo.length > 0 && doBruxo.every((m) => !idsSac.has(m.spellId)), 'Bruxo recebe as magias do treinador de Bruxo, nunca as de Sacerdote');
  ok(doBruxo.some((m) => m.nomePt === 'Corrupção') && doBruxo.every((m) => m.nivel <= 20 && !m.naoTreinador), 'só magias de treinador até o nível dele');
  ok(magiasDaClasse(dados, { ...bruxo, classe: 'Mago' }) === null, 'classe sem dados (Mago): sem Treinador no Coach');
  ok(proximosPassosBuild(dados, bruxo, 3).length === 0, 'Bruxo não recebe a build de Sacerdote');
  const alertas = calcularAlertas(dados, bruxo);
  const treinador = alertas.find((a) => a.id === 'treinador');
  ok(treinador && treinador.texto.includes('Ventobravo') && !treinador.texto.includes('Cura'), 'alerta de treinador com magias e cidades de Bruxo');
  {
    const conhece = structuredClone(bruxo);
    conhece.coach.magiasConhecidas = doBruxo.map((m) => m.spellId!).filter(Boolean);
    ok(magiasPendentes(dados, conhece).length === 0, 'com o livro de magias do jogo: nada pendente se já aprendeu tudo');
  }
  ok(!alertas.some((a) => a.id === 'dica:tecido' || a.id === 'dica:combo-sombra'), 'sem dicas só de Sacerdote');
  const talento = alertas.find((a) => a.id === 'talento');
  ok(!talento || (!talento.texto.includes('Varinha + Defesa') && !talento.acoes.some((x) => x.ancora === 'talentos')), 'alerta de talento sem a build de Sacerdote');
  const deClasse = dados.quests.filter((q) => q.classe === 'sacerdote');
  ok(deClasse.length > 0 && deClasse.every((q) => questServe(q, sac) && !questServe(q, bruxo)), 'quests de Sacerdote somem para o Bruxo');
  const deBruxo = dados.quests.filter((q) => q.classe === 'bruxo');
  ok(deBruxo.length >= 15 && deBruxo.every((q) => !questServe(q, sac)), 'missões de Bruxo não aparecem no Sacerdote');
  const gnomo = { ...bruxo, raca: 'Gnomo' };
  const humano = { ...bruxo, raca: 'Humano' };
  ok(questServe(dados.quests.find((q) => q.id === 'q1599')!, gnomo) && !questServe(dados.quests.find((q) => q.id === 'q1599')!, humano), 'Diabrete do gnomo só no gnomo');
  ok(questServe(dados.quests.find((q) => q.id === 'q1598')!, humano) && !questServe(dados.quests.find((q) => q.id === 'q1598')!, gnomo), 'Diabrete do humano só no humano');
  ok(['q1689', 'q1739', 'q1795'].every((id) => questServe(dados.quests.find((q) => q.id === id)!, gnomo)), 'Emissário, Súcubo e Caçador Vil para qualquer raça');
  const filtroClasse = { meuNivel: false, importantes: false, equipamento: false, sacerdote: true, mostrarConcluidas: true };
  const vistas = dados.quests.filter((q) => questVisivel(q, gnomo, filtroClasse, new Map()));
  ok(vistas.length > 0 && vistas.every((q) => q.classe === 'bruxo'), 'filtro "Da minha classe" no Bruxo mostra só missões de Bruxo');
  const comItem = dados.quests.find((q) => q.recompensas.itens.some((i) => i.bomParaSacerdote));
  ok(comItem && resumoRecompensa(comItem, true)?.bom === true && resumoRecompensa(comItem, false)?.bom === false, 'recompensa "boa para Sacerdote" fica neutra em outra classe');
}

console.log('\nVersão nova no GitHub:');
{
  ok(versaoMaior('0.8.13', '0.8.12') && versaoMaior('0.9.0', '0.8.99') && versaoMaior('0.8.10', '0.8.9'), 'compara número a número');
  ok(!versaoMaior('0.8.12', '0.8.12') && !versaoMaior('0.8.11', '0.8.12'), 'igual ou menor não é nova');
  const hash = 'a'.repeat(64);
  const asset = {
    name: 'Rafon-Companion-Instalador-0.8.13.exe',
    browser_download_url: 'https://github.com/r4f0n/rafon-companion/releases/download/v0.8.13/Rafon-Companion-Instalador-0.8.13.exe',
    digest: `sha256:${hash}`,
    size: 123,
  };
  const l = lerLancamento({ tag_name: 'v0.8.13', body: 'notas', assets: [asset] });
  ok(l?.versao === '0.8.13' && l.sha256 === hash, 'acha o instalador e o SHA-256');
  ok(!lerLancamento({ assets: [{ ...asset, digest: '' }] }), 'sem SHA-256: não atualiza');
  ok(!lerLancamento({ assets: [{ ...asset, browser_download_url: 'https://exemplo.com/x.exe' }] }), 'endereço fora do nosso GitHub: não atualiza');
  ok(!lerLancamento({ assets: [{ ...asset, name: 'virus.exe' }] }), 'nome de arquivo estranho: não atualiza');
  ok(!lerLancamento({ prerelease: true, assets: [asset] }), 'versão de teste (pre-release): não atualiza');
}

console.log('\nTela Equipamento (notas e análise):');
{
  const peca = (x: Partial<PecaEquipada>): PecaEquipada => ({ slot: 5, local: 'Peito', nome: 'Peça', qualidade: 1, nivelItem: 10, int: 0, esp: 0, vig: 0, armadura: 0, ...x });
  // mesma conta do RC.notaItem: nível 20 no nível 27 = 20/30*50 = 33,3; verde +20; Int 4 + Esp 2 = 6 * 1,5 = 9 → 62
  ok(notaPeca(peca({ nivelItem: 20, qualidade: 2, int: 4, esp: 2 }), 27, true) === 62, 'nota sem o addon novo segue a régua do bonequinho');
  ok(notaPeca(peca({ nivelItem: 20, qualidade: 2, int: 4, esp: 2 }), 27, false) === 53, 'outra classe: atributos não somam (igual ao addon)');
  ok(notaPeca(peca({ nota: 71 }), 27, true) === 71, 'nota pronta do addon vale mais que a conta do app');

  const p = Object.values(estadoInicial().personagens)[0]!;
  p.nivel = 27;
  p.jogo = {
    equipamento: [
      peca({ slot: 5, nome: 'Toga Boa', nivelItem: 28, qualidade: 3, int: 8, esp: 6, nota: 90, equip: 'INVTYPE_ROBE', classe: 4, subclasse: 1, durAtual: 10, durMax: 80 }),
      peca({ slot: 7, nome: 'Calça Velha', nivelItem: 8, qualidade: 1, nota: 15, equip: 'INVTYPE_LEGS', classe: 4, subclasse: 1 }),
      peca({ slot: 10, nome: 'Luvas de Couro', nivelItem: 25, qualidade: 2, nota: 60, equip: 'INVTYPE_HAND', classe: 4, subclasse: 2, atributos: { ITEM_MOD_AGILITY_SHORT: 3 } }),
      peca({ slot: 16, nome: 'Cajado', nivelItem: 26, qualidade: 2, nota: 70, equip: 'INVTYPE_2HWEAPON', classe: 2, subclasse: 10 }),
      peca({ slot: 11, nome: 'Anel', nivelItem: 24, qualidade: 2, nota: 66, equip: 'INVTYPE_FINGER', classe: 4, subclasse: 0 }),
    ],
  } as never;
  const a = analisarEquipamento(p)!;
  const s = (n: number) => a.slots.find((x) => x.slot === n)!;
  ok(!s(17).conta && !s(2).conta && !s(12).conta && s(11).conta && s(1).conta, 'mão secundária não conta com arma de 2 mãos; colar e anel vazio não contam; anel vestido conta');
  // contam: 1,3,5,6,7,8,9,10,15,16,18 (11 lugares, 17 fora) + anel 11 = 12 → (90+15+60+70+66)/12 = 25,08
  ok(a.geral === 25, `nota geral com os vazios valendo 0 (${a.geral})`);
  ok(a.trocarPrimeiro.length === 3 && a.trocarPrimeiro.every((x) => x.nota === 0), 'troque primeiro: os lugares vazios vêm antes');
  ok(a.dicas.some((d) => d.texto.startsWith('Lugares vazios') && d.texto.includes('Cabeça')), 'avisa os lugares vazios');
  ok(a.dicas.some((d) => d.texto.includes('Calça Velha') && d.texto.includes('nível 8')), 'avisa peça muito abaixo do nível');
  ok(a.dicas.some((d) => d.texto.includes('Luvas de Couro') && d.texto.includes('Agilidade')), 'avisa atributo que não ajuda quem usa magia');
  ok(a.dicas.some((d) => d.texto.includes('Luvas de Couro') && d.texto.includes('não é de tecido')), 'avisa armadura que não é tecido');
  ok(a.dicas.some((d) => d.nivel === 'ruim' && d.texto.includes('Toga Boa') && d.texto.includes('13%')), 'avisa durabilidade quase no fim');
  ok(a.totais.int === 8 && a.totais.pecas === 5 && !a.addonAntigo, 'soma os atributos e reconhece o addon novo');
  p.jogo = { equipamento: [peca({ nome: 'Toga Antiga' })] } as never;
  ok(analisarEquipamento(p)!.addonAntigo, 'addon antigo (sem tipo e nota) mostra o aviso');
  p.jogo = { equipamento: [peca({ slot: 16, nome: 'Cajado Medicinal da Cura' })] } as never;
  ok(!analisarEquipamento(p)!.slots.find((x) => x.slot === 17)!.conta, 'addon antigo: cajado conta como arma de 2 mãos');
}

console.log('\nTela Compras (consumíveis por menu do leilão):');
{
  ok(dados.consumiveis !== null && dados.consumiveis !== undefined, 'data/meta/consumiveis.json carregado');
  const c = dados.consumiveis!;
  const ids = c.abas.flatMap((a) => a.linhas.flatMap((l) => l.itens.map((i) => i.id)));
  ok(new Set(ids).size === ids.length, 'nenhum item repetido na lista');
  ok(
    c.abas.every((a) => a.linhas.every((l) => l.itens.every((i, n) => n === 0 || (i.primeirosSocorros ?? i.nivel) >= (l.itens[n - 1].primeirosSocorros ?? l.itens[n - 1].nivel)))),
    'versões em ordem, da mais fraca para a mais forte',
  );
  const p = Object.values(estadoInicial().personagens)[0]!;
  p.nivel = 29;
  p.classe = 'Sacerdote';
  p.jogo = {
    profissoes: [{ nome: 'Primeiros Socorros', nivel: 1, maximo: 75 }],
    bolsas: { itens: [{ id: 1708, nome: 'Néctar Doce', qtd: 17, venda: 50, qualidade: 1 }, { id: 1179, nome: 'Leite Gelado', qtd: 28, venda: 1, qualidade: 1 }] },
  } as never;
  const l = listaDeCompras(c, p);
  const linha = (id: string) => l.abas.flatMap((a) => a.linhas).find((x) => x.linha.id === id);
  const bebida = linha('bebida')!;
  ok(bebida.recomendado?.nome === 'Néctar Doce' && bebida.tenho === 17 && bebida.faltam === 3, 'nível 29: Néctar Doce, tem 17 e faltam 3');
  ok(bebida.antigos.some((a) => a.item.id === 1179 && a.qtd === 28), 'avisa a bebida mais fraca que ainda está na bolsa');
  ok(bebida.proximo?.nivel === 35, 'avisa a troca no nível 35');
  ok(linha('elixir-defesa')?.recomendado?.nome === 'Elixir de Defesa', 'Elixir de Defesa (nível 29) já liberado');
  ok(linha('bandagem')?.recomendado?.nome === 'Bandagem de Linho', 'Primeiros Socorros 1: Bandagem de Linho');
  ok(linha('elixir-clerigo') !== undefined && linha('elixir-espirito') !== undefined, 'Sacerdote vê Espírito e Clérigo');

  p.classe = 'Bruxo';
  const b = listaDeCompras(c, p);
  const linhasBruxo = b.abas.flatMap((a) => a.linhas.map((x) => x.linha.id));
  ok(!linhasBruxo.includes('elixir-clerigo') && !linhasBruxo.includes('elixir-espirito') && linhasBruxo.includes('pocao-mana'), 'Bruxo: sem Clérigo e Espírito, com poção de mana');
  p.classe = 'Guerreiro';
  const g = listaDeCompras(c, p).abas.flatMap((a) => a.linhas.map((x) => x.linha.id));
  ok(!g.includes('bebida') && !g.includes('pocao-mana') && g.includes('pocao-cura'), 'Guerreiro: sem bebida e poção de mana');
  p.jogo = {} as never;
  ok(!listaDeCompras(c, p).temBolsa, 'sem a bolsa do addon: avisa em vez de dizer que tem 0');
}

if (falhas.length) {
  console.log(`\n❌ ${falhas.length} falha(s)`);
  process.exit(1);
}
console.log('\n✅ App do amigo: tudo certo');
