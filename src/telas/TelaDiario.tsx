import { useState } from 'react';
import type { NotaDiario } from '../../shared/types';
import { useLoja, usePersonagem } from '../store';

const TIPOS: { id: NotaDiario['tipo']; icone: string; nome: string }[] = [
  { id: 'aprendi', icone: '💡', nome: 'Aprendi' },
  { id: 'errei', icone: '⚠️', nome: 'Deu errado' },
  { id: 'nota', icone: '📝', nome: 'Anotação' },
];

export function TelaDiario() {
  const p = usePersonagem()!;
  const { anotar, apagarNota } = useLoja.getState();
  const [texto, setTexto] = useState('');
  const [tipo, setTipo] = useState<NotaDiario['tipo']>('aprendi');
  const [filtro, setFiltro] = useState<NotaDiario['tipo'] | 'todos'>('todos');

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!texto.trim()) return;
    if (await anotar(texto, tipo)) setTexto('');
  };

  const notas = p.diario.filter((n) => filtro === 'todos' || n.tipo === filtro);

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-3xl space-y-5">
        <h1 className="font-titulo text-2xl font-bold text-ouro-200">📜 Diário do Rafon</h1>

        <form onSubmit={salvar} className="moldura rounded-2xl p-5">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo de anotação">
            {TIPOS.map((t) => (
              <button
                type="button"
                key={t.id}
                role="radio"
                aria-checked={tipo === t.id}
                onClick={() => setTipo(t.id)}
                className={`rounded-full border px-3 py-1.5 text-sm ${tipo === t.id ? 'border-ouro-400 bg-ouro-500/20 text-ouro-200' : 'border-noite-600 text-texto-suave hover:text-texto'}`}
              >
                {t.icone} {t.nome}
              </button>
            ))}
          </div>
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void salvar(e);
            }}
            placeholder="Ex.: Grito Psíquico perto de outros monstros puxa mais gente. Usar só quando estiver sozinho."
            rows={3}
            maxLength={2000}
            aria-label="Texto da anotação"
            className="mt-3 w-full resize-y rounded-lg border border-noite-600 bg-noite-900 px-3 py-2 focus:border-ouro-400 focus:outline-none"
          />
          <div className="mt-2 flex items-center justify-between text-xs text-texto-suave">
            <span>Ctrl+Enter salva</span>
            <button type="submit" disabled={!texto.trim()} className="rounded-lg bg-ouro-500 px-4 py-2 text-sm font-bold text-noite-950 hover:bg-ouro-400 disabled:opacity-40">
              Salvar no diário
            </button>
          </div>
        </form>

        <div className="flex flex-wrap gap-2">
          {[{ id: 'todos' as const, icone: '📚', nome: 'Tudo' }, ...TIPOS].map((t) => (
            <button
              key={t.id}
              onClick={() => setFiltro(t.id)}
              aria-pressed={filtro === t.id}
              className={`rounded-full border px-3 py-1 text-xs ${filtro === t.id ? 'border-ouro-400 text-ouro-200' : 'border-noite-600 text-texto-suave hover:text-texto'}`}
            >
              {t.icone} {t.nome}
            </button>
          ))}
        </div>

        {notas.length === 0 ? (
          <div className="moldura rounded-2xl p-6 text-center text-texto-suave">
            <div className="text-3xl">🪶</div>
            Nenhuma anotação ainda. Anote o que aprender jogando, assim você não repete erro.
          </div>
        ) : (
          <ul className="space-y-2">
            {notas.map((n) => {
              const t = TIPOS.find((x) => x.id === n.tipo)!;
              return (
                <li key={n.id} className="moldura group flex gap-3 rounded-xl p-4">
                  <span className="text-xl">{t.icone}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm whitespace-pre-wrap">{n.texto}</p>
                    <div className="mt-1 text-xs text-texto-suave">
                      {t.nome} · {new Date(n.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      if (window.confirm('Apagar esta anotação? Não dá para desfazer.')) void apagarNota(n.id);
                    }}
                    className="self-start rounded-lg px-2 py-1 text-texto-suave opacity-60 hover:bg-noite-700 hover:text-st-perigo hover:opacity-100"
                    aria-label="Apagar anotação"
                    title="Apagar"
                  >
                    🗑️
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
