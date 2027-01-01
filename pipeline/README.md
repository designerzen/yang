# Motion pipeline

Run everything from `pipeline/work/` (ignored by git), in this order:

```sh
py -3.13 -m venv .venv && .venv/Scripts/pip install -r ../requirements.txt
# put the source video here as src.mp4 (846x480, 29.97 fps) and the pose model as models/rtmw3d-x.onnx
# model: https://huggingface.co/Soykaf/RTMW3D-x (Apache-2.0)

python ../cards.py     # find the title cards                          -> border.npy
python ../track.py     # undo the crossfades, track 133 points a frame -> kp.npy, alpha.npy
python ../cam.py       # measure the camera pan from the background    -> cam.npy
python ../fit.py 1800  # solve one skeleton over all frames            -> fit.npz, splice.json
python ../bake.py      # bone rotations, weight share                  -> public/data/motion.*
python ../figure.py    # sculpt and skin the mannequin                 -> public/data/figure.*
```

To inspect a result: `python ../views.py out.jpg 26.5 138.5` draws the source frame at those seconds
beside the solved skeleton from the front, side and above.

## How the solve works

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

A few facts were read off the film by eye, and are listed near the top of `fit.py` and in `bake.py` as
time ranges: when the arms are symmetric, when the legs are straight, when the wrists touch, when the
torso folds, and when a hand is a hook or a fist.

A check that was not built in: in the finished bow stances the front leg carries 69–75% of the
weight, where the textbook says 70%.
