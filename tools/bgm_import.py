#!/usr/bin/env python3
# BGM を koe-irai から取りこむ（11/30）：python3 -I tools/bgm_import.py --koe <koe-irai のフォルダ>
#   koe-irai の out/sumo/<場面>/ の「つなぎ目のないループ版」（<id>_loop.mp3・Lyria の曲から loop.py が作った）を
#   media/bgm/<場面>-<番号>.mp3 にそのまま写し（作りなおさない）、大きさ（ffmpeg の ebur128 で LUFS）をはかって
#   src/data/bgm-tracks.js（ループの長さ samples・-14 LUFS にそろえる倍率 gain）を書く。どの曲を使うかは下の PICK。
import argparse, json, re, shutil, subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# 場面 → koe-irai の依頼書（out/sumo/<set>/）の、使う曲の id（11/30 しょーくん「①部屋 C・①勝負前 B・②取組 C・③力士 A・④福箱 B」）
PICK = {
    'heya': ('heya', ['heya-full']),                 # 2分の曲を2本（takes 2）
    'mae': ('mae', ['mae-full']),
    'kiri': ('kiri', ['kiri-full']),
    'tori': ('tori', ['tori-c'] + [f'tori-c{i}' for i in range(2, 13)]),   # 30秒の曲 12本
    'fuku': ('fuku', ['fuku-b', 'fuku-b2', 'fuku-b3']),
}
TARGET = -14.0


def lufs(path):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(path), '-af', 'ebur128', '-f', 'null', '-'],
                       capture_output=True, text=True)
    m = re.findall(r'^\s+I:\s+(-?[\d.]+) LUFS', r.stderr, re.M)
    return float(m[-1]) if m else TARGET


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--koe', required=True)
    a = ap.parse_args()
    koe = Path(a.koe)
    out = ROOT / 'media' / 'bgm'
    out.mkdir(parents=True, exist_ok=True)
    for f in out.glob('*.mp3'):
        f.unlink()
    tracks = {}
    for scene, (set_, ids) in PICK.items():
        man = json.loads((koe / 'out' / 'sumo' / set_ / 'manifest.json').read_text())
        songs = {s['id']: s for s in man['songs']}
        tracks[scene] = []
        for id_ in ids:
            s = songs.get(id_)
            if not s:
                print('ない曲：', scene, id_)
                continue
            for t in s.get('takes', []):
                lp = t.get('loop')
                if not lp:
                    continue
                n = len(tracks[scene]) + 1
                name = f'{scene}-{n:02d}' if scene == 'tori' else f'{scene}-{n}'
                src = koe / 'out' / 'sumo' / set_ / lp['file']
                shutil.copy(src, out / f'{name}.mp3')
                l = lufs(src)
                tracks[scene].append({'name': name, 'samples': lp['samples'], 'gain': round(10 ** ((TARGET - l) / 20), 3),
                                      'from': f"{set_}/{lp['file']}", 'sec': lp['seconds'], 'lufs': l})
    lines = ['// tools/bgm_import.py が作る（手で直さない）。name＝media/bgm の名前・samples＝ループ1回の長さ（44.1kHz）・',
             '// gain＝-14 LUFS にそろえる倍率・from＝koe-irai の out/sumo/ のもと・sec＝ループの秒',
             'export const TRACKS = {']
    for scene, ts in tracks.items():
        lines.append(f'  {scene}: [')
        for t in ts:
            lines.append(f"    {{ name: '{t['name']}', samples: {t['samples']}, gain: {t['gain']}, from: '{t['from']}', sec: {t['sec']} }},")
        lines.append('  ],')
    lines.append('};')
    (ROOT / 'src' / 'data' / 'bgm-tracks.js').write_text('\n'.join(lines) + '\n')
    total = sum(f.stat().st_size for f in out.glob('*.mp3'))
    for scene, ts in tracks.items():
        print(scene, len(ts), '曲', ' '.join(f"{t['name']}:{t['sec']:.1f}s/{t['lufs']:.1f}" for t in ts))
    print(f'media/bgm {len(list(out.glob("*.mp3")))}こ {total / 1e6:.2f}MB')


if __name__ == '__main__':
    main()
