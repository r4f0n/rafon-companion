// Liga e desliga o Tradutor de Call (programa Python separado, em C:\dev\tradutor-call).
// O tradutor abre numa janela própria, por cima do jogo. Não mexe no WoW: só ouve o áudio do PC.
// Com --pai <PID> ele fecha sozinho quando este app fechar. Só abre uma cópia (mutex do próprio tradutor):
// se já estiver aberto pelo atalho, ligar de novo só traz a janela para a frente.
import { spawn, execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { StatusTradutor } from '../shared/types';

const PASTA = process.env.TRADUTOR_CALL_PASTA ?? 'C:\\dev\\tradutor-call';
const PYTHONW = path.join(PASTA, '.venv', 'Scripts', 'pythonw.exe');
const SCRIPT = path.join(PASTA, 'app.py');

function instalado(): boolean {
  return process.platform === 'win32' && existsSync(PYTHONW) && existsSync(SCRIPT);
}

/** PIDs dos processos "raiz" do tradutor que estão rodando (o pythonw da .venv é um lançador que cria um 2º processo).
 *  Acha pela linha de comando, então pega também o tradutor aberto pelo atalho. */
function pidsDoTradutor(): Promise<number[]> {
  const script =
    "Get-CimInstance Win32_Process -Filter \"Name like 'python%'\" | ForEach-Object { \"$($_.ProcessId);$($_.ParentProcessId);$($_.CommandLine)\" }";
  return new Promise((ok) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { timeout: 8000, windowsHide: true }, (erro, saida) => {
      if (erro) return ok([]);
      const alvo = SCRIPT.toLowerCase();
      const procs = String(saida)
        .split(/\r?\n/)
        .map((l) => l.split(';'))
        .filter((p) => p.length >= 3 && p.slice(2).join(';').toLowerCase().includes(alvo))
        .map((p) => ({ pid: Number(p[0]), pai: Number(p[1]) }));
      const pids = new Set(procs.map((p) => p.pid));
      ok(procs.filter((p) => !pids.has(p.pai)).map((p) => p.pid));
    });
  });
}

let cache: { quando: number; status: StatusTradutor } | null = null;

export async function statusTradutor(forcar = false): Promise<StatusTradutor> {
  if (!forcar && cache && Date.now() - cache.quando < 3000) return cache.status;
  const ok = instalado();
  const status = { instalado: ok, ligado: ok && (await pidsDoTradutor()).length > 0, pasta: PASTA };
  cache = { quando: Date.now(), status };
  return status;
}

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

export async function ligarTradutor(): Promise<StatusTradutor> {
  if (!instalado()) throw Object.assign(new Error(`Não achei o Tradutor de Call em ${PASTA}.`), { statusCode: 400 });
  const p = spawn(PYTHONW, [SCRIPT, '--pai', String(process.pid)], { cwd: PASTA, stdio: 'ignore', windowsHide: false, detached: false });
  p.on('error', () => undefined);
  await esperar(1500);
  return statusTradutor(true);
}

/** Fecha a árvore inteira de cada cópia do tradutor (taskkill /T), inclusive a aberta pelo atalho. */
export async function desligarTradutor(): Promise<StatusTradutor> {
  for (const pid of await pidsDoTradutor()) {
    await new Promise<void>((ok) => {
      execFile('taskkill', ['/T', '/F', '/PID', String(pid)], { timeout: 5000, windowsHide: true }, () => ok());
    });
  }
  await esperar(500);
  return statusTradutor(true);
}
