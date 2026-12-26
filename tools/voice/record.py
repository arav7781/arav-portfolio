"""Records what SAITAMA says word for word the same each time, in a voice that a model on this Mac makes.

  python3 tools/voice/record.py

It speaks each line that has no recording a few times over, measures every take in the form in which it will be played,
and keeps the best one. README.md says the rest.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import zlib
from collections import Counter
from pathlib import Path

sys.dont_write_bytecode = True  # (nothing but the tool itself in its folder)
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
FILM = "~/Downloads/DawaJaanch/launch/blender/work/voice"  # the StripCheck film, where the model is

# Ten seconds of each voice, for the model to go on from. It made both voices up itself, from a description, for that film: they are nobody's.
# It pauses for as long as the voice does there, so the woman's three pauses are made longer than they were, for a rest after the name of a part.
WORDS = "So, here is a thing I didn't know. In one month, two hundred and eighty-seven medicine batches failed lab tests in India. And most of us never check. So tell me, is yours one of them?"
VOICES = {"woman": (HERE / "woman.flac", WORDS), "man": (HERE / "man.flac", WORDS)}


def options():
  p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
  p.add_argument("--voice", help='"woman", "man", or a recording of some ten seconds of any voice, with --words. All lines are recorded again if it is another voice than they have. Default: the voice that they have, or else the woman')
  p.add_argument("--words", help="what is said in that recording, word for word")
  p.add_argument("--only", metavar="KEYS", help="only these lines (their keys, with commas between them), whether they have a recording or not, and from new takes")
  p.add_argument("--takes", type=int, default=3, help="how often each line is spoken at first (default: 3). One that is not right yet is spoken up to six times more")
  p.add_argument("--model", default=f"{FILM}/model", help="the folder of VoxCPM2 (default: %(default)s)")
  p.add_argument("--env", default=f"{FILM}/v", help="the Python environment that the model runs in (default: %(default)s)")
  p.add_argument("--ears", default="~/ears", help="a Python environment with faster-whisper, which writes down what it hears (default: %(default)s)")
  p.add_argument("--work", default=f"{tempfile.gettempdir()}/saitama-voice", help="where the takes are kept, so that this can be stopped and go on later (default: %(default)s)")
  p.add_argument("--out", help="a folder for the recordings and their list, to try something out. Default: the site's own, public/voice and content/voice.json")
  return p.parse_args()


def speak():
  """Speaks what it is asked for. This alone loads the model, in a process of its own, so that all of its memory is given back when it ends."""
  import mlx.core as mx
  import mlx.nn as nn
  import numpy as np
  import soundfile as sf
  from mlx_audio.tts.utils import load

  asked = json.load(sys.stdin)
  mx.set_cache_limit(512 * 1024 * 1024)
  model = load(asked["model"], lazy=True)
  # with 8 bits for each of its numbers instead of 16 it sounds the same, and needs 6 GB instead of 9
  nn.quantize(model, 64, 8, class_predicate=lambda _, m: hasattr(m, "to_quantized") and m.weight.shape[-1] % 64 == 0)
  mx.eval(model.parameters())
  # The reference is the voice to speak in, as in the film, and also what has just been said. It goes on from there, so that even a
  # short line has the pitch and the pace of the others, and none of them begins in the middle of a sound.
  voice = dict(ref_audio=asked["reference"], prompt_audio=asked["reference"], prompt_text=asked["words"] + " ")
  for i, job in enumerate(asked["jobs"], 1):
    start = time.time()
    mx.random.seed(job["seed"])
    # (one that does not come to an end is given up, at far more than anybody needs for these words)
    parts = list(model.generate(text=job["say"], inference_timesteps=16, cfg_value=2.0, max_tokens=30 + 5 * len(job["say"].split()), **voice))
    x, rate = np.concatenate([np.array(p.audio).reshape(-1) for p in parts]), parts[0].sample_rate
    sf.write(job["file"] + ".part", x, rate, subtype="PCM_24", format="WAV")
    os.replace(job["file"] + ".part", job["file"])
    print(f"  {i}/{len(asked['jobs'])}  {Path(job['file']).stem}  {len(x) / rate:.1f} s in {time.time() - start:.0f} s, {mx.get_peak_memory() / 1e9:.1f} GB  {job['say'][:60]}", flush=True)
    del parts
    mx.clear_cache()


def hear():
  """Writes down what it hears in each recording, with the time and the certainty of each word. Runs in the recogniser's environment."""
  import numpy as np
  import sound as S
  from faster_whisper import WhisperModel

  ears = WhisperModel("small.en", device="cpu", compute_type="int8", cpu_threads=4)
  for f in json.load(sys.stdin):
    # (a word right at the edge is easily missed, so it gets some quiet around it)
    x = np.pad(S.at(*S.read(f), 16000), (4800, 8000))
    parts, _ = ears.transcribe(x, language="en", beam_size=5, word_timestamps=True, condition_on_previous_text=False)
    words = [(w.word.strip(), round(w.start - 0.3, 2), round(w.end - 0.3, 2), round(w.probability, 2)) for p in parts for w in p.words]
    Path(f).with_suffix(".json").write_text(json.dumps(words))


