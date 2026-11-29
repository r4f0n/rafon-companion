// Instala/atualiza o addon na pasta do WoW direto do projeto (npm run addon:instalar).
// Faz o mesmo que o botão "Instalar addon" do app: gera os dados, confere e copia.
import { carregarDadosJogo } from '../server/dados';
import { instalarAddon, statusJogo } from '../server/jogo';
import { CONFIG_PADRAO } from '../server/armazenamento';
import type { EstadoSalvo } from '../shared/types';

const estado = { versao: 2, config: { ...CONFIG_PADRAO }, personagemAtivo: '', personagens: {} } as EstadoSalvo;
const destino = instalarAddon(estado, carregarDadosJogo());
const st = statusJogo(estado);
console.log(`Addon v${st.versaoAddonInstalada} instalado em ${destino}`);
if (st.diagnostico?.tocJogo) console.log(`Versão do jogo anotada pelo addon: toc ${st.diagnostico.tocJogo}`);
