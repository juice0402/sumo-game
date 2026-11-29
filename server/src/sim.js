// Worker の中の物理：Rapier 決定論版を、import した wasm（WebAssembly.Module）で用意する（server/tools/prep.mjs が gen/ を作る）。
// 勝敗はゲームと同じ src/sim/battle.js の runBout（11/29 の試し：指紋と2700番の結果が node と同じ）
import wasmMod from '../gen/rapier.wasm';
import RAPIER from '../gen/rapier.mjs';
import { setRapier, runBout } from '../../src/sim/battle.js';

let ready = null;
export function initSim() {
  if (!ready) {
    globalThis.__SUMO_WASM = wasmMod;
    ready = RAPIER.init().then(() => { setRapier(RAPIER); });
  }
  return ready;
}
export { runBout };
