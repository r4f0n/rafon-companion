// Testes do "app do amigo" (sem jogo e sem internet): o personagem padrão vira o do jogo,
// o Coach de Sacerdote some em outra classe e a leitura da versão nova do GitHub.
import { carregarDadosJogo } from '../server/dados';
import { definirQuestAtualInicial, estadoInicial } from '../server/armazenamento';
import { adotarPersonagemDoJogo } from '../server/jogo';
import { calcularAlertas, magiasPendentes, proximosPassosBuild } from '../src/logica/coach';
import { ehSacerdote, questServe, resumoRecompensa } from '../src/logica/quests';
import { lerLancamento, versaoMaior } from '../electron/atualizacao';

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

console.log('\nCoach por classe:');
{
  const sac = Object.values(estadoInicial().personagens)[0]!;
  sac.nivel = 20;
  const bruxo = structuredClone(sac);
  bruxo.classe = 'Bruxo';
  ok(ehSacerdote(sac) && !ehSacerdote(bruxo), 'reconhece Sacerdote e outra classe');
  ok(magiasPendentes(dados, sac).length > 0, 'Sacerdote nível 20 tem magias no treinador');
  ok(magiasPendentes(dados, bruxo).length === 0, 'Bruxo não recebe magias de Sacerdote');
  ok(proximosPassosBuild(dados, bruxo, 3).length === 0, 'Bruxo não recebe a build de Sacerdote');
  const alertas = calcularAlertas(dados, bruxo);
  ok(!alertas.some((a) => a.id === 'treinador'), 'sem alerta de treinador de Sacerdote');
  ok(!alertas.some((a) => a.id === 'dica:tecido' || a.id === 'dica:combo-sombra'), 'sem dicas só de Sacerdote');
  const talento = alertas.find((a) => a.id === 'talento');
  ok(!talento || (!talento.texto.includes('Varinha + Defesa') && !talento.acoes.some((x) => x.ancora === 'talentos')), 'alerta de talento sem a build de Sacerdote');
  const deClasse = dados.quests.filter((q) => q.classe === 'sacerdote');
  ok(deClasse.length > 0 && deClasse.every((q) => questServe(q, sac) && !questServe(q, bruxo)), 'quests de Sacerdote somem para o Bruxo');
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

if (falhas.length) {
  console.log(`\n❌ ${falhas.length} falha(s)`);
  process.exit(1);
}
console.log('\n✅ App do amigo: tudo certo');
