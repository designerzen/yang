# Plan: the 24-form as an interactive 3D film

## Source of truth

`https://youtu.be/YdFtOzwMwAY`: "TaiChi24 – English and Chinese subtitles".
The closing credits name the performer as Gao Jiamin 高佳敏 and the footage source as taiji.de;
English titles are by Robert C. Martin, Chinese titles by K.S. Teow (2013).

Where a book or website disagrees with the film, the film wins. Other sources only supply what a
film cannot show: names, breath, intent, common mistakes.

## What the investigation found

| Question | Finding | Consequence |
| --- | --- | --- |
| Which form? | Simplified Yang 24 (1956), in 24 titled movements | 24 chapters, each split into timed phases |
| Do the title cards hide movement? | Barely. They pause it; about a third of a second is lost at each | Cut the cards, splice one continuous performance, bridge the gap in the solve |
| Can the crossfades be used? | Yes. They are a linear blend with one flat green | Un-blend them before tracking |
| Is a better copy available? | The linked video is 480p; the upload it derives from is 240p | Use the linked video |
| Does the camera move? | It pans to follow her | World position must come from planted feet, not from pixels |
| Can the tracker's depth be trusted? | Not side-on: it mirrors front and back in about a third of the film | Her heading is read off the film by eye and given to the solve; foot heights in the image confirm it |
| How to recover 3D? | RTMW3D (Apache-2.0) gives 133 points in 3D incl. 21 per hand, 3 per foot | No dependence on SMPL-based tools, whose body model has restrictive terms |

## Motion pipeline (`pipeline/`, Python, offline)

1. **Track**: find the cards, undo the fades, run RTMW3D on every frame.
2. **Fit**: solve one skeleton with fixed, symmetric bone lengths to all frames together. Terms:
   agreement with the 2D image, agreement with estimated depth, smoothness, joint limits, feet that
   do not slide or sink while planted.
3. **Embody**: fit a jointed body to that, with hinge elbows and knees, measured joint ranges, solid
   limbs and trunk, and balance over the feet. Poses a person could not hold cannot be expressed.
4. **Derive**: weight per foot, footprints, centre of mass, from the solved motion.
5. **Check**: audit the result for joints out of range and limbs through the body, and render the solved pose beside the source frame for every movement and inspect.

The second solve was added after the first release. Solving joint positions and then guessing rotations let
elbows and knees bend sideways and arms pass through the trunk. `pipeline/README.md` has the figures.

## Website (Vite, TypeScript, Three.js; static files only)

- One continuous performance, scrubbable, with 24 chapters and named phases.
- Free orbit camera plus set views (front, back, side, above, follow, hands, feet).
- Slow motion, loop a movement, mirror, step by phase.
- Overlays for what is hard to see on film: weight per foot, footprints, hand paths, waist vs hip
  direction, centre of gravity.
- Names in English, hanzi and pinyin; description, breath, details to notice, purpose, mistakes.
- Keyboard control, captions as real text, reduced motion, phone layout.

## Limits to be honest about

- One camera cannot see depth directly. Depth is estimated, so limbs hidden behind the body are the
  least certain part of the result. Her heading was read by eye, to about 25°.
- Loose sleeves hide the forearm and elbow; the source is 480p, so individual fingers are approximate.
- Breath is not visible on film. Breath cues follow the standard teaching for the form and are
  labelled as such.

## Rights

The video file is never committed or served. The site links to it. The figure has a
generic face (MakeHuman, CC0), not a likeness. The performance itself is Gao Jiamin's, so credit is shown in the site;
permission should be sought before any commercial use.
