# Likenesses

How the people of the career (`src/assets/cast.bin`) get their faces. All of them are invented; the portraits were made with an image model,
three of each person: from the front (`<id>.png`), three-quarters (`<id>-q.png`) and side (`<id>-s.png`), in `assets-src/portraits/`
(not in the repository). The boy and the girl have no portrait, and wear a face mixed by hand in `tools/build-cast.mjs`.

1. `landmarks.py <picture> ...` finds the points of the face in each picture (MediaPipe's face landmarker; `LANDMARKER` is the path of its
   model file) and writes them beside it as `<picture>.lm.json`.
2. `make.py <id> ...` does the rest for each person, about half a minute each:
   - `fit.py` moves MakeHuman's own face sliders until the head, seen by the same three cameras, puts its points where the portraits have
     theirs. A person with a misleading side view can be fitted without it (see `man1` there).
   - `skin.py` lays the photographs on the skin, evens the light out of them, and fades into plain skin behind the ears and down the neck.
     `SKIN=1` does this step alone.
3. `node tools/build-cast.mjs` takes everybody who has `assets-src/likeness/t_<id>.png`, and mixes the others by hand as before. Then
   `node tools/build-portraits.mjs faces` and, when that is done, `views`, photograph them again for the pages.

`marks.py` works out, once, where each point of the face lies on the plain head. `dump.mjs` and `base.mjs` hand MakeHuman's shapes to Python; `lib.py` is what the scripts share. Needs numpy, scipy, Pillow and mediapipe.
