// Lê arquivos SavedVariables do WoW (texto Lua com tabelas) SEM executar Lua.
// Suporta: strings ("..." e '...'), números, true/false/nil, tabelas aninhadas,
// chaves ["texto"] / [123] / nome, listas, comentários -- e --[[ ]].

type ValorLua = string | number | boolean | null | ValorLua[] | { [k: string]: ValorLua };

class Leitor {
  private i = 0;
  constructor(private readonly t: string) {}

  private pularEspacos() {
    for (;;) {
      const c = this.t[this.i];
      if (c === undefined) return;
      if (c === ' ' || c === '\t' || c === '\r' || c === '\n') {
        this.i++;
      } else if (c === '-' && this.t[this.i + 1] === '-') {
        if (this.t.startsWith('--[[', this.i)) {
          const fim = this.t.indexOf(']]', this.i + 4);
          this.i = fim === -1 ? this.t.length : fim + 2;
        } else {
          const fim = this.t.indexOf('\n', this.i);
          this.i = fim === -1 ? this.t.length : fim + 1;
        }
      } else {
        return;
      }
    }
  }

  private erro(msg: string): never {
    throw new Error(`${msg} (posição ${this.i})`);
  }

  private espiar(): string | undefined {
    this.pularEspacos();
    return this.t[this.i];
  }

  private esperar(c: string) {
    if (this.espiar() !== c) this.erro(`esperava "${c}"`);
    this.i++;
  }

  private nome(): string {
    this.pularEspacos();
    const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(this.t.slice(this.i, this.i + 200));
    if (!m) this.erro('esperava um nome');
    this.i += m[0].length;
    return m[0];
  }

  private texto(): string {
    const aspas = this.t[this.i];
    this.i++;
    let r = '';
    for (;;) {
      const c = this.t[this.i];
      if (c === undefined) this.erro('texto sem fim');
      if (c === aspas) {
        this.i++;
        return r;
      }
      if (c === '\\') {
        const n = this.t[this.i + 1];
        this.i += 2;
        if (n === 'n') r += '\n';
        else if (n === 't') r += '\t';
        else if (n === 'r') r += '\r';
        else if (n === '\n') r += '\n';
        else if (n !== undefined && /[0-9]/.test(n)) {
          // \ddd (código decimal)
          let dig = n;
          while (dig.length < 3 && /[0-9]/.test(this.t[this.i] ?? '')) dig += this.t[this.i++];
          r += String.fromCharCode(Number(dig));
        } else r += n ?? '';
      } else {
        r += c;
        this.i++;
      }
    }
  }

  private numero(): number {
    const m = /^-?(0x[0-9a-fA-F]+|\d+\.?\d*(e[+-]?\d+)?|\.\d+)/.exec(this.t.slice(this.i, this.i + 64));
    if (!m) this.erro('número inválido');
    this.i += m[0].length;
    return Number(m[0]);
  }

  valor(): ValorLua {
    const c = this.espiar();
    if (c === '{') return this.tabela();
    if (c === '"' || c === "'") return this.texto();
    if (c === '-' || (c !== undefined && /[0-9.]/.test(c))) return this.numero();
    const n = this.nome();
    if (n === 'true') return true;
    if (n === 'false') return false;
    if (n === 'nil') return null;
    this.erro(`valor desconhecido "${n}"`);
  }

  private tabela(): ValorLua {
    this.esperar('{');
    const lista: ValorLua[] = [];
    const obj: Record<string, ValorLua> = {};
    let temChave = false;
    for (;;) {
      const c = this.espiar();
      if (c === '}') {
        this.i++;
        break;
      }
      if (c === '[') {
        this.i++;
        const chave = this.valor();
        this.esperar(']');
        this.esperar('=');
        const v = this.valor();
        if (typeof chave === 'number' && Number.isInteger(chave) && chave === lista.length + 1 && !temChave) lista.push(v);
        else {
          temChave = true;
          obj[String(chave)] = v;
        }
      } else if (c !== undefined && /[A-Za-z_]/.test(c)) {
        const inicio = this.i;
        const n = this.nome();
        if (this.espiar() === '=') {
          this.i++;
          temChave = true;
          obj[n] = this.valor();
        } else {
          this.i = inicio;
          lista.push(this.valor());
        }
      } else {
        lista.push(this.valor());
      }
      const sep = this.espiar();
      if (sep === ',' || sep === ';') this.i++;
    }
    if (!temChave) return lista;
    lista.forEach((v, idx) => (obj[String(idx + 1)] = v));
    return obj;
  }

  /** Arquivo inteiro: várias linhas "Nome = valor" */
  arquivo(): Record<string, ValorLua> {
    const r: Record<string, ValorLua> = {};
    while (this.espiar() !== undefined) {
      const n = this.nome();
      this.esperar('=');
      r[n] = this.valor();
    }
    return r;
  }
}

export function lerSavedVariables(texto: string): Record<string, ValorLua> {
  return new Leitor(texto.replace(/^\uFEFF/, '')).arquivo();
}

/** Tabela Lua vazia vira [] ou {}: garante lista. */
export function comoLista<T>(v: unknown): T[] {
  if (Array.isArray(v)) return v as T[];
  if (v && typeof v === 'object') return Object.values(v) as T[];
  return [];
}
