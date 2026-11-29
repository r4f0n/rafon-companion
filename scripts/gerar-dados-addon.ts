// Gera addon/RafonCompanion/RafonCompanion_Dados.lua para conferência (npm run addon:dados).
// O botão "Instalar addon" do app gera o mesmo arquivo direto na pasta do WoW.
import fs from 'node:fs';
import path from 'node:path';
import { carregarDadosJogo } from '../server/dados';
import { gerarLuaDadosAddon, montarDadosAddon } from '../server/dadosAddon';

const dados = carregarDadosJogo();
const lua = gerarLuaDadosAddon(dados);
const destino = path.join(process.cwd(), 'addon', 'RafonCompanion', 'RafonCompanion_Dados.lua');
fs.writeFileSync(destino, lua, 'utf8');
const m = montarDadosAddon(dados);
console.log(
  `Gerado ${path.relative(process.cwd(), destino)}: ${Object.keys(m.quests).length} quests, ${m.magias.length} magias, ${m.build.length} passos de build, ${m.estalagens.length} estalagens, ${m.voos.length} voos (${(lua.length / 1024).toFixed(1)} KB)`,
);
