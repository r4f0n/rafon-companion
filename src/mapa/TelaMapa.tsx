import { useEffect, useMemo, useRef, useState } from 'react';
import { Background, BackgroundVariant, MiniMap, Panel, ReactFlow, ReactFlowProvider, useReactFlow, type Node } from '@xyflow/react';
import { montarMapa, NODE_W, type DadosNoQuest } from '../logica/layoutMapa';
import { ehSacerdote, normalizar, proximoPasso, questServe, statusDe } from '../logica/quests';
import { useLoja, usePersonagem, type Filtros } from '../store';
import { tiposDeNo } from './nos';

const FILTROS: { chave: keyof Filtros; rotulo: string; dica: string }[] = [
  { chave: 'meuNivel', rotulo: '🎚️ Do meu nível', dica: 'Só quests perto do seu nível' },
  { chave: 'importantes', rotulo: '⭐ Só a rota', dica: 'Só a rota principal, em ordem (1, 2, 3...)' },
  { chave: 'equipamento', rotulo: '🛡️ Dão equipamento', dica: 'Só quests com equipamento útil para Sacerdote' },
  { chave: 'sacerdote', rotulo: '✨ De Sacerdote', dica: 'Só quests de classe' },
  { chave: 'mostrarConcluidas', rotulo: '✅ Mostrar feitas', dica: 'Mostrar quests concluídas e puladas' },
];

