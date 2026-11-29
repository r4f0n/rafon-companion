export function EmBreve({ nome, icone, fase }: { nome: string; icone: string; fase: number }) {
  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="moldura max-w-md rounded-2xl p-8 text-center">
        <div className="text-5xl">{icone}</div>
        <h1 className="font-titulo mt-3 text-2xl font-bold text-ouro-200">{nome}</h1>
        <p className="mt-2 text-texto-suave">Esta tela chega na Fase {fase}. Por enquanto, use o Mapa para marcar suas quests.</p>
      </div>
    </div>
  );
}
