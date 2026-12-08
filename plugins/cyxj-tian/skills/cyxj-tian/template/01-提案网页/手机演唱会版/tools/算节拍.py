#!/usr/bin/env python3
"""离线算节拍点:把背景乐和几首试听歌的拍点、重拍、每拍响度算好,写成 assets/beats.js。

网页默认静音,画面靠这份提前算好的拍点踩拍,所以不用现场分析声音。
用法(在 手机演唱会版/ 目录里跑):
  python3 tools/算节拍.py            装了 librosa 就按真歌算;没装就按固定 120 BPM 出通用拍点
  python3 tools/算节拍.py --bpm 120  不分析声音,直接按固定 BPM 出拍点(占位音频就是 120 BPM)
换歌或加歌:改下面 SONGS 列表,名字要和 index.html 里 .trk 的 data-song 对上;背景乐固定叫 bgm。
"""
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)  # 手机演唱会版/
SONGS = {
    # 名字: (相对 手机演唱会版/ 的路径, 文件不在时按多少秒出固定拍点)
    "bgm": ("../bgm.mp3", 60),  # 背景乐:和首屏同一首,首屏一路放下来不断
    "歌曲A": ("assets/audio/歌曲A.mp3", 30),
    "歌曲B": ("assets/audio/歌曲B.mp3", 30),
    "歌曲C": ("assets/audio/歌曲C.mp3", 30),
}


def duration_of(path, fallback):
    """用 ffprobe 读时长;文件不在或读不出来就用默认秒数"""
    if not os.path.exists(path):
        return float(fallback)
    try:
        out = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
            capture_output=True, text=True, check=True,
        ).stdout.strip()
        return float(out)
    except Exception:
        return float(fallback)


def fixed(path, fallback, bpm):
    """固定 BPM 的通用拍点:从 0 秒起每拍一下,每 4 拍第 1 拍是重拍(力度 1),其余 0.6"""
    dur = duration_of(path, fallback)
    step = 60.0 / bpm
    n = int(dur / step)
    beats = [round(i * step, 3) for i in range(n)]
    return {
        "dur": round(dur, 3),
        "bpm": float(bpm),
        "beats": beats,
        "power": [1.0 if i % 4 == 0 else 0.6 for i in range(n)],
        "downs": beats[::4],
    }


def analyse(path):
    import librosa
    import numpy as np

    y, sr = librosa.load(path, sr=22050, mono=True)
    dur = len(y) / sr
    onset = librosa.onset.onset_strength(y=y, sr=sr)
    tempo, frames = librosa.beat.beat_track(onset_envelope=onset, sr=sr, units="frames")
    times = librosa.frames_to_time(frames, sr=sr)
    # 每拍的力度 = 该拍附近的起音强度,归一到 0–1,用来决定画面跳多大
    strength = onset[np.clip(frames, 0, len(onset) - 1)]
    strength = strength / (strength.max() or 1)
    # 重拍:按 4/4 拍,取每 4 拍里平均最响的那个相位当「第 1 拍」
    phase = int(np.argmax([strength[i::4].mean() if len(strength[i::4]) else 0 for i in range(4)]))
    downs = [round(float(t), 3) for i, t in enumerate(times) if (i - phase) % 4 == 0]
    return {
        "dur": round(float(dur), 3),
        "bpm": round(float(np.atleast_1d(tempo)[0]), 1),
        "beats": [round(float(t), 3) for t in times],
        "power": [round(float(s), 2) for s in strength],
        "downs": downs,
    }


def main():
    bpm = None
    if "--bpm" in sys.argv:
        bpm = float(sys.argv[sys.argv.index("--bpm") + 1])
    else:
        try:
            import librosa  # noqa: F401
        except ImportError:
            print("没装 librosa,按固定 120 BPM 出通用拍点(要按真歌算:pip3 install librosa)")
            bpm = 120.0
    out = {}
    for name, (rel, fallback) in SONGS.items():
        p = os.path.normpath(os.path.join(ROOT, rel))
        if bpm is None and os.path.exists(p):
            out[name] = analyse(p)
        else:
            out[name] = fixed(p, fallback, bpm or 120.0)
        print(f"{name}: {out[name]['bpm']} BPM · {len(out[name]['beats'])} 拍 · {out[name]['dur']} 秒")
    os.makedirs(os.path.join(ROOT, "assets"), exist_ok=True)
    with open(os.path.join(ROOT, "assets", "beats.js"), "w", encoding="utf-8") as f:
        f.write("/* 由 tools/算节拍.py 生成,别手改。拍点单位:秒 */\nwindow.BEATS = ")
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")


if __name__ == "__main__":
    main()
