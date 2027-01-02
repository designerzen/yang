# Motion pipeline

Run everything from `pipeline/work/` (ignored by git), in this order:

```sh
py -3.13 -m venv .venv && .venv/Scripts/pip install -r ../requirements.txt
# put the source video here as src.mp4 (846x480, 29.97 fps) and the pose model as models/rtmw3d-x.onnx
# model: https://huggingface.co/Soykaf/RTMW3D-x (Apache-2.0)
# put four MakeHuman files (CC0) in mh/, from
# https://github.com/makehumancommunity/makehuman/tree/master/makehuman/data
#   3dobjs/base.obj, rigs/default_weights.mhw and, from targets/macrodetails,
#   asian-female-young.target, universal-female-young-averagemuscle-averageweight.target

python ../cards.py     # find the title cards                          -> border.npy
python ../track.py     # undo the crossfades, track 133 points a frame -> kp.npy, alpha.npy
python ../cam.py       # measure the camera pan from the background    -> cam.npy
python ../fit.py 1800  # solve one skeleton over all frames            -> fit.npz, splice.json
python ../body.py      # fit a jointed, solid, balanced human body     -> body.npz
python ../bake.py      # weight share, hand shapes                     -> public/data/motion.*
python ../figure.py    # head, hands, hair and shoes                   -> public/data/figure.*, face.jpg
python ../cloth.py     # cut the silk and simulate it, about 10 min    -> cloth.npz
python ../pack.py      # shrink the simulation for the browser         -> public/data/cloth.*
python ../audit.py     # report anything no body could do
```

To inspect a result: `python ../views.py out.jpg 26.5 138.5` draws the source frame at those seconds
beside the solved skeleton from the front, side and above.

## How the solve works

There are two solves. The first finds where her joints are; the second finds the human pose that explains them.

`fit.py` treats the whole performance as one problem. It looks for 3D joint positions that

- land on the tracked 2D points, with a camera at chest height that only pans;
- agree loosely with the tracker's own depth estimate, once it is un-mirrored (see below);
- keep the chest within 25° of the heading listed in `headings.py`;
- keep every bone one length, the same left and right;
- keep a planted foot where it is and on the ground;
- move smoothly;
- stay possible: knees bend toward the toes, the waist turns about 40° at most.

The tracker cannot tell front from back when she is side-on, and returns the mirror image in depth for
about a third of the film. `headings.py` lists which way her chest faces, read off the film by eye, and the
solve uses it to undo that. An independent check: with those headings, the nearer foot sits about 6 cm
lower in the image in side-on stances, facing either way (`theta.py`), as it must.

`body.py` then replaces the points with a body made of joint angles. Points alone can hide an elbow that
bends sideways or an arm inside the chest; joint angles cannot express the first, and the second is a cost.

- **Joints.** Elbows and knees are hinges. Every angle is put back inside its range after each step of the
  solve, and the final smoothing averages angles that are in range, so the result is in range too. Limits
  start from the CDC's measurements of women aged 20 to 44 (elbow 150°, knee 142°, hip flexion 134°,
  forearm 82° and 91°) and stay a little inside them. Ankles go to 40°, because the 14° measured there is
  without load and [tai chi steps reach about 41°](https://pmc.ncbi.nlm.nih.gov/articles/PMC9806716).
  Limits for the waist, neck, wrist, shoulder direction and hip turn are typical clinical values, chosen by
  judgement. They are all in the table `LIM`.
- **Solid parts.** Arms, hands, trunk, neck, head, legs and feet have volume matched to the figure. Forearms
  and hands pass in front of the trunk and face, never through to the back. An arm or leg that starts on the
  wrong side cannot get back through the body, so `repair()` lifts it over, from the good poses either side.
- **Balance.** Her centre of mass stays over the foot or feet she stands on. If it is not over one foot, the
  other must be down. This matters: in the film the farther foot sits higher in the picture, which looks
  like lifting, and the first solve left the front foot of a bow stance hovering 7 to 10 cm up.
- **The film still decides.** Within what is possible, the pose is the one that lands on the tracked points.
  Wrists land within 1.3 cm of them on median, as close as the unconstrained points did.

`audit.py` reads the published motion back and checks it separately. Before and after this step:

| | Points only | Jointed body |
| --- | --- | --- |
| Elbow bent sideways by more than 12° | 61% of the time | 0 |
| Knee bent sideways by more than 6° | 60–66% | 0 |
| Middle of a forearm inside the trunk or head | 6–10% | 0 |
| Shins closer than 9 cm | 6% | 0 |

Its wrist-turn, hip-turn and ankle lines use tighter bands than `LIM`, so it still lists some of those.
`pnpm test` repeats the elbow, knee and arm checks, so a motion file that breaks them cannot be deployed.

A few facts were read off the film by eye, and are listed near the top of `fit.py` and in `body.py` and `bake.py` as
time ranges: when the arms are symmetric, when the legs are straight, when the wrists touch, when the
torso folds, and when a hand is a hook or a fist.

A check that was not built in: in the finished bow stances the front leg carries 68–75% of the
weight, where the textbook says 70%.

## Playback refinements

The bake estimates a shared horizontal correction from heel, forefoot and toe
contacts. It favours slow points near the floor under load, letting the opposite
end of a pivoting foot move. The correction preserves the relative positions
of the feet and centre of mass. It does not guarantee zero slip.

During the right heel kick the arm obscures the face. The head turn around
207–211 source seconds is an estimate from the visible cheek and hair.
The hook hand uses fitted finger curls and thumb opposition in the player.

## The figure

`rig.py` holds the resting skeleton that every part is built around.

- **Head and hands** are the MakeHuman base mesh, a generic young woman and not a likeness of the performer.
  The face texture is painted in code. Hair, collar and shoes are modelled in `figure.py`.
- **Clothes and ponytail** are simulated by `cloth.py`, once, over the whole form as published: a jacket and
  trousers of about 9,500 points that hang, catch on the limbs and lag behind them. Each point also has a
  leash to the place a stiff suit would put it, shorter than the sleeve is wide. Without it, arms and legs
  worked their way out through the cloth.
- **Compression.** `pack.py` stores the cloth as its distance from that stiff suit, region by region, as
  mixtures of 16 to 32 shapes. It prints what this loses. The browser adds the shapes up (`src/cloth.ts`), so
  no cloth is simulated while the page runs.
- **Reading the pose.** In `src/figure.ts` each point of her clothes works out how much of its light the
  arms, legs and trunk block, so a limb in front of the body has a soft dark edge.

The cloth does not collide with itself, and its fastenings are drawn on.

If the motion changes, run `figure.py`, `cloth.py` and `pack.py` again, in that order.
