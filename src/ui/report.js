// 通報のシート（#34・s-report）：取組の結果・帳面のリプレイの「通報」から。形がへん／名前がへん／ブロックだけ。
// 通報した部屋の力士とは、もう当たらない（サーバーがブロックもする）。相手が CPU でも同じ返事（CPU だとわからないように）
import { T } from '../data/text.js';
import { report, block } from '../net/api.js';

export function initReport({ state, save }) {
  const $ = (id) => document.getElementById(id);
  const sheet = $('s-report'), msg = $('rp-msg');
  const btns = ['rp-shape', 'rp-name', 'rp-block'].map($);
  let boutId = null, busy = false, done = false;
  const say = (t, warn = false) => { msg.textContent = t || ''; msg.classList.toggle('warn', warn); };
  const lock = (on) => btns.forEach((b) => { b.disabled = on; });

  async function act(kind) {
    if (busy || done || boutId == null) return;
    busy = true;
    lock(true);
    try {
      if (kind === 'block') await block(state, save, boutId);
      else await report(state, save, boutId, kind);
      done = true;
      say(kind === 'block' ? T.rep.block : T.rep.shape);
    } catch (e) {
      say(T.rep.fail, true);
      lock(false);
    }
    busy = false;
  }
  $('rp-shape').addEventListener('click', () => act('shape'));
  $('rp-name').addEventListener('click', () => act('name'));
  $('rp-block').addEventListener('click', () => act('block'));
  $('rp-close').addEventListener('click', () => { sheet.hidden = true; });

  return {
    open(id) { boutId = id; busy = false; done = false; say(''); lock(false); sheet.hidden = false; },
    close() { sheet.hidden = true; },
  };
}
