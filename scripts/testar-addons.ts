// Testes do gerenciador de addons (aba Addons) com uma pasta de WoW de mentira.
// Não toca no jogo de verdade: tudo acontece numa pasta temporária.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { acaoNoAddon, acharAddonsNoZip, familiaDaInterface, instalarZip, jogoAberto, lerToc, nomeSeguro, statusAddons } from '../server/addons';

const falhas: string[] = [];
const ok = (cond: unknown, msg: string) => {
  console.log(`  ${cond ? '✅' : '❌'} ${msg}`);
  if (!cond) falhas.push(msg);
};
const lanca = (fn: () => unknown, trecho: string, msg: string) => {
  try {
    fn();
    ok(false, `${msg} (não deu erro)`);
  } catch (e) {
    ok((e as Error).message.includes(trecho), `${msg} → "${(e as Error).message}"`);
  }
};
const zip = (arquivos: Record<string, string>) => Buffer.from(zipSync(Object.fromEntries(Object.entries(arquivos).map(([k, v]) => [k, strToU8(v)]))));
const contarArquivos = (dir: string): number =>
  fs.readdirSync(dir, { withFileTypes: true }).reduce((n, d) => n + (d.isDirectory() ? contarArquivos(path.join(dir, d.name)) : 1), 0);

const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'rafon-teste-addons-'));
const wow = path.join(raiz, '_forever_');
const addons = path.join(wow, 'Interface', 'AddOns');
const CLIENTE = { tocJogo: 16001, versaoJogo: '1.60.1' };

