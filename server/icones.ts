// Ícones dos itens (tela Equipamento). O nome do ícone vem da API pública de tooltip do
// Wowhead Classic e a imagem do CDN do Wowhead. Cada ícone é baixado UMA vez e fica em
// %APPDATA%\RafonCompanion\icones\<id>.jpg; sem internet a tela mostra um ícone de reserva.
import fs from 'node:fs';
import path from 'node:path';
import { pastaDoUsuario } from './armazenamento';

const pastaIcones = () => path.join(pastaDoUsuario(), 'icones');
/** ids que o Wowhead não conhece (item próprio do servidor): não pergunta de novo nesta execução */
const semIcone = new Set<number>();

/** Caminho do ícone no cache, baixando se faltar. null = não deu (sem internet ou item desconhecido) */
export async function iconeDoItem(id: number): Promise<string | null> {
  if (!Number.isInteger(id) || id <= 0 || id > 10_000_000) return null;
  const arquivo = path.join(pastaIcones(), `${id}.jpg`);
  if (fs.existsSync(arquivo)) return arquivo;
  if (semIcone.has(id)) return null;
  try {
    const r = await fetch(`https://nether.wowhead.com/classic/tooltip/item/${id}`);
    if (r.status === 404) {
      semIcone.add(id);
      return null;
    }
    if (!r.ok) return null;
    const json = (await r.json()) as { icon?: unknown };
    const nome = typeof json.icon === 'string' ? json.icon.toLowerCase() : '';
    if (!/^[a-z0-9_-]+$/.test(nome)) {
      semIcone.add(id);
      return null;
    }
    const img = await fetch(`https://wow.zamimg.com/images/wow/icons/large/${nome}.jpg`);
    if (!img.ok || !(img.headers.get('content-type') ?? '').startsWith('image/')) return null;
    const bytes = Buffer.from(await img.arrayBuffer());
    if (bytes.length === 0 || bytes.length > 200_000) return null;
    fs.mkdirSync(pastaIcones(), { recursive: true });
    fs.writeFileSync(arquivo, bytes);
    return arquivo;
  } catch {
    return null; // sem internet: tenta de novo da próxima vez
  }
}