function Mapa() {
  const dados = useLoja((s) => s.dados)!;
  const filtros = useLoja((s) => s.filtros);
  const questAberta = useLoja((s) => s.questAberta);
  const foco = useLoja((s) => s.foco);
  const { abrirQuest, focar, alternarFiltro } = useLoja.getState();
  const p = usePersonagem()!;
  const rf = useReactFlow();
  const [busca, setBusca] = useState('');
  const [buscaAberta, setBuscaAberta] = useState(false);
  const primeiraVez = useRef(true);

  const proximo = useMemo(() => proximoPasso(dados, p), [dados, p]);
  const { nodes, edges } = useMemo(
    () => montarMapa(dados, p, filtros, proximo?.id ?? null, questAberta),
    [dados, p, filtros, proximo, questAberta],
  );

  // Centraliza numa quest quando alguém pede (botão Próximo passo, busca, links)
  useEffect(() => {
    if (!foco) return;
    const no = nodes.find((n) => n.id === foco.questId);
    if (!no) {
      useLoja.getState().avisar('info', 'Essa quest está escondida pelos filtros. Desligue os filtros para vê-la.');
      return;
    }
    const t = setTimeout(() => {
      // Deixa a quest no alto da tela para o cartão aberto caber embaixo dela
      const altura = window.innerHeight;
      const zoom = altura < 800 ? 0.85 : 1;
      void rf.setCenter(no.position.x + NODE_W / 2 + 70, no.position.y + (altura / 2 - 170) / zoom, { zoom, duration: 600 });
    }, 30);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foco]);

  // Esc fecha a quest aberta
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && useLoja.getState().questAberta && !useLoja.getState().pedirMotivoDe) abrirQuest(null);
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [abrirQuest]);

  // Na primeira abertura, vai direto para o próximo passo
  useEffect(() => {
    if (primeiraVez.current && proximo) {
      primeiraVez.current = false;
      const t = setTimeout(() => focar(proximo.id), 250);
      return () => clearTimeout(t);
    }
  }, [proximo, focar]);

  const resultados = useMemo(() => {
    const termo = normalizar(busca.trim());
    if (termo.length < 2) return [];
    return dados.quests
      .filter((q) => questServe(q, p))
      .filter((q) =>
        [q.nomePt, q.nomeEn, q.quemDa.nome, q.quemRecebe.nome, q.quemDa.nomeEn ?? '', q.quemRecebe.nomeEn ?? ''].some((t) =>
          normalizar(t).includes(termo),
        ),
      )
      .slice(0, 8);
  }, [busca, dados, p]);

  const zonaNome = (id: string) => dados.mundo.zonas.find((z) => z.id === id)?.nomePt ?? id;
  const vazio = !nodes.some((n) => n.type === 'quest');

  return (
    <div className="relative h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={tiposDeNo}
        onNodeClick={(_e, n: Node) => {
          if (n.type === 'quest') abrirQuest(questAberta === n.id ? null : n.id);
        }}
        onPaneClick={() => abrirQuest(null)}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        minZoom={0.15}
        maxZoom={1.8}
        defaultViewport={{ x: 40, y: 40, zoom: 0.8 }}
        proOptions={{ hideAttribution: true }}
        aria-label="Mapa mental das quests"
      >
        <Background variant={BackgroundVariant.Dots} gap={28} size={1.2} color="rgb(201 159 58 / 0.18)" />
        <MiniMap
          pannable
          zoomable
          position="bottom-right"
          nodeBorderRadius={8}
          nodeColor={(n) => {
            if (n.type !== 'quest') return 'rgb(26 39 73 / 0.5)';
            const d = n.data as DadosNoQuest;
            if (d.ehProximo) return '#f0d48a';
            const s = statusDe(p, n.id);
            return s === 'concluida' ? '#4fbf86' : s === 'andamento' ? '#f2b84b' : s === 'pulada' ? '#8b93a7' : d.cor;
          }}
        />
        <Panel position="bottom-left">
          <div className="moldura flex flex-col overflow-hidden rounded-xl" role="group" aria-label="Zoom do mapa">
            {[
              { rotulo: 'Aproximar', icone: '+', acao: () => void rf.zoomIn({ duration: 200 }) },
              { rotulo: 'Afastar', icone: '−', acao: () => void rf.zoomOut({ duration: 200 }) },
              { rotulo: 'Ver o mapa inteiro', icone: '⤢', acao: () => void rf.fitView({ duration: 400, padding: 0.08 }) },
            ].map((b) => (
              <button
                key={b.rotulo}
                onClick={b.acao}
                title={b.rotulo}
                aria-label={b.rotulo}
                className="h-9 w-9 border-b border-ouro-500/20 text-lg text-ouro-300 last:border-b-0 hover:bg-noite-700"
              >
                {b.icone}
              </button>
            ))}
          </div>
        </Panel>
      </ReactFlow>

      {/* Barra de ferramentas do mapa */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start gap-3 p-4">
        <div className="pointer-events-auto relative w-72 max-w-full">
          <input
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
              setBuscaAberta(true);
            }}
            onFocus={() => setBuscaAberta(true)}
            onBlur={() => setTimeout(() => setBuscaAberta(false), 150)}
            placeholder="🔎 Buscar quest ou NPC…"
            aria-label="Buscar quest ou NPC"
            className="moldura w-full rounded-xl px-4 py-2.5 text-sm text-texto placeholder:text-texto-suave focus:border-ouro-400 focus:outline-none"
          />
          {buscaAberta && busca.trim().length >= 2 && (
            <div className="moldura absolute top-12 z-20 w-full overflow-hidden rounded-xl">
              {resultados.length === 0 && <div className="px-4 py-3 text-sm text-texto-suave">Nada encontrado com “{busca}”.</div>}
              {resultados.map((q) => (
                <button
                  key={q.id}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    focar(q.id);
                    setBusca('');
                    setBuscaAberta(false);
                  }}
                  className="block w-full px-4 py-2 text-left hover:bg-noite-700"
                >
                  <div className="text-sm font-semibold">{q.nomePt}</div>
                  <div className="text-xs text-texto-suave">
                    [{q.nivel}] {zonaNome(q.zona)} · {q.quemDa.nome}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex flex-wrap gap-2" role="group" aria-label="Filtros">
          {FILTROS.filter((f) => ehSacerdote(p) || (f.chave !== 'equipamento' && f.chave !== 'sacerdote')).map((f) => (
            <button
              key={f.chave}
              onClick={() => alternarFiltro(f.chave)}
              aria-pressed={filtros[f.chave]}
              title={f.dica}
              className={`rounded-full border px-3 py-2 text-sm transition-colors ${
                filtros[f.chave]
                  ? 'border-ouro-400 bg-ouro-500/20 text-ouro-200'
                  : 'border-noite-600 bg-noite-850/90 text-texto-suave hover:border-noite-500 hover:text-texto'
              }`}
            >
              {f.rotulo}
            </button>
          ))}
        </div>

        {proximo && (
          <button
            onClick={() => focar(proximo.id)}
            className="pointer-events-auto ml-auto rounded-full bg-ouro-500 px-4 py-2 text-sm font-bold text-noite-950 shadow-lg hover:bg-ouro-400"
            title={`Próximo passo: ${proximo.nomePt}`}
          >
            🧭 Próximo passo
          </button>
        )}
      </div>

      {/* Próximo passo */}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-4 flex justify-center px-4 transition-opacity duration-200 ${
          questAberta ? 'opacity-0' : 'opacity-100'
        }`}
        aria-hidden={questAberta ? true : undefined}
      >
        {questAberta ? null : proximo ? (
          <button
            onClick={() => focar(proximo.id)}
            className="moldura brilho-atual pointer-events-auto flex max-w-xl items-center gap-3 rounded-2xl px-5 py-3 text-left"
          >
            <span className="text-2xl">🧭</span>
            <span className="min-w-0">
              <span className="block text-xs font-bold tracking-widest text-ouro-300 uppercase">Próximo passo</span>
              <span className="block truncate font-semibold">{proximo.nomePt}</span>
              <span className="block truncate text-sm text-texto-suave">{proximo.objetivo}</span>
            </span>
          </button>
        ) : (
          <div className="moldura pointer-events-auto rounded-2xl px-5 py-3 text-sm text-texto-suave">
            🏁 Tudo feito neste trecho! Peça o próximo trecho do roteiro.
          </div>
        )}
      </div>

      {vazio && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="moldura rounded-2xl px-6 py-5 text-center">
            <div className="text-3xl">🗺️</div>
            <div className="mt-2 font-semibold">Nenhuma quest com esses filtros</div>
            <div className="text-sm text-texto-suave">Desligue algum filtro lá em cima.</div>
          </div>
        </div>
      )}
    </div>
  );
}

export function TelaMapa() {
  return (
    <ReactFlowProvider>
      <Mapa />
    </ReactFlowProvider>
  );
}
