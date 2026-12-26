// 力水のしくみ（数字は data/mizu.js）。保存は state.mizu＝{ n：数, at：回復を数えはじめた時刻（ms） }。
// 保存にないとき（はじめての人・このしくみの前から遊んでいる人）は、いっぱいから。
// 時計は端末のもの。時計をもどしたら、そこから数えなおす（ふえない）。進めたぶんは回復する（待てば回復するものなので、守りはここまで）
import { MIZU } from '../data/mizu.js';

const int = (v) => Math.floor(Number(v) || 0);

// 保存から読んだ形をととのえる
export function cleanMizu(m) {
  if (!m || !Number.isFinite(m.n) || !Number.isFinite(m.at)) return { n: MIZU.max, at: 0 };
  return { n: Math.max(0, Math.min(MIZU.max, int(m.n))), at: Math.max(0, int(m.at)) };
}

// いまの数まで進める（回復したぶんを足す）→ { n, next：次の1つまでの ms（いっぱいなら 0）, full：ぜんぶ回復までの ms }
export function mizuNow(st, now) {
  const m = st.mizu = cleanMizu(st.mizu);
  if (m.n >= MIZU.max) { m.n = MIZU.max; m.at = 0; return { n: m.n, next: 0, full: 0 }; }
  if (!(m.at > 0) || now < m.at) m.at = now;   // 時計がもどった・時刻がない → いまから数える
  const got = Math.floor((now - m.at) / MIZU.chargeMs);
  if (got > 0) {
    m.n = Math.min(MIZU.max, m.n + got);
    m.at = m.n >= MIZU.max ? 0 : m.at + got * MIZU.chargeMs;
  }
  if (m.n >= MIZU.max) return { n: m.n, next: 0, full: 0 };
  const next = MIZU.chargeMs - (now - m.at);
  return { n: m.n, next, full: next + (MIZU.max - m.n - 1) * MIZU.chargeMs };
}

// 取組に出られるか（本場所・巡業）
export function mizuCan(st, now) { return mizuNow(st, now).n > 0; }

// 負けて1つ減る。いっぱいから減ったときに、回復を数えはじめる
export function mizuLose(st, now) {
  const cur = mizuNow(st, now), m = st.mizu;
  if (cur.n <= 0) return 0;
  if (m.n >= MIZU.max) m.at = now;
  m.n -= 1;
  return m.n;
}

// ぜんぶ回復（ごほうび動画を見終わったとき）
export function mizuFill(st) { st.mizu = { n: MIZU.max, at: 0 }; }
