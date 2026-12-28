"""Builds the Bullet of the hero, and takes the pictures of it that the page loads.

  python3 tools/bullet/make.py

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


def options():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--only", metavar="WORDS", help='take only the layers with these words in their names, such as "night plain" or "snow"; the rest are as they were taken last time')
    p.add_argument("--same", action="store_true", help="the model is as it was built last time")
    p.add_argument("--picture", metavar="FILE", help="none of that: one large picture of it, as in a studio")
    p.add_argument("--of", metavar="WHAT", default="", help='what is to be in that picture, and how: "parts=tank win=480,1010,700,960 light=day" (look.py says what there is)')
    p.add_argument("--env", default="~/Downloads/DawaJaanch/launch/blender/work/v", help="the Python environment with Blender in it (default: %(default)s)")
    p.add_argument("--work", default=f"{tempfile.gettempdir()}/bullet", help="where the model and the layers are kept (default: %(default)s)")
    return p.parse_args()


def main():
    o = options()
    python = Path(o.env).expanduser() / "bin/python"
    if not python.exists():
        sys.exit(f"There is no Python with Blender in {o.env}. README.md says how to get one; say where it is with --env.")
    work = Path(o.work).expanduser()
    layers = work / "layers"
    layers.mkdir(parents=True, exist_ok=True)
    model = work / "bullet.blend"
    env = {**os.environ, "PYTHONDONTWRITEBYTECODE": "1", "BLENDER_USER_RESOURCES": str(work / "user")}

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

    if not o.same or not model.exists():
        run("build.py", model)
    if o.picture:
        how = {"light": "studio", "on": "white", "win": "-520,1800,-150,1500", "wide": "3840", "n": "256", "noise": "0.01", **dict(w.split("=", 1) for w in o.of.split())}
        return run("look.py", Path(o.picture).expanduser().resolve(), f"model={model}", *(f"{k}={v}" for k, v in how.items()))
    run("shapes.py", model, work / "shapes.json")
    run("layers.py", model, layers, *(o.only or "").split())
    (ROOT / "public/bullet").mkdir(exist_ok=True)
    run("pack.py", layers, work / "shapes.json", ROOT / "public/bullet", ROOT / "components/hero/bullet-map.ts")


main()
