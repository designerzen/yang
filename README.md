# Yang 24

The simplified Yang tai chi form of 24 movements as a 3D film you can walk around. Every movement is
named, described and timed, and the motion is recovered from
[this performance](https://youtu.be/YdFtOzwMwAY) by Gao Jiamin 高佳敏.

## Run it

```sh
pnpm install
pnpm dev      # develop
pnpm test     # check the text, the timing and the motion file
pnpm build    # static site in dist/, works from any folder
```

## Where things are

| Path | What it holds |
| --- | --- |
| `src/content/form.ts` | Official Yang 24 wording, nuances, gaze/stance specs, and spoken Read-Out cues. Times are seconds of the original video |
| `src/content/manual.ts` | Yang Chengfu's Ten Essentials and official reference sources |
| `index.html`, `src/style.css`, `src/main.ts` | The page: words on the left, stage on the right, player below; camera, overlay and voice menus |
| `src/diagrams.ts` | Traditional ink-manual posture, overhead footwork, floor-plan, stance, and hand-shape SVG diagrams |
| `src/narrator.ts` | Hands-free "Read out" voice coach with Coach-pace waiting and live captions |
| `src/timeline.ts` | Converts video time to form time (the video's title cards are cut out) |
| `src/motion.ts` | Reads the motion file, poses the skeleton, finds footprints |
| `src/figure.ts`, `src/cloth.ts` | The figure and its materials; playback of the simulated silk and ponytail |
| `src/stage.ts`, `src/landscape.ts` | The scene, cameras and overlays; the clearing |
| `src/data.ts` | Downloads the data files once and keeps them on the visitor's device until their contents change |
| `src/film.ts` | Plays the source video beside the figure and follows its clock |
| `public/data/` | Motion, figure and cloth, produced by the pipeline |
| `pipeline/` | How that data was made. Not needed to run the site |
| `docs/PLAN.md` | What was investigated, what was decided, and the known limits |

## Rebuilding the motion

Needs Python 3.13, ffmpeg and a copy of the video, which is not included and must not be committed.
See `pipeline/README.md`.

## Credits

Performance: Gao Jiamin 高佳敏. Footage: taiji.de. English titles: Robert C. Martin. Chinese titles:
K.S. Teow. Pose model: RTMW3D (Apache-2.0). Head and hands: MakeHuman base mesh
(CC0). Fonts: Alegreya Sans and Noto Serif SC (OFL).

The motion is derived from a real person's performance. Ask for permission before commercial use.