def tags(mp3):
  """What a recording says of itself: its words as they were spoken, and the voice."""
  told = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format_tags=title,artist", "-of", "json", str(mp3)])
  told = json.loads(told)["format"].get("tags", {})
  return told.get("title"), told.get("artist")


def main():
  a = options()
  env = Path(a.env).expanduser()
  if Path(sys.prefix).resolve() != env.resolve():
    # any Python can start this, and it goes on in the one that has what it needs
    if not (env / "bin/python").exists():
      sys.exit(f"There is no Python environment in {env}. README.md says how to make one, and --env where it is.")
    os.execv(env / "bin/python", [str(env / "bin/python"), *sys.argv])
  os.environ |= {"HF_HUB_OFFLINE": os.environ.get("HF_HUB_OFFLINE", "1"), "TRANSFORMERS_VERBOSITY": "error"}
  os.nice(5)
  import sound as S

  ears = Path(a.ears).expanduser() / "bin/python"
  if not ears.exists():
    ears = None
    print(f"There is no recogniser in {a.ears}, so nobody checks the words. README.md says how to get one.")
  spoken = json.loads((HERE / "spoken.json").read_text())
  stops = json.loads(subprocess.check_output(["node", str(HERE / "lines.mjs")]))
  lines = {line["key"]: line["line"] for stop in stops for line in stop}

  out = Path(a.out).expanduser() if a.out else ROOT / "public/voice"
  listed = out / "voice.json" if a.out else ROOT / "content/voice.json"
  out.mkdir(parents=True, exist_ok=True)
  have = {f.stem: tags(f) for f in out.glob("*.mp3")}
  who = a.voice or next((v for v, _ in Counter(v for _, v in have.values()).most_common(1)), "woman")
  name = Path(who).stem
  reference, words = VOICES.get(who, (Path(who).expanduser().resolve(), a.words))
  if not reference.is_file() or not words:
    sys.exit(f'The voice "{who}" is not known here. Give a recording of it with --voice, and what is said in it with --words.')
  usual = S.measure(reference)

  work = Path(a.work).expanduser() / name
  work.mkdir(parents=True, exist_ok=True)
  todo = {}
  for key in a.only.split(",") if a.only else lines:
    say = spoken.get(lines[key], lines[key])
    if a.only or have.get(key) != (say, name):
      stem = f"{key}-{zlib.crc32(say.encode()):08x}"
      before = [int(f.stem.rsplit("-", 1)[1]) for f in work.glob(f"{stem}-*.wav")] if a.only else []
      todo[key] = dict(say=say, stem=stem, last=max(before, default=0), takes=[])

  done = {}
  for more in (a.takes, 2, 2, 2):
    if not todo:
      break
    new = []
    # each line once before any line twice, so that whenever this is stopped there is something of all of them
    for _ in range(more):
      for t in todo.values():
        t["last"] += 1
        new.append((t, work / f"{t['stem']}-{t['last']}.wav"))
    jobs = [dict(file=str(f), say=t["say"], seed=time.time_ns() % 2**31 + i) for i, (t, f) in enumerate(new) if not f.exists()]
    if jobs:
      print(f"Speaking {len(jobs)} takes of {len(todo)} lines ({name}).", flush=True)
      asked = dict(model=str(Path(a.model).expanduser()), reference=str(reference), words=words, jobs=jobs)
      subprocess.run([sys.executable, __file__, "speak"], input=json.dumps(asked), text=True, check=True)

    print(f"Measuring {len(new)} takes.", flush=True)
    wrong = [S.finish(f, f.with_suffix(".mp3"), title=t["say"], artist=name, comment="A synthetic voice (VoxCPM2)") for t, f in new]
    unheard = [str(f.with_suffix(".mp3")) for _, f in new if not f.with_suffix(".json").exists()]
    if ears and unheard:
      subprocess.run([str(ears), __file__, "hear"], input=json.dumps(unheard), text=True, check=True)
    for (t, f), w in zip(new, wrong):
      heard = json.loads(f.with_suffix(".json").read_text()) if ears else None
      t["takes"].append(S.judge(f.with_suffix(".mp3"), t["say"], heard, usual, w))

    for key, t in todo.items():
      done[key] = min(t["takes"], key=lambda m: m["cost"])
      shutil.copyfile(done[key]["file"], out / f"{key}.mp3")
    for f in out.glob("*.mp3"):
      if f.stem not in lines:
        f.unlink()
    listed.write_text(json.dumps(sorted(f.stem for f in out.glob("*.mp3")), indent=2) + "\n")
    todo = {key: t for key, t in todo.items() if done[key]["wrong"]}

  for key, m in done.items():
    print(f"{key:12s} {m['seconds']:5.1f} s  {m['pitch']:3.0f} Hz  {lines[key]}" + "".join(f"\n{'':30s}! {w}" for w in m["wrong"]))
  print(f"{len(done)} recorded. {len(list(out.glob('*.mp3')))} of {len(lines)} lines have a recording.")
  if todo:
    print("There is a doubt about these, so listen to them yourself:", *(str(out / f"{key}.mp3") for key in todo), sep="\n  ")


if __name__ == "__main__":
  {"speak": speak, "hear": hear}.get(sys.argv[1] if len(sys.argv) > 1 else "", main)()
