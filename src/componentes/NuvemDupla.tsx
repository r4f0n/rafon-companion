// Nuvem e dupla: liga o app a um projeto Supabase, faz login e mostra o progresso de quem joga com você.
// O progresso do PC continua sendo o principal; a nuvem só recebe uma cópia.
import { useCallback, useEffect, useState } from 'react';
import type { GrupoNuvem, PersonagemNuvem, StatusNuvem } from '../../shared/types';
import { api } from '../api';
import { useLoja } from '../store';

const campo = 'w-full rounded-lg border border-noite-600 bg-noite-950/60 px-3 py-2 text-sm text-texto outline-none focus:border-ouro-400';
const botao = 'rounded-lg border border-ouro-500/60 px-3 py-1.5 text-sm font-semibold text-ouro-200 hover:bg-noite-700 disabled:opacity-50';
const botaoForte = 'rounded-lg bg-ouro-500 px-3 py-1.5 text-sm font-bold text-noite-950 hover:bg-ouro-400 disabled:opacity-50';

const quando = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca');

export function NuvemDupla() {
  const avisar = useLoja((s) => s.avisar);
  const [st, setSt] = useState<StatusNuvem | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [url, setUrl] = useState('');
  const [chave, setChave] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [codigo, setCodigo] = useState('');
  const [dupla, setDupla] = useState<{ grupos: GrupoNuvem[]; personagens: PersonagemNuvem[] } | null>(null);

  const recarregar = useCallback(async () => {
    const s = await api.nuvem().catch(() => null);
    setSt(s);
    if (s?.logado) setDupla(await api.dupla().catch(() => null));
  }, []);
  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  const fazer = async (acao: () => Promise<unknown>, ok?: string) => {
    setOcupado(true);
    try {
      await acao();
      if (ok) avisar('sucesso', ok);
      await recarregar();
    } catch (e) {
      avisar('erro', (e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  if (!st) return null;

  return (
    <section className="moldura rounded-2xl p-5 text-sm">
      <h2 className="text-base font-semibold">☁️ Nuvem e dupla</h2>
      <p className="mt-1 text-texto-suave">
        Manda uma cópia do seu progresso para a nuvem e mostra o de quem joga com você. O progresso do PC continua sendo o principal. Diário e histórico não sobem.
      </p>

      {/* 1. Projeto */}
      {!st.configurada ? (
        <div className="mt-4 space-y-2">
          <div className="font-semibold text-ouro-200">1. Projeto Supabase</div>
          <input className={campo} placeholder="Project URL (https://xxxx.supabase.co)" value={url} onChange={(e) => setUrl(e.target.value)} />
          <input className={campo} placeholder="Chave publishable (ou anon public)" value={chave} onChange={(e) => setChave(e.target.value)} />
          <button className={botaoForte} disabled={ocupado || !url || !chave} onClick={() => void fazer(() => api.nuvemConfig(url, chave), 'Projeto ligado.')}>
            Ligar projeto
          </button>
        </div>
      ) : (
        <p className="mt-3 text-xs text-texto-suave">
          Projeto: <span className="text-texto">{st.url}</span>{' '}
          <button className="ml-1 underline hover:text-ouro-200" onClick={() => setSt({ ...st, configurada: false })}>
            trocar
          </button>
        </p>
      )}

      {/* 2. Login */}
      {st.configurada && !st.logado && (
        <div className="mt-4 space-y-2">
          <div className="font-semibold text-ouro-200">2. Sua conta</div>
          <input className={campo} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className={campo} type="password" placeholder="Senha (mín. 6)" value={senha} onChange={(e) => setSenha(e.target.value)} />
          <div className="flex gap-2">
            <button className={botaoForte} disabled={ocupado || !email || !senha} onClick={() => void fazer(() => api.nuvemEntrar(email, senha, false), 'Entrou na nuvem.')}>
              Entrar
            </button>
            <button
              className={botao}
              disabled={ocupado || !email || senha.length < 6}
              onClick={() =>
                void fazer(async () => {
                  const r = await api.nuvemEntrar(email, senha, true);
                  if (r.precisaConfirmar) avisar('info', '📧 Conta criada. Abra o link que chegou no seu email e depois clique em "Entrar".');
                })
              }
            >
              Criar conta
            </button>
          </div>
        </div>
      )}

      {/* 3. Logado: envio + dupla */}
      {st.logado && (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-noite-950/40 p-3">
            <div>
              <div>
                ✅ Logado como <strong>{st.email}</strong>
              </div>
              <div className="text-xs text-texto-suave">
                Último envio: {quando(st.ultimoEnvio)} · envia sozinho a cada mudança
                {st.erro && <span className="text-st-perigo"> · ⚠️ {st.erro}</span>}
              </div>
            </div>
            <div className="flex gap-2">
              <button className={botao} disabled={ocupado} onClick={() => void fazer(() => api.nuvemEnviar(), 'Progresso enviado.')}>
                Enviar agora
              </button>
              <button className={botao} disabled={ocupado} onClick={() => void fazer(() => api.nuvemSair())}>
                Sair
              </button>
            </div>
          </div>

          <div>
            <div className="font-semibold text-ouro-200">👥 Dupla</div>
            {dupla?.grupos.length ? (
              <ul className="mt-2 space-y-1">
                {dupla.grupos.map((g) => (
                  <li key={g.id} className="flex items-center justify-between gap-2">
                    <span>
                      {g.nome} · código <strong className="tracking-widest text-ouro-200">{g.codigo}</strong>{' '}
                      <span className="text-xs text-texto-suave">(mande esse código para o seu amigo)</span>
                    </span>
                    <button className="text-xs text-texto-suave underline hover:text-st-perigo" onClick={() => void fazer(() => api.duplaSair(g.id), 'Você saiu da dupla.')}>
                      sair
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-texto-suave">Você ainda não está numa dupla. Um cria, o outro entra com o código.</p>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              <button className={botao} disabled={ocupado} onClick={() => void fazer(async () => avisar('sucesso', `Dupla criada! Código: ${(await api.duplaCriar('Dupla')).codigo}`))}>
                Criar dupla
              </button>
              <input className={`${campo} w-36 uppercase`} placeholder="Código" maxLength={6} value={codigo} onChange={(e) => setCodigo(e.target.value)} />
              <button className={botao} disabled={ocupado || codigo.trim().length < 6} onClick={() => void fazer(async () => avisar('sucesso', `Você entrou em "${(await api.duplaEntrar(codigo)).nome}".`))}>
                Entrar com código
              </button>
            </div>
          </div>

          {!!dupla?.personagens.length && (
            <div>
              <div className="font-semibold text-ouro-200">🧙 Personagens</div>
              <ul className="mt-2 space-y-1">
                {dupla.personagens.map((p) => {
                  const feitas = Object.values(p.dados?.quests ?? {}).filter((q) => q.status === 'concluida').length;
                  return (
                    <li key={`${p.user_id}-${p.id_local}`} className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-noite-950/30 px-3 py-2">
                      <span>
                        <strong className={p.meu ? 'text-ouro-200' : 'text-texto'}>{p.nome}</strong>{' '}
                        <span className="text-texto-suave">
                          {p.raca} {p.classe} · nível {p.nivel}
                          {p.zona ? ` · ${p.zona}` : ''} · {feitas} quests feitas
                        </span>
                        {p.meu && <span className="ml-1 text-xs text-texto-suave">(você)</span>}
                      </span>
                      <span className="text-xs text-texto-suave">atualizado {quando(p.atualizado_em)}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
