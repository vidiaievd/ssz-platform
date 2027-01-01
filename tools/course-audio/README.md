# Course audio scripts

Working scripts for voicing single courses. They are not part of any service: nothing imports them and no seed runs them.

| Script | What it does |
|---|---|
| `norsk-it-elevenlabs.mts` | Writes the sheets for voicing «Norsk på jobb — IT» by hand in ElevenLabs. Overwrites the sheets, their ticks included |
| `narrate-norsk-it.mts` | Has the platform synthesizer narrate «Norsk på jobb — IT» (dry run without `--apply`) |
| `upload-folelser-lyd.py` | Uploads the clips of «Følelser» and keeps their asset ids for the seed |

The `.mts` ones run with plain `node` (22.18+) and borrow packages from `services/content-service/node_modules`.
Scripts that write clips into the content database (`clip-norsk-uttale.ts`, `reference-sound-atoms.ts`) stay in `services/content-service/prisma/tools`.
