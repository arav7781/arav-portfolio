# The Bullet in the hero

It is a Royal Enfield Bullet 350 Standard, the one with the iron engine, modelled part by part in Python with Blender. The
page does not load the model. It loads pictures of it, taken apart into what moves there: the stand folds, the wheels turn,
and the snow on the fir comes and goes. The spokes are not in the pictures. The page draws them as lines, so that they can
stand at any angle (`components/hero/bullet.ts`).

- `public/bullet/<season>-<light>.webp` is one picture: at Christmas or not, by day or by night. The `-small` ones are half
  the size, for windows with fewer pixels. A visitor loads one of them, 60 to 250 kB.
- `components/hero/bullet-map.ts` says where the pieces are on it, what colour a spoke has by the way it points, and what
  snow lies on.

## After you change something

```sh
python3 tools/bullet/make.py
```

It builds the model and takes and packs all the pictures again, in about six minutes on this Mac. Two ways to be done sooner:

- `--same` leaves the model as it was built last time.
- `--only "night plain"` takes only the layers with these words in their names. `layers.py` says what they are called.

To look at one part while you work on it, take a picture of that:

```sh
python3 tools/bullet/make.py --picture ~/Desktop/tank.png --of "parts=tank,guards win=480,1010,700,960 light=day wide=1200 n=32"
```

Without `--of` that is a large picture of all of it on white, as in a studio. It can be seen from anywhere, so this is one
from the front:

```sh
python3 tools/bullet/make.py --picture ~/Desktop/bullet.png --of "eye=4700,-3500,1500 to=700,0,600 lens=80 high=2800"
```

## Where things are

| File | What is in it |
| --- | --- |
| `bullet.py` | the machine, a function for each part: `wheels`, `fork`, `nacelle`, `bars`, `tank`, `seat`, … The number is in `number` and `tail` |
| `logo.py` | the name on the tank and on the engine |
| `fir.py` | the fir, its snow, the rope and the bow |
| `paint.py` | what it is all made of: enamel, chrome, polished and cast alloy, rubber, vinyl |
| `stage.py` | where it is seen from, and the light: day, night, studio |
| `kit.py` | what it is modelled with: turned parts, tubes, plates, castings |
| `build.py`, `layers.py`, `shapes.py`, `pack.py` | the steps of `make.py`, one after the other |
| `look.py` | one picture of it, or of some parts |

Lengths are in millimetres from under the back axle: x forwards, y to the rider's left, z up. Every part is a collection
of its own in the Blender file, and the wheels hang on their axles. `make.py` keeps that file, `bullet.blend`, in its
`--work` folder.

## What it needs

- A Mac, for the typefaces of the number and of the toolbox, and for the renderer (Metal).
- Blender as a Python module. There is one in the folder of the StripCheck film, `~/Downloads/DawaJaanch/launch/blender/work/v`.
  If that is gone, make another one, and say where it is with `--env ~/blender-python`:

  ```sh
  python3.11 -m venv ~/blender-python
  ~/blender-python/bin/pip install bpy==5.0.1 pillow --extra-index-url https://download.blender.org/pypi/
  ```

## Whose it is

The name Royal Enfield, the badge and the design of the machine belong to Royal Enfield. This is a fan's model of it, made
after photographs. Royal Enfield has not made it and has nothing to do with it.
