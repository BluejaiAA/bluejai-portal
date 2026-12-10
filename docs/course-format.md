# Portal course package format (`bluejai-course/1`)

A course is a folder that holds one course file, named `<CODE>_v<version>.course.bluejai.json` or any name ending `.bluejai.json`, plus the videos, captions and pictures it names. Amie uploads the whole folder in **Course library > Add or update a course**. Uploading a code that already exists replaces that course's content with the new version and keeps its type (Core or add-on) and status (Draft or Published).

The portal shows the course: module videos, a game after each video, the final test, the takeaway and the certificate. The test answers are split off on upload and kept where learners can't read them; the server marks the test.

## Limits

- Each file must be 50 MB or less (Supabase Storage limit for the `training` bucket).
- Videos: MP4 (H.264 and AAC). Captions burnt in, or a WebVTT file named in `captions`.
- File names are used as given, so keep them unique within the course and avoid spaces.

## Top level

| Field | Required | Meaning |
| --- | --- | --- |
| `format` | yes | Always `bluejai-course/1` |
| `code` | yes | Short course code, letters, numbers and dashes, e.g. `GAR-LEV` |
| `title` | yes | Course title shown to learners |
| `version` | yes | e.g. `1.0`. Files are stored under `<code>/<version>/` |
| `topic`, `summary` | no | Shown on the course card |
| `tier` | no | `core` (every client) or `addon` (switched on per client). Used only the first time a course is uploaded |
| `sectors` | no | e.g. `["motor"]`, a hint for add-ons |
| `duration_minutes` | no | About how long it takes |
| `refresher_months` | no | Default 12. Sets the refresher date on the certificate and in the training matrix |
| `matrix_name` | no | Column name in the training matrix. Defaults to the title |
| `jurisdiction`, `checked` | no | e.g. `England and Wales`, `2026-12-10` |
| `intro_note` | no | The general-awareness disclaimer shown above the modules |
| `thumb` | no | A picture file for the course |
| `modules` | yes | List of modules, in order (see below) |
| `test` | yes | `{ "pass_mark": 16, "questions": [ { "q": "…", "o": ["…", "…"], "a": 1, "e": "explanation" } ] }`. `a` counts from 0 |
| `takeaway` | no | `{ "title": "…", "html": "<p>…</p>" }`, shown after a pass and printable |
| `sources` | no | Plain text list of sources, shown under the takeaway |
| `certificate` | no | `{ "heading": "Awareness Training", "topic_line": "…", "format": "E-learning, about 20 minutes", "small": "disclaimer and source line" }` |

## Modules

```json
{ "title": "Spot the risk", "summary": "One line.", "length": "1 min 31 s",
  "video": "GAR-LEV_module1_en-GB_v1.0.mp4", "captions": "optional.vtt",
  "transcript": "Plain text transcript.", "game": { "type": "swipe", "...": "..." } }
```

A module is complete when its video has been watched to the end and its game finished. A module without a video is complete once opened; a module without a game is complete once its video is watched.

## Game types

All games take `title` and `lead`.

- **swipe**: `labels: ["Myth", "Fact"]`, `cards: [["statement", 1, "why"], …]`. The number is the right side: 0 left, 1 right.
- **hazard**: `scenes: { "garage": { "name": "Garage", "img": "scene.jpg", "items": [["heavy", 960, 338, "Label", "Why it matters"], …] } }`. Coordinates are on a 1935 × 1080 picture (change with `width` and `height`). The first item value is a drawn marker: `heavy`, `tyre`, `water`, `spill`, `tower`, `stack`, `jack`, `bag`, `chair`, `linen`, `cable`, `flat`, or `none` when the hazard is already in the picture.
- **order**: `steps: ["first", "second", …]` in the right order, optional `shuffle` (the order to show them), `feedback` (one line per step) and `done_note`.
- **chat**: `scenarios: [{ "who": "Supervisor", "msg": "…", "replies": [["reply", 1, "why"], ["reply", 0, "why"]] }]`, 1 marks the best reply; optional `done_note`.
- **quiz**: `questions: [{ "q": "…", "o": ["…"], "a": 0, "e": "…" }]`, quick checks with instant feedback (not the final test).

See `MH-PILOT_v3.0` in the project files for a full example.
