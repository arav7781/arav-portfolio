# The mascot

A block of orange enamel with two eyes, on two short legs, in a Bulls 23 jersey. At Christmas it has a beige stole and a red
hat. It is modelled in Python with Blender, out of what the Bullet beside it is made of (`tools/bullet`): the same enamel and
gold lines, the same chrome and rubber, in the same light.

Unlike the Bullet, the page does load the model, because it walks, talks and points. What it loads is a light version, and
the browser draws that so that it looks as it does in Blender:

| File in `public/mascot` | What it is |
| --- | --- |
| `mascot.bin` | its parts, 15,000 points in 112 kB. Each point knows how much of the sky it sees, which gives soft shadows for nothing |
| `jersey.webp` | what is printed on the jersey |
| `light-….webp`, `light.json` | what is round it and what light falls on it, at Christmas or not, by day or by night |
| `grade.webp` | how Blender turns light into the colours of a screen, as a table |
| `still-….webp` | a picture of it, for browsers without WebGL and for the certificate of the lab |

The browser's side is in `components/avatar`: `model.ts` reads the parts, `skin.ts` is what they are made of, `studio.ts` is the
light, `figure.ts` moves the joints, and `walker.ts` decides where it goes on the page.

## After you change something

```sh
python3 tools/mascot/make.py
```

It makes all of these files again, in about a minute on this Mac. `--only model stills` takes only some of the steps.
They are `cloth` (hangs the jersey), `model`, `print`, `light`, `grade` and `stills`.

For a large picture of it on white, as in a studio:

```sh
python3 tools/mascot/make.py --picture ~/Desktop/mascot.png
```

`--of "light=night yaw=0.6 winter=0"` says how it is to be in that; `scene.py` begins with a list of what can be said. With
`bullet=<file.blend>` it stands beside the Bullet (that file is in the `--work` folder of `tools/bullet/make.py`), and
`save=<file.blend>` keeps the scene as a Blender file.

## Where things are

| File | What is in it |
| --- | --- |
| `mascot.py` | the parts, a function for each: `body`, `eyes`, `mouth`, `arms`, `legs`, `stole`, `hat`; and the joints they hang on |
| `jersey.py` | what is printed on the jersey, and its colours |
| `cloth.py` | hangs the jersey on the body, as cloth falls |
| `pose.py` | how the hat falls over and the end of the stole hangs |
| `scene.py` | its materials in Blender (`ORANGE` is the colour), and pictures of it |
| `pack.py`, `light.py`, `grade.py` | the files for the browser |
| `shape.py` | blocks with round edges, and the axes |

Lengths are in units of its own: x to its left, y up, z to where it faces. It is 2.6 of them tall without its hat, and one is
370 mm. A colour that is changed in `scene.py` has to be changed in `components/avatar/skin.ts` too.

`tools/bullet/README.md` says what this needs: a Mac, and Blender as a Python module.

Blender's hair curves make the renderer hang on this Mac, so the fur is made of thin blades instead.
