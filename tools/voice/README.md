# SAITAMA's voice

What SAITAMA says word for word the same each time, the tour of the page, is recorded: 61 lines, about five minutes.
This folder makes the recordings, on this Mac. What its crew writes is spoken live by another voice, which
`app/api/speech/route.ts` asks Groq for.

- `public/voice/<key>.mp3` is one line. The key is made from its words (`keyOf` in `components/avatar/lines.ts`).
- `content/voice.json` says which lines have a recording. The site asks for no others.
- `spoken.json` has the words to speak where the written ones would trip a speaker: "J W T" for "JWT".

## After you change a text

```sh
python3 tools/voice/record.py
```

A line with other words has another key, so it has no recording until you run this. It speaks what is new three times
over, measures every take, keeps the best, and deletes the recordings that no line uses any more. That takes a minute
or two for one line and about 40 minutes for all of them, and 6 GB of memory. You can stop it, and it goes on where it was.

It cannot listen, it can only measure, so listen to what is new. At the end it names the lines that it has doubts about.

- One sounds wrong: `python3 tools/voice/record.py --only <key>` speaks it again.
- One says a word wrong: write the word as it sounds in `spoken.json` ("Reed models"), and run it again.

## Another voice

```sh
python3 tools/voice/record.py --voice man
python3 tools/voice/record.py --voice me.wav --words "What I say in me.wav, word for word."
```

All lines are recorded again, and later runs keep that voice. A recording of your own should be about ten seconds of
you talking, in a quiet room, without music. Use nobody's voice who has not agreed to it. Then choose a live voice that
goes with it: `VOICE` in `app/api/speech/route.ts` (hannah, diana and autumn are women; troy, austin and daniel are men).

## Whose voice it is

Nobody's. Both voices are synthetic: the model made them up from a description, for the StripCheck film. The woman, its
narrator, is "a warm Indian woman in her late twenties with a natural, modern Indian English accent". `woman.flac` and
`man.flac` are ten seconds of each, and the model goes on from there. Every recording says in its tags that it is synthetic.

The model is [VoxCPM2](https://huggingface.co/openbmb/VoxCPM2) by OpenBMB, under the Apache 2.0 licence, in the form that
[mlx-audio](https://github.com/Blaizzy/mlx-audio) runs on a Mac.

## What it needs

- The model and its Python environment. They are in the film's folder, `~/Downloads/DawaJaanch/launch/blender/work/voice`.
  If that is gone, make them anew, and say where they are with `--env ~/voxcpm/env --model ~/voxcpm/model`:

  ```sh
  python3.11 -m venv ~/voxcpm/env
  ~/voxcpm/env/bin/pip install mlx-audio scipy soundfile
  ~/voxcpm/env/bin/hf download mlx-community/VoxCPM2-bf16 --local-dir ~/voxcpm/model
  ```

- Something that checks the words, [faster-whisper](https://github.com/SYSTRAN/faster-whisper). Without it, everything
  else still works. It is looked for in `~/ears`, or where you say with `--ears`. To get it (and put `HF_HUB_OFFLINE=0` in
  front of the first run, which fetches its model):

  ```sh
  python3.11 -m venv ~/ears
  ~/ears/bin/pip install faster-whisper scipy soundfile
  ```

- `ffmpeg` and `node`.
