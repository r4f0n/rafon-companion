// Gera os ícones do app desktop a partir de public/icone.svg.
// build/icon.png (512px, o electron-builder converte para .ico) e build/tray.png (bandeja).
import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const svg = fs.readFileSync(path.join(process.cwd(), 'public', 'icone.svg'), 'utf8');
const pasta = path.join(process.cwd(), 'build');
fs.mkdirSync(pasta, { recursive: true });

for (const [nome, tamanho] of [
  ['icon.png', 512],
  ['tray.png', 32],
  ['tray@2x.png', 64],
] as const) {
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: tamanho }, background: 'rgba(0,0,0,0)' }).render().asPng();
  fs.writeFileSync(path.join(pasta, nome), png);
  console.log(`build/${nome} (${tamanho}px)`);
}
