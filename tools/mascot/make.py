"""Builds the mascot, and everything of it that the page loads.

  python3 tools/mascot/make.py

README.md says the rest.
"""
import argparse
import os
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
STEPS = "cloth model print light grade stills".split()
# what a still picture shows, in millimetres from between its feet (app/hero.css and components/site/crew know this too)
STILL = ["win=-540,540,-50,1310", "eye=0,-4300,1250", "wide=580", "n=128", "noise=0.01", "turns=torso:0,0.10,0"]


def options():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--only", metavar="STEP", nargs="+", choices=STEPS, help="take only these steps: " + ", ".join(STEPS))
    p.add_argument("--picture", metavar="FILE", help="none of that: one large picture of it, as in a studio")
    p.add_argument("--of", metavar="WHAT", default="", help='how it is to be in that picture: "light=day yaw=0.4 winter=0" (scene.py says what there is)')
    p.add_argument("--env", default="~/Downloads/DawaJaanch/launch/blender/work/v", help="the Python environment with Blender in it (default: %(default)s)")
    p.add_argument("--work", default=f"{tempfile.gettempdir()}/mascot", help="where the jersey is kept (default: %(default)s)")
    return p.parse_args()


def main():
    o = options()
    python = Path(o.env).expanduser() / "bin/python"
    if not python.exists():
        sys.exit(f"There is no Python with Blender in {o.env}. tools/bullet/README.md says how to get one; say where it is with --env.")
    work = Path(o.work).expanduser().resolve()
    work.mkdir(parents=True, exist_ok=True)
    env = {**os.environ, "PYTHONDONTWRITEBYTECODE": "1", "BLENDER_USER_RESOURCES": str(work / "user")}
    jersey = work / "jersey.npz"
    page = ROOT / "public/mascot"
    page.mkdir(exist_ok=True)

    def run(script, *words):
        """Runs one of the scripts here, and passes on what it says, but not what Blender has to say."""
        t, all_ = time.time(), []
        p = subprocess.Popen([python, HERE / script, *map(str, words)], env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        for line in p.stdout:
            all_.append(line)
            if line.strip() and not re.match(r"\d\d:\d\d|Fra:|Info:|Saved:|Time:|Read |Blender ", line):
                print("  " + line.rstrip(), flush=True)
        if p.wait():
            sys.exit(f"{script} did not get through:\n" + "".join(all_[-30:]))
        print(f"{script}: {time.time() - t:.0f} s", flush=True)

    steps = o.only or ([] if o.picture else STEPS)
    if "cloth" in steps or not jersey.exists():
        run("cloth.py", jersey)
    if o.picture:
        how = {"light": "studio", "on": "white", "win": "-900,900,-150,1500", "eye": "300,-4300,1250", "wide": "2400", "n": "256", "noise": "0.01", "yaw": "0.25", **dict(w.split("=", 1) for w in o.of.split())}
        return run("scene.py", Path(o.picture).expanduser().resolve(), f"cloth={jersey}", *(f"{k}={v}" for k, v in how.items()))
    if "model" in steps:
        run("pack.py", jersey, page / "mascot.bin")
    if "print" in steps:
        run("jersey.py", page / "jersey.webp")
    if "light" in steps:
        run("light.py", page)
    if "grade" in steps:
        run("grade.py", page / "grade.webp")
    if "stills" in steps:
        for season, winter in (("christmas", 1), ("plain", 0)):
            run("scene.py", page / f"still-{season}.webp", f"cloth={jersey}", f"winter={winter}", *STILL)


main()
