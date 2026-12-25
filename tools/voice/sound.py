"""What is done to a take, and what can be told about it when nobody is there to listen: where there is sound, how high, how bright and how loud the voice is, and whether the words are right."""
import difflib
import re
import subprocess
from math import gcd

import numpy as np
import soundfile as sf
from scipy.ndimage import minimum_filter1d
from scipy.signal import butter, resample_poly, sosfiltfilt

RATE = 44100
STEP = 0.005  # seconds between two looks at how loud it is
QUIET = -40  # dB under the loud parts: less than this is a pause
BEFORE, AFTER = 0.040, 0.165  # seconds of quiet that a recording begins and ends with
LUFS, TOP = -18, -3  # how loud every recording is, and its highest peak in dB before it is encoded, which can add nearly 1


def read(path):
  x, rate = sf.read(path, dtype="float32", always_2d=True)
  return x.mean(1), rate


def at(x, rate, to):
  """The same sound at another rate."""
  g = gcd(rate, to)
  return x if rate == to else resample_poly(x, to // g, rate // g).astype("float32")


def level(x, rate):
  """How loud it is every [STEP], in dB against its own loud parts."""
  n = int(0.010 * rate)
  sums = np.concatenate([[0], np.cumsum(x.astype("f8") ** 2)])
  i = (np.arange(0, (len(x) - n) / rate, STEP) * rate).astype(int)
  dB = 10 * np.log10((sums[i + n] - sums[i]) / n + 1e-12)
  return dB - np.percentile(dB, 95)


def runs(flags):
  """[(first, after the last)] of each run of true ones."""
  edges = np.flatnonzero(np.diff(np.concatenate([[0], np.asarray(flags, int), [0]])))
  return list(zip(edges[::2].tolist(), edges[1::2].tolist()))


def pitch(x, rate, low=65, high=450, sure=0.18):
  """[(second, Hz)] of the voiced moments, 100 a second, by YIN: the shortest shift at which the sound is nearly the same again."""
  y, r = at(x, rate, 16000), 16000
  n, least, most = int(0.040 * r), r // high, r // low
  i = np.arange(0, len(y) - n - most, r // 100)
  w = np.lib.stride_tricks.sliding_window_view(y, n + most)[i]
  loud = np.sqrt((w[:, :n] ** 2).mean(1)) > 0.15 * np.sqrt((y ** 2).mean())
  i, w = i[loud], w[loud]
  same = np.fft.irfft(np.fft.rfft(w, 2048) * np.conj(np.fft.rfft(w[:, :n], 2048)), 2048)[:, : most + 1]
  power = np.concatenate([np.zeros((len(w), 1)), np.cumsum(w.astype("f8") ** 2, 1)], 1)
  power = power[:, n : n + most + 1] - power[:, : most + 1]
  off = np.maximum(power[:, :1] + power - 2 * same, 0)
  off = np.concatenate([np.ones((len(w), 1)), off[:, 1:] * np.arange(1, most + 1) / np.maximum(np.cumsum(off[:, 1:], 1), 1e-9)], 1)
  out = []
  for t, m in zip(i / r + 0.020, off):
    k = least + int(np.argmax(m[least:most] < sure))
    if m[k] >= sure:
      continue
    while k + 1 < most and m[k + 1] < m[k]:
      k += 1
    bend = m[k - 1] - 2 * m[k] + m[k + 1]
    out.append((t, r / (k + (0.5 * (m[k - 1] - m[k + 1]) / bend if bend > 1e-9 else 0))))
  return np.array(out).reshape(-1, 2)


def tones(hz, base):
  """How far that is from [base], in semitones."""
  return 12 * np.log2(np.asarray(hz) / base)


def bands(n=26, size=1024, rate=16000, low=100, high=7600):
  mel = lambda f: 2595 * np.log10(1 + f / 700)
  q = 700 * (10 ** (np.linspace(mel(low), mel(high), n + 2) / 2595) - 1)
  f = np.fft.rfftfreq(size, 1 / rate)
  return np.array([np.clip(np.minimum((f - a) / (b - a), (c - f) / (c - b)), 0, None) for a, b, c in zip(q, q[1:], q[2:])])


BANDS = bands()


def colour(x, rate, voiced):
  """The mean spectrum of the voiced moments in 26 bands, in dB, without how loud it is: who is speaking, how brightly, and how close to the microphone."""
  y = at(x, rate, 16000)
  i = (np.asarray(voiced) * 16000).astype(int)
  i = i[(i >= 512) & (i + 512 <= len(y))]
  w = np.lib.stride_tricks.sliding_window_view(y, 1024)[i - 512] * np.hanning(1024)
  c = 10 * np.log10((np.abs(np.fft.rfft(w)) ** 2 @ BANDS.T).mean(0) + 1e-9)
  return c - c.mean()


def loudness(x, rate):
  """(LUFS, the highest peak in dB), as ffmpeg measures them."""
  meter = ["ffmpeg", "-hide_banner", "-f", "f32le", "-ar", str(rate), "-ac", "1", "-i", "-", "-af", "ebur128=peak=true", "-f", "null", "-"]
  says = subprocess.run(meter, input=x.astype("<f4").tobytes(), capture_output=True, check=True).stderr.decode()
  return tuple(float(re.findall(rf"{name}:\s+(\S+) ", says)[-1]) for name in ("I", "Peak"))


def tamed(x, rate, top):
  """The same sound with the few peaks above [top] turned down, a few milliseconds around each, so gently that it is not heard."""
  n = int(0.006 * rate)
  w = np.hanning(2 * n + 3)[1:-1]
  # a loudspeaker fills in between the samples, and can go higher than any of them
  peaks = np.abs(resample_poly(x, 4, 1)).reshape(-1, 4).max(1)
  least = minimum_filter1d(np.minimum(1, top / np.maximum(peaks, 1e-9)), 2 * n + 1, mode="nearest")
  return (x * np.convolve(np.pad(least, n, mode="edge"), w / w.sum(), "valid")).astype("float32")


def finish(take, mp3, **tags):
  """Makes a recording of a take: cut to the words, as loud as all the others, and encoded. Says what cannot be mended."""
  x, rate = read(take)
  # nearly all of the background is a rumble far below the voice
  low = 0.65 * np.percentile(pitch(x, rate)[:, 1], 5)
  x = at(sosfiltfilt(butter(4, low, "high", fs=rate, output="sos"), x).astype("float32"), rate, RATE)
  dB = level(x, RATE)
  wrong = [f"it {verb} in the middle of a sound" for verb, edge in (("begins", dB[:2]), ("ends", dB[-2:])) if edge.max() > -30]

  # a short sound that stands alone before the first word or after the last is a tongue or a pair of lips, not a letter
  on = runs(dB > QUIET)
  while len(on) > 1 and on[0][1] - on[0][0] <= 0.03 / STEP and on[1][0] - on[0][1] >= 0.06 / STEP:
    on.pop(0)
  while len(on) > 1 and on[-1][1] - on[-1][0] <= 0.10 / STEP and on[-1][0] - on[-2][1] >= 0.12 / STEP:
    on.pop()
  a, b = int((on[0][0] * STEP - BEFORE) * RATE), int((on[-1][1] * STEP + AFTER) * RATE)
  x = np.pad(x, (max(0, -a), max(0, b - len(x))))[max(0, a) : b + max(0, -a)]
  for n, part in ((int(0.010 * RATE), x), (int(0.080 * RATE), x[::-1])):
    part[:n] *= np.sin(np.linspace(0, np.pi / 2, n)) ** 2

  # (turning its peaks down makes it a little quieter, so it takes a few goes)
  gain, y = 1.0, x
  for _ in range(4):
    gain *= 10 ** ((LUFS - loudness(y, RATE)[0]) / 20)
    y = tamed(x * gain, RATE, 10 ** (TOP / 20))
  told = [w for k, v in tags.items() for w in ("-metadata", f"{k}={v}")]
  encoder = ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", "64k", "-compression_level", "0", *told, str(mp3)]
  # (this encoder makes everything 5 % quieter, so that nothing is too loud for it)
  subprocess.run(encoder, input=(y / 0.95).astype("<f4").tobytes(), check=True)
  return wrong


def measure(path):
  """What there is to know about a recording as it will be played."""
  x, rate = read(path)
  dB, p = level(x, rate), pitch(x, rate)
  on = runs(dB > QUIET)
  first, last = on[0][0] * STEP, on[-1][1] * STEP
  usual = float(np.median(p[:, 1]))
  lufs, peak = loudness(x, rate)
  return dict(
    before=first,
    after=len(x) / rate - last,
    seconds=last - first,
    pitch=usual,
    lively=float(tones(p[:, 1], usual).std()),
    colour=colour(x, rate, p[:, 0]),
    lufs=lufs,
    peak=peak,
    pauses=[(a * STEP, b * STEP) for (_, a), (b, _) in zip(on, on[1:])],
    # the last letter of a word comes within a tenth of a second, so what is short and further from any other sound is a click
    clicks=[round(b * STEP, 2) for (_, a), (b, c), (d, _) in zip(on, on[1:], on[2:]) if (c - b) * STEP <= 0.03 and min(b - a, d - c) * STEP >= 0.1 and dB[b:c].max() > -35],
    # how loud the voice still is in the last third of a second
    end=float(dB[max(0, on[-1][1] - int(0.3 / STEP)) : on[-1][1]].max()),
    last=last,
  )


ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
TENS = "zero ten twenty thirty forty fifty sixty seventy eighty ninety".split()
# what is spelled for the speaker (spoken.json), or in British English, and how the recogniser writes the same sounds
SAME = {"reed": "read", "red": "read", "bajaaj": "bajaj", "judgement": "judgment", "neighbourhood": "neighborhood", "labelled": "labeled"}


def number(n):
  if n < 20:
    return ONES[n]
  if n < 100:
    return TENS[n // 10] + (" " + ONES[n % 10] if n % 10 else "")
  size, name = next(s for s in ((10**6, "million"), (1000, "thousand"), (100, "hundred")) if n >= s[0])
  return f"{number(n // size)} {name}" + (" " + number(n % size) if n % size else "")


def letters(text):
  """Words as nothing but their letters, with the numbers written out, so that "50,000" and "fifty thousand", or "J W T" and "JWT", are the same."""
  t = text.lower().replace("é", "e").replace("%", " percent ").replace("&", " and ")
  t = re.sub(r"(?<=\d) ?,(?=\d{3})", "", t)
  t = re.sub(r"(\d*) ?\.(\d+)", lambda m: f" {number(int(m[1])) if m[1].strip('0') else ''} point {' '.join(ONES[int(d)] for d in m[2])} ", t)
  t = re.sub(r"\d+", lambda m: f" {number(int(m[0]))} ", t)
  t = " ".join(SAME.get(w, w) for w in re.sub(r"[^a-z ]+", "", t).split())
  return re.sub(r"\b(a|one) (?=hundred|thousand)|(?<=hundred) and(?= )", "", t).replace(" ", "")


def differs(want, heard):
  """[(what was to be said, what was heard)] where they are not the same, in letters."""
  a, b = letters(want), letters(heard)
  return [(a[i:j], b[k:l]) for op, i, j, k, l in difflib.SequenceMatcher(None, a, b, False).get_opcodes() if op != "equal"]


def syllables(text):
  """About how many there are. (Nobody speaks the last e of "service", or the one of "learned".)"""
  words = [re.sub(r"(?<=[^aeiouyl])e$|(?<=[^aeiouytd])ed$", "", w) for w in re.findall(r"[a-zé]+", text.lower())]
  return sum(3 if w == "w" else max(1, len(re.findall(r"[aeiouyé]+", w))) for w in words)


def after_name(say, heard, pauses):
  """The seconds of quiet after the first sentence, which mostly is the name of a part: "Calls. Synchronous calls ..." must not become "Calls synchronous calls"."""
  name, *rest = re.split(r"(?<=\w)\. ", say, maxsplit=1)
  if not rest:
    return 1
  n = 0
  for (word, _, end, _), (_, start, _, _) in zip(heard, heard[1:]):
    n += len(letters(word))
    if n >= len(letters(name)):
      return max((b - a for a, b in pauses if a < start + 0.1 and b > end - 0.1), default=0)
  return 0


def judge(mp3, say, heard, usual, wrong):
  """A recording measured, and held against what was to be said and how the voice usually is: what is wrong with it, and as [cost] how it compares with other takes of the same words."""
  m = measure(mp3)
  off = float(tones(m["pitch"], usual["pitch"]))
  pace = syllables(say) / m["seconds"]
  wrong = wrong + [f"a click at {t} s" for t in m["clicks"]]
  if heard is not None:
    wrong += [f'it sounds like "{b}" where "{a}" should be' for a, b in differs(say, " ".join(w[0] for w in heard))]
    if heard and m["last"] - heard[-1][2] > 0.5:
      wrong.append("there is something after the last word")
  if m["end"] < -20:
    wrong.append("the last word can hardly be heard")
  if not 3.3 <= pace <= 5.3:
    wrong.append(f"it is too {'slow' if pace < 4 else 'fast'}, {pace:.1f} syllables a second")
  if abs(off) > 3:
    wrong.append(f"it is {abs(off):.1f} semitones {'above' if off > 0 else 'below'} the usual voice")
  pause = max([b - a for a, b in m["pauses"]], default=0)
  if pause > 0.9:
    wrong.append(f"it stops for {pause:.1f} s")
  after = after_name(say, heard, m["pauses"]) if heard else 1
  if after < 0.15:
    wrong.append("there is no pause after the name")
  colour_off = float(np.sqrt(((m["colour"] - usual["colour"]) ** 2).mean()))
  doubt = 1 - sum(w[3] for w in heard) / len(heard) if heard else 0
  cost = 10 * len(wrong) + abs(off) + abs(pace - 4.4) + 6 * max(0, 0.3 - after) + 0.5 * max(0, colour_off - 2) + max(0, 2.5 - m["lively"]) + 3 * doubt
  return dict(m, file=str(mp3), heard=heard, wrong=wrong, cost=cost)
