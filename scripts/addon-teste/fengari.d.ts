// Tipos mínimos do fengari (Lua em JavaScript), usado só nos testes do addon.
declare module 'fengari' {
  type Estado = unknown;
  export const lua: {
    LUA_OK: number;
    lua_tojsstring(L: Estado, i: number): string;
    lua_isstring(L: Estado, i: number): boolean;
    lua_pcall(L: Estado, nargs: number, nresults: number, msgh: number): number;
    lua_pop(L: Estado, n: number): void;
  };
  export const lauxlib: {
    luaL_newstate(): Estado;
    luaL_loadbuffer(L: Estado, codigo: Uint8Array, tamanho: number | null, nome: Uint8Array): number;
  };
  export const lualib: { luaL_openlibs(L: Estado): void };
  export function to_luastring(s: string): Uint8Array;
}
