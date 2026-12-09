// Cartão "Nova versão" no menu lateral (só no app desktop).
// Ao abrir, pergunta uma vez ao GitHub; se houver versão maior, mostra o botão grande de atualizar.
import { useEffect, useState } from 'react';
import { desktop, type InfoAtualizacao } from '../desktop';

export function NovaVersao() {
  const [info, setInfo] = useState<InfoAtualizacao | null>(null);
  const [baixando, setBaixando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    void desktop?.verificarAtualizacao?.().then((r) => {
      if (vivo && r?.nova) setInfo(r);
    });
    return () => {
      vivo = false;
    };
  }, []);

  if (!info?.nova || !desktop?.atualizar) return null;

  const atualizar = async () => {
    setBaixando(true);
    setErro(null);
    const r = await desktop!.atualizar!().catch((e: Error) => ({ ok: false, erro: e.message }));
    if (!r?.ok) {
      setBaixando(false);
      setErro(r?.erro ?? 'Não consegui atualizar.');
    }
  };

  return (
    <div className="w-full rounded-xl border-2 border-ouro-400 bg-ouro-500/15 p-2 text-center shadow-[0_0_18px_rgba(234,179,8,0.35)] lg:p-3">
      <div className="text-2xl">🚀</div>
      <div className="font-titulo text-xs font-bold text-ouro-200 lg:text-sm">Nova versão!</div>
      <div className="hidden text-[0.7rem] text-texto-suave lg:block">
        {info.atual} → <b className="text-ouro-200">{info.nova}</b>
      </div>
      <button
        onClick={() => void atualizar()}
        disabled={baixando}
        className="mt-2 w-full rounded-lg bg-ouro-500 px-2 py-2 text-xs font-bold text-noite-950 hover:bg-ouro-400 disabled:cursor-wait disabled:opacity-70 lg:text-sm"
      >
        {baixando ? 'Baixando…' : 'Atualizar'}
      </button>
      {baixando && <div className="mt-1 hidden text-[0.65rem] text-texto-suave lg:block">O app fecha e abre de novo sozinho.</div>}
      {erro && <div className="mt-1 text-[0.65rem] text-st-perigo">{erro}</div>}
    </div>
  );
}
