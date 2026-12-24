#!/usr/bin/env python3
"""Zählstimmen in voices/ prüfen oder neu erzeugen.

  python3 scripts/stimmen.py pruefen    – bricht ab, wenn ein Wort fehlt, zu kurz oder zu leise ist
  python3 scripts/stimmen.py erzeugen   – braucht espeak-ng, mbrola und die Stimmen de5 de7 de2 us1 us2
"""
import array, base64, io, os, re, subprocess, sys, tempfile, wave

RATE = 16000
DE = 'eins zwei drei vier fünf sechs sieben acht'.split()
EN = 'one two three four five six seven eight'.split()
VOICES = [
    ('de-frau', 'Deutsch – Frau', 'mb-de5', DE), ('de-frau2', 'Deutsch – Frau 2', 'mb-de7', DE),
    ('de-mann', 'Deutsch – Mann', 'mb-de2', DE), ('en-frau', 'Englisch – Frau', 'mb-us1', EN),
    ('en-mann', 'Englisch – Mann', 'mb-us2', EN),
]
FOLDER = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'voices')


def read(data):
    with wave.open(io.BytesIO(data)) as w:
        assert w.getsampwidth() == 2 and w.getnchannels() == 1
        x = array.array('h', w.readframes(w.getnframes()))
        return x, w.getframerate()


def audible(x, sr):
    """Sekunden, in denen wirklich etwas zu hören ist (20-ms-Stücke über 2 % Pegel)."""
    n = sr // 50
    return sum(max(map(abs, x[i:i + n])) > 655 for i in range(0, len(x), n)) / 50


def check():
    bad = 0
    for vid, *_ in VOICES:
        with open(os.path.join(FOLDER, vid + '.js'), encoding='utf-8') as f:
            words = re.findall(r'data:audio/wav;base64,([A-Za-z0-9+/=]+)', f.read())
        res = []
        for u in words:
            x, sr = read(base64.b64decode(u))
            res.append((audible(x, sr), max(map(abs, x))))
        ok = len(res) == 8 and all(a >= 0.12 and p > 12000 for a, p in res)
        bad += not ok
        print(('ok    ' if ok else 'DEFEKT'), vid, ' '.join(f'{a:.2f}s' for a, _ in res))
    if bad:
        sys.exit(f'{bad} Stimme(n) defekt – mit „erzeugen“ neu bauen')


def speak(voice, word):
    with tempfile.TemporaryDirectory() as d:
        a, b = os.path.join(d, 'a.wav'), os.path.join(d, 'b.wav')
        # Schnell sprechen: bei 180 bpm sind zwischen zwei Schlägen nur 0,33 s Platz
        subprocess.run(['espeak-ng', '-v', voice, '-s', '190', '-w', a, word], check=True)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', a, '-ac', '1', '-ar', str(RATE), '-c:a', 'pcm_s16le', b], check=True)
        with open(b, 'rb') as f:
            x, _ = read(f.read())
    peak = max(map(abs, x))
    loud = [i for i, v in enumerate(x) if abs(v) > peak * 0.02]
    x = x[max(0, loud[0] - RATE // 200):loud[-1] + RATE // 50]
    gain, fade, n = 0.89 * 32767 / peak, RATE // 200, len(x)
    y = array.array('h', (int(v * gain * min(1, i / fade, (n - 1 - i) / fade)) for i, v in enumerate(x)))
    out = io.BytesIO()
    with wave.open(out, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(y.tobytes())
    return base64.b64encode(out.getvalue()).decode()


def build():
    for vid, name, voice, words in VOICES:
        lines = ',\n'.join(f'  "data:audio/wav;base64,{speak(voice, w)}"' for w in words)
        with open(os.path.join(FOLDER, vid + '.js'), 'w', encoding='utf-8') as f:
            f.write(f"/* Zählstimme „{name}“ (espeak-ng + MBROLA {voice}) */\n"
                    f"(window.COUNT_VOICES = window.COUNT_VOICES || {{}})['{vid}'] = [\n{lines}\n];\n")
    check()


if __name__ == '__main__':
    {'pruefen': check, 'erzeugen': build}[sys.argv[1] if len(sys.argv) > 1 else 'pruefen']()
