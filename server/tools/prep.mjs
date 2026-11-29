// サーバーのビルドの前に：物理（Rapier 決定論版）の wasm を、Worker で読める形に取り出す。
// Worker はバイト列から wasm を作れない（WebAssembly.instantiate(bytes) が使えない）ので、
// rapier.cjs の中の base64 の wasm（tools/build.mjs の WASM_RE と同じ所）を .wasm のファイルにし、
// JS の方はその所を globalThis.__SUMO_WASM（Worker が import した WebAssembly.Module）に置きかえる。
// 作った物（server/gen/）はコミットしない。はじめにリポジトリの上で npm ci（物理の Rapier が要る）。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const src = readFileSync(resolve(root, 'node_modules/@dimforge/rapier2d-deterministic-compat/dist/rapier.cjs'), 'utf8');
const WASM_RE = /[A-Za-z_$][\w$]*\.toByteArray\("(AGFzbQ[A-Za-z0-9+/=]+)"\)\.buffer/g;
const hits = [...src.matchAll(WASM_RE)];
if (hits.length !== 1) throw new Error(`Rapier の wasm が見つからない（${hits.length}）`);
const out = resolve(here, '../gen');
mkdirSync(out, { recursive: true });
writeFileSync(resolve(out, 'rapier.wasm'), Buffer.from(hits[0][1], 'base64'));
writeFileSync(resolve(out, 'rapier.mjs'),
  'var module = { exports: {} }; var exports = module.exports;\n' +
  src.replace(WASM_RE, () => 'globalThis.__SUMO_WASM') +
  '\nexport default module.exports;\n');
console.log('server/gen：rapier.wasm と rapier.mjs を作った');
