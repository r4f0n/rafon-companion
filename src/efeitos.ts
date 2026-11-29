import confetti from 'canvas-confetti';

const semMovimento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Confete discreto (dourado e azul) ao concluir quest; maior ao subir de nível. */
export function comemorar(tamanho: 'pequena' | 'grande') {
  if (semMovimento()) return;
  const cores = ['#f0d48a', '#e3bd5c', '#5f8ff0', '#ffffff'];
  if (tamanho === 'pequena') {
    confetti({ particleCount: 45, spread: 60, startVelocity: 28, gravity: 1.1, ticks: 120, scalar: 0.8, origin: { y: 0.75 }, colors: cores });
  } else {
    confetti({ particleCount: 140, spread: 100, startVelocity: 40, ticks: 220, origin: { y: 0.6 }, colors: cores });
  }
}

let contexto: AudioContext | null = null;

/** Sons curtinhos gerados na hora (sem arquivos). */
export function tocarSom(tipo: 'quest' | 'nivel') {
  try {
    contexto ??= new AudioContext();
    const notas = tipo === 'quest' ? [660, 880] : [523, 659, 784, 1047];
    notas.forEach((freq, i) => {
      const osc = contexto!.createOscillator();
      const ganho = contexto!.createGain();
      const inicio = contexto!.currentTime + i * 0.11;
      osc.type = 'triangle';
      osc.frequency.value = freq;
      ganho.gain.setValueAtTime(0.0001, inicio);
      ganho.gain.exponentialRampToValueAtTime(0.12, inicio + 0.02);
      ganho.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.35);
      osc.connect(ganho).connect(contexto!.destination);
      osc.start(inicio);
      osc.stop(inicio + 0.4);
    });
  } catch {
    // sem som, sem problema
  }
}
