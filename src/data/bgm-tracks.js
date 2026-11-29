// tools/bgm_import.py が作る（手で直さない）。name＝media/bgm の名前・samples＝ループ1回の長さ（44.1kHz）・
// gain＝-14 LUFS にそろえる倍率・from＝koe-irai の out/sumo/ のもと・sec＝ループの秒
export const TRACKS = {
  heya: [
    { name: 'heya-1', samples: 2582071, gain: 0.851, from: 'heya/heya-full_loop.mp3', sec: 58.55 },
    { name: 'heya-2', samples: 2581494, gain: 0.871, from: 'heya/heya-full_2_loop.mp3', sec: 58.537 },
  ],
  mae: [
    { name: 'mae-1', samples: 2822399, gain: 0.75, from: 'mae/mae-full_loop.mp3', sec: 64 },
    { name: 'mae-2', samples: 2473900, gain: 0.767, from: 'mae/mae-full_2_loop.mp3', sec: 56.098 },
  ],
  kiri: [
    { name: 'kiri-1', samples: 2860496, gain: 0.804, from: 'kiri/kiri-full_loop.mp3', sec: 64.864 },
    { name: 'kiri-2', samples: 2792905, gain: 0.684, from: 'kiri/kiri-full_2_loop.mp3', sec: 63.331 },
  ],
  tori: [
    { name: 'tori-01', samples: 1021849, gain: 0.851, from: 'tori/tori-c_loop.mp3', sec: 23.171 },
    { name: 'tori-02', samples: 846608, gain: 0.7, from: 'tori/tori-c2_loop.mp3', sec: 19.197 },
    { name: 'tori-03', samples: 604790, gain: 0.589, from: 'tori/tori-c3_loop.mp3', sec: 13.714 },
    { name: 'tori-04', samples: 729808, gain: 0.832, from: 'tori/tori-c4_loop.mp3', sec: 16.549 },
    { name: 'tori-05', samples: 682736, gain: 0.851, from: 'tori/tori-c5_loop.mp3', sec: 15.482 },
    { name: 'tori-06', samples: 613815, gain: 0.891, from: 'tori/tori-c6_loop.mp3', sec: 13.919 },
    { name: 'tori-07', samples: 572135, gain: 0.776, from: 'tori/tori-c7_loop.mp3', sec: 12.974 },
    { name: 'tori-08', samples: 629456, gain: 0.832, from: 'tori/tori-c8_loop.mp3', sec: 14.273 },
    { name: 'tori-09', samples: 627248, gain: 0.794, from: 'tori/tori-c9_loop.mp3', sec: 14.223 },
    { name: 'tori-10', samples: 611936, gain: 0.733, from: 'tori/tori-c10_loop.mp3', sec: 13.876 },
    { name: 'tori-11', samples: 614902, gain: 0.708, from: 'tori/tori-c11_loop.mp3', sec: 13.943 },
    { name: 'tori-12', samples: 643587, gain: 0.804, from: 'tori/tori-c12_loop.mp3', sec: 14.594 },
  ],
  fuku: [
    { name: 'fuku-1', samples: 677374, gain: 0.708, from: 'fuku/fuku-b_loop.mp3', sec: 15.36 },
    { name: 'fuku-2', samples: 705522, gain: 0.841, from: 'fuku/fuku-b2_loop.mp3', sec: 15.998 },
    { name: 'fuku-3', samples: 651345, gain: 0.646, from: 'fuku/fuku-b3_loop.mp3', sec: 14.77 },
  ],
};