async function main() {
  fs.mkdirSync(addons, { recursive: true });
  fs.writeFileSync(path.join(wow, 'Wow.exe'), 'de mentira');
  fs.mkdirSync(path.join(addons, 'RafonCompanion'));
  fs.writeFileSync(path.join(addons, 'RafonCompanion', 'RafonCompanion.toc'), '## Interface: 16001\n## Title: Rafon Companion\n## Version: 1.33.1\n');
  fs.mkdirSync(path.join(addons, 'Velho'));
  fs.writeFileSync(path.join(addons, 'Velho', 'Velho.toc'), '﻿## Interface: 11200\n## Title: |cff33ff99Velho|r Addon\n## Version: @project-version@\n');
  fs.mkdirSync(path.join(addons, 'SemToc'));
  fs.writeFileSync(path.join(addons, 'SemToc', 'outro.toc'), '## Interface: 16001\n');

  console.log('\nLeitura de .toc e versão do cliente:');
  const campos = lerToc('﻿## Interface: 11507, 16001\r\n## Title: Teste\r\n');
  ok(campos.Interface === '11507, 16001' && campos.Title === 'Teste', 'lê .toc com BOM e fim de linha do Windows');
  ok(familiaDaInterface(16001) === 'Classic (família 1.x)', 'Interface 16001 = família Classic');
  ok(familiaDaInterface(30300)?.startsWith('Wrath'), 'Interface 30300 = Wrath');

  let st = await statusAddons(wow, CLIENTE);
  ok(st.cliente.interface === 16001 && st.cliente.versao === '1.60.1' && st.cliente.fonte === 'addon', 'cliente vem do que o addon anotou (16001, 1.60.1)');
  const semAddon = await statusAddons(wow, null);
  ok(semAddon.cliente.interface === 16001 && semAddon.cliente.fonte === 'toc', 'sem anotação: usa o .toc do RafonCompanion');
  ok(st.ativos.length === 3, `lista 3 pastas (achou ${st.ativos.length})`);
  const velho = st.ativos.find((a) => a.pasta === 'Velho');
  ok(velho?.diferente && velho.titulo === 'Velho Addon' && velho.versao === null, 'addon de outra Interface fica amarelo, título sem códigos de cor');
  ok(st.ativos.find((a) => a.pasta === 'SemToc')?.semToc, 'pasta sem .toc com o mesmo nome é marcada');
  ok(st.ativos.find((a) => a.pasta === 'RafonCompanion')?.protegido, 'RafonCompanion aparece como protegido');
  ok(st.pastaAddons === addons, 'mostra a pasta AddOns');

  console.log('\nInstalar por .zip:');
  const v1 = zip({
    'Auctionator-main/Auctionator.toc': '## Interface: 11507\n## Title: Auctionator\n## Version: 1.0\n',
    'Auctionator-main/Auctionator_Mainline.toc': '## Interface: 110000\n',
    'Auctionator-main/Source/Main.lua': '-- v1',
    '__MACOSX/lixo': 'x',
  });
  let r = instalarZip(wow, v1);
  ok(r.length === 1 && r[0].pasta === 'Auctionator' && r[0].acao === 'instalado', 'zip com "Auctionator-main" vira a pasta "Auctionator"');
  ok(fs.readFileSync(path.join(addons, 'Auctionator', 'Source', 'Main.lua'), 'utf8') === '-- v1', 'arquivos dentro das subpastas foram copiados');
  ok(!fs.existsSync(path.join(addons, '__MACOSX')), 'lixo de Mac (__MACOSX) é ignorado');
  st = await statusAddons(wow, CLIENTE);
  const auc = st.ativos.find((a) => a.pasta === 'Auctionator');
  ok(auc && auc.tocs.length === 2 && auc.interfaces.join(',') === '11507,110000' && auc.diferente, 'lê os 2 .toc e marca a Interface diferente');

  // Addon com um .toc por versão do jogo (como o Questie e o Details): vale o do Forever
  r = instalarZip(
    wow,
    zip({
      'Questie/Questie.toc': '## Interface: 00000\n## Title: Questie|cFFFF0000 game client not supported|r\n',
      'Questie/Questie_Vanilla.toc': '## Interface: 11508, 11509\n## Title: Questie|cFF00FF00 v12.18.0|r\n',
      'Questie/Questie_Forever.toc': '## Interface: 16001\n## Title: Questie|cFF00FF00 v12.18.0|r\n',
      'Details/Details.toc': '## Interface: 120105\n## Title: Details! Damage Meter\n',
      'Details/Details_Camelot.toc': '## Interface: 16001\n## Title: Details! Damage Meter\n',
      'SoForever/SoForever-Forever.toc': '## Interface: 16001\n',
      'QuestieDB/QuestieDB_Forever.toc': '## Interface: 16001\n## Title: QuestieDB v1.1.11\n',
    }),
  );
  ok(r.map((x) => x.pasta).sort().join(',') === 'Details,Questie,QuestieDB,SoForever', 'zip com .toc "_Forever", "_Camelot" e "-Forever" instala com o nome certo da pasta');
  st = await statusAddons(wow, CLIENTE);
  const questie = st.ativos.find((a) => a.pasta === 'Questie');
  ok(questie?.titulo === 'Questie v12.18.0' && questie.interfaces.includes(16001) && !questie.diferente, 'Questie: usa o Questie_Forever.toc (não aparece "game client not supported")');
  const details = st.ativos.find((a) => a.pasta === 'Details');
  ok(details?.interfaces.includes(16001) && !details.diferente, 'Details: o Details_Camelot.toc conta como versão do Forever');
  ok(st.ativos.find((a) => a.pasta === 'QuestieDB')?.titulo === 'QuestieDB v1.1.11', 'zip "QuestieDB/QuestieDB_Forever.toc" instala na pasta "QuestieDB" (o Questie procura esse nome)');
  ok(acharAddonsNoZip(['QuestieDB-1.1.11/QuestieDB_Forever.toc'])[0]?.nome === 'QuestieDB', 'zip com pasta de nome diferente: a pasta leva o nome do .toc sem o "_Forever"');
  ok(acharAddonsNoZip(['QuestieDB_Forever/QuestieDB_Forever.toc'])[0]?.nome === 'QuestieDB_Forever', 'pasta que já bate com o .toc exato fica como está');

  const v2 = zip({ 'Auctionator/Auctionator.toc': '## Interface: 16001\n## Version: 2.0\n', 'Auctionator/Source/Main.lua': '-- v2' });
  r = instalarZip(wow, v2);
  ok(r[0].acao === 'atualizado' && !!r[0].backup, 'instalar de novo = atualizado, com backup');
  ok(fs.readFileSync(path.join(addons, 'Auctionator', 'Source', 'Main.lua'), 'utf8') === '-- v2', 'a versão nova está no lugar');
  ok(fs.readFileSync(path.join(r[0].backup!, 'Source', 'Main.lua'), 'utf8') === '-- v1', 'a versão antiga ficou em AddOns\\_backup');
  ok(path.dirname(r[0].backup!) === path.join(addons, '_backup'), 'o backup fica dentro de AddOns\\_backup');

  r = instalarZip(wow, zip({ 'Pack/AddonA/AddonA.toc': '## Interface: 16001\n', 'Pack/AddonB/AddonB.toc': '## Interface: 16001\n', 'Pack/LEIAME.txt': 'oi' }));
  ok(r.length === 2 && r.every((x) => x.acao === 'instalado') && fs.existsSync(path.join(addons, 'AddonB', 'AddonB.toc')), 'zip com 2 addons instala os 2');
  ok(acharAddonsNoZip(['MeuAddon.toc', 'core.lua'])[0]?.nome === 'MeuAddon', '.toc solto na raiz do zip vira a pasta MeuAddon');
  ok(acharAddonsNoZip(['X/X.toc', 'X/Libs/Lib/Lib.toc']).length === 1, 'biblioteca dentro do addon não vira addon separado');

  const antes = contarArquivos(raiz);
  lanca(() => instalarZip(wow, zip({ 'Mal/Mal.toc': '## Interface: 1\n', '../../fora.lua': 'x' })), 'caminho perigoso', 'zip com "../" é recusado');
  ok(!fs.existsSync(path.join(raiz, 'fora.lua')) && !fs.existsSync(path.join(addons, 'Mal')) && contarArquivos(raiz) === antes, 'nada foi escrito');
  lanca(() => instalarZip(wow, zip({ 'Nada/leia.txt': 'x' })), 'nenhum arquivo .toc', 'zip sem .toc é recusado');
  lanca(() => instalarZip(wow, Buffer.from('não é zip')), 'não é um .zip', 'arquivo que não é zip é recusado');
  r = instalarZip(wow, zip({ 'RafonCompanion/RafonCompanion.toc': '## Interface: 1\n## Version: 0.0.1\n' }));
  ok(r[0].acao === 'erro', 'zip com RafonCompanion não substitui o nosso addon');
  ok(fs.readFileSync(path.join(addons, 'RafonCompanion', 'RafonCompanion.toc'), 'utf8').includes('1.33.1'), 'o RafonCompanion continua intacto');

  console.log('\nDesativar, reativar e remover (sem apagar):');
  const total = contarArquivos(addons);
  acaoNoAddon(wow, 'Velho', 'desativar');
  ok(!fs.existsSync(path.join(addons, 'Velho')) && fs.existsSync(path.join(addons, '_desativados', 'Velho', 'Velho.toc')), 'desativar move para AddOns\\_desativados');
  st = await statusAddons(wow, CLIENTE);
  ok(st.desativados.some((a) => a.pasta === 'Velho') && !st.ativos.some((a) => a.pasta === 'Velho'), 'aparece na lista de desativados');
  ok(!st.ativos.some((a) => a.pasta.startsWith('_')), '_backup e _desativados não aparecem como addon');
  acaoNoAddon(wow, 'Velho', 'reativar');
  ok(fs.existsSync(path.join(addons, 'Velho', 'Velho.toc')), 'reativar devolve para AddOns');
  acaoNoAddon(wow, 'AddonA', 'remover');
  ok(!fs.existsSync(path.join(addons, 'AddonA')), 'remover tira da pasta AddOns');
  ok(fs.readdirSync(path.join(addons, '_backup')).some((n) => n.startsWith('AddonA_')), 'remover guarda em AddOns\\_backup');
  ok(contarArquivos(addons) === total, 'nenhum arquivo foi apagado');
  acaoNoAddon(wow, 'AddonB', 'desativar');
  acaoNoAddon(wow, 'AddonB', 'remover');
  ok(!fs.existsSync(path.join(addons, '_desativados', 'AddonB')) && contarArquivos(addons) === total, 'remover um desativado também vai para o backup');
  lanca(() => acaoNoAddon(wow, 'RafonCompanion', 'remover'), 'Ligação com o jogo', 'não remove o RafonCompanion');
  lanca(() => acaoNoAddon(wow, '..\\..\\Windows', 'remover'), 'inválido', 'nome com ".." é recusado');
  lanca(() => acaoNoAddon(wow, '_backup', 'remover'), 'inválido', 'não mexe nas pastas _backup/_desativados');
  lanca(() => acaoNoAddon(wow, 'NaoExiste', 'desativar'), 'Não achei', 'addon que não existe dá mensagem clara');
  lanca(() => nomeSeguro('a/b'), 'inválido', 'nome com barra é recusado');

  console.log('\nJogo aberto:');
  ok(typeof (await jogoAberto()) === 'boolean', 'consulta a lista de programas sem erro');
}

main()
  .catch((e) => {
    falhas.push(`erro inesperado: ${(e as Error).stack}`);
    console.error(e);
  })
  .finally(() => {
    fs.rmSync(raiz, { recursive: true, force: true });
    console.log(falhas.length ? `\n❌ ${falhas.length} falha(s)` : '\n✅ Gerenciador de addons: tudo certo');
    process.exit(falhas.length ? 1 : 0);
  });
