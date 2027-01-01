/**
 * The 24 movements, described from the source film.
 *
 * Every time (`at`, `start`, `end`) is in seconds of the ORIGINAL video, title cards included, so any
 * line can be checked against https://youtu.be/YdFtOzwMwAY. `timeline.ts` converts to spliced time.
 *
 * Directions: the performer starts facing South and travels toward her left, which is East.
 * Breath is standard teaching, not something the film shows.
 */
export type Breath = 'in' | 'out';
export type Focus = 'body' | 'hands' | 'feet';

export interface Phase {
  at: number;
  name: string;
  text: string;
  breath: Breath;
  /** What to watch: used to frame the close-up view. */
  focus?: Focus;
}

export interface Movement {
  n: number;
  name: string;
  also?: string;
  hanzi: string;
  pinyin: string;
  start: number;
  end: number;
  summary: string;
  phases: Phase[];
  /** Details that are easy to miss. */
  notice: string[];
  purpose: string;
  mistake: string;
}

export const FORM: Movement[] = [
  {
    n: 1, name: 'Starting Posture', also: 'Commencing', hanzi: '起势', pinyin: 'Qǐshì', start: 7, end: 19.1,
    summary: 'Stillness, one quiet step, then the arms float up and sink. The pace of the whole form is set here.',
    phases: [
      { at: 7, name: 'Stand', text: 'Feet together, arms loose, crown lifted. Nothing is held.', breath: 'out' },
      { at: 9.5, name: 'Open the stance', text: 'Weight settles into the right leg. The left knee lifts, the foot peels off heel first and is placed shoulder-width away, toes first.', breath: 'in', focus: 'feet' },
      { at: 12.6, name: 'Raise the arms', text: 'Both arms float forward to shoulder height. The wrists lead and the fingers trail.', breath: 'in', focus: 'hands' },
      { at: 15.3, name: 'Sink and press', text: 'The knees bend and the palms press down in front of the belly. Arms and legs arrive together.', breath: 'out' },
    ],
    notice: ['Her weight is fully on the right leg before the left foot leaves the ground.', 'The torso goes straight down, like sitting on a high stool.', 'Elbows sink before the hands do.'],
    purpose: 'Lifting wrists that have been seized, then pressing them down.',
    mistake: 'Raising the shoulders along with the arms.',
  },
  {
    n: 2, name: "Part the Wild Horse's Mane", hanzi: '野马分鬃', pinyin: 'Yěmǎ Fēnzōng', start: 19.1, end: 44,
    summary: 'Hold a ball, step, and let the two hands part along a diagonal. Left, right, left, travelling East.',
    phases: [
      { at: 19.8, name: 'Hold the ball', text: 'The waist turns right. The right hand curves above and the left below as if holding a ball; the left foot draws in beside the right.', breath: 'in' },
      { at: 23.6, name: 'Step left', text: 'The waist turns East and the left foot goes out, heel first and empty.', breath: 'in', focus: 'feet' },
      { at: 25, name: 'Part left', text: 'Weight rolls into the left leg as the left hand rises to eye level, palm slanting up, and the right hand presses down by the hip.', breath: 'out' },
      { at: 27.7, name: 'Sit back, turn out', text: 'Weight returns to the right leg, the left toes lift and turn out. This frees the next step.', breath: 'in', focus: 'feet' },
      { at: 29.6, name: 'Hold the ball', text: 'Weight moves onto the left leg. The left hand turns over on top, the right scoops below, and the right foot gathers in.', breath: 'in' },
      { at: 31.7, name: 'Step and part right', text: 'The right heel reaches out. Shift forward and let the right hand rise as the left presses down.', breath: 'out' },
      { at: 36, name: 'Sit back, turn out', text: 'Back onto the left leg; the right toes lift and turn out.', breath: 'in', focus: 'feet' },
      { at: 38, name: 'Hold the ball', text: 'Forward onto the right leg, right hand on top, left foot gathering in.', breath: 'in' },
      { at: 40, name: 'Step and part left', text: 'The third and last parting repeats the first.', breath: 'out' },
    ],
    notice: ['The heel touches with no weight on it. Only then does the body move forward.', 'The feet keep a gap of about a fist to a shoulder width side to side, never on one line.', 'The waist turns the arms; the hands finish exactly as the front knee does.'],
    purpose: 'Trapping an arm with the lower hand while the upper forearm unbalances from beneath the armpit.',
    mistake: 'Leaning forward over the front knee instead of keeping the spine upright.',
  },
  {
    n: 3, name: 'White Crane Spreads Its Wings', hanzi: '白鹤亮翅', pinyin: 'Báihè Liàngchì', start: 44, end: 51.6,
    summary: 'A half step in, then the hands open up and down over an empty front foot.',
    phases: [
      { at: 44.4, name: 'Follow step', text: 'The right foot slides up half a step behind the left while the hands come together around a ball, left above.', breath: 'in', focus: 'feet' },
      { at: 47.3, name: 'Sit back', text: 'Weight sinks into the right leg and the waist turns a little right, carrying the right hand up.', breath: 'in' },
      { at: 48.8, name: 'Spread', text: 'The waist returns East. The right hand lifts beside the temple, the left presses down by the hip, the left toes rest lightly.', breath: 'out' },
    ],
    notice: ['Nearly all the weight is on the back leg. The front foot could lift at any moment.', 'The waist makes a small turn right, then back: the hands are only carried.', 'The raised arm stays round, and its shoulder stays down.'],
    purpose: 'Deflecting high and low at once, leaving the front foot free to kick.',
    mistake: 'Arching the back as the arm goes up.',
  },
  {
    n: 4, name: 'Brush Knee and Step Forward', also: 'Green Dragon Shoots Out Pearl', hanzi: '左右搂膝拗步', pinyin: 'Zuǒyòu Lōuxī Àobù', start: 51.6, end: 78.3,
    summary: 'One hand brushes past the knee, the other pushes from beside the ear. Left, right, left.',
    phases: [
      { at: 52.8, name: 'Circle down and back', text: 'The right hand drops and circles back; the left crosses in front of the chest. The waist turns left, then right.', breath: 'in' },
      { at: 56, name: 'Gather', text: 'The right hand rises to ear height behind, the left palm sits by the right shoulder, and the left foot draws in.', breath: 'in' },
      { at: 57, name: 'Step, brush, push left', text: 'Left heel out. The left hand brushes past the left knee as the right folds by the ear and pushes forward.', breath: 'out' },
      { at: 60.8, name: 'Sit back, turn out', text: 'Weight returns, left toes turn out, and the left hand begins to circle behind.', breath: 'in', focus: 'feet' },
      { at: 63, name: 'Gather', text: 'Stand into the left leg. The left hand rises to ear height; the right palm arcs to the left shoulder.', breath: 'in' },
      { at: 65, name: 'Step, brush, push right', text: 'Right heel out. The right hand brushes the knee and the left palm pushes.', breath: 'out' },
      { at: 69.8, name: 'Sit back, turn out', text: 'Weight returns and the right toes turn out.', breath: 'in', focus: 'feet' },
      { at: 72, name: 'Gather', text: 'Into the right leg, right hand rising behind, left palm to the right shoulder.', breath: 'in' },
      { at: 74, name: 'Step, brush, push left', text: 'The third brush and push repeats the first.', breath: 'out' },
    ],
    notice: ['The pushing palm starts almost flat and only sits up at the wrist as it arrives.', 'The brushing hand finishes beside the hip, fingers forward, palm still pressing.', 'The eyes follow the back hand, then return to the front before the push.'],
    purpose: 'Sweeping a low kick or punch aside while striking over the top.',
    mistake: 'Stepping onto a tightrope: with opposite hand and foot forward, a narrow step loses balance.',
  },
  {
    n: 5, name: 'Play Lute', also: 'Strum the Pipa', hanzi: '手挥琵琶', pinyin: 'Shǒuhuī Pípá', start: 78.3, end: 86.5,
    summary: 'A half step up, a sit back, and the hands close as if around the neck of a lute.',
    phases: [
      { at: 79, name: 'Follow step', text: 'The right foot steps up half a pace behind the left.', breath: 'in', focus: 'feet' },
      { at: 81.2, name: 'Sit back', text: 'Weight drops into the right leg. The left hand swings up in front as the right draws back.', breath: 'in' },
      { at: 82.8, name: 'Close', text: 'The left heel rests in front, toes up. Left hand at nose height, right hand guarding the left elbow.', breath: 'out', focus: 'hands' },
    ],
    notice: ['This is a heel stance; White Crane is a toe stance.', 'The hands close toward each other as the body settles.', 'The front knee stays slightly bent.'],
    purpose: 'Controlling an arm at wrist and elbow.',
    mistake: 'Locking the front knee, or sitting back with the hips pushed out.',
  },
  {
    n: 6, name: 'Step Back, Reeling Forearms', also: 'Repulse Monkey', hanzi: '左右倒卷肱', pinyin: 'Zuǒyòu Dàojuǎngōng', start: 86.5, end: 109.4,
    summary: 'The only sequence that retreats. Four steps back, each with a push.',
    phases: [
      { at: 87.2, name: 'Open', text: 'The waist turns right. The right hand drops past the hip and opens behind; both palms turn up.', breath: 'in' },
      { at: 89.8, name: 'Step back left, push right', text: 'The left foot lifts and reaches back, toes first. The right hand folds by the ear and pushes as the left draws to the hip.', breath: 'out' },
      { at: 92.4, name: 'Open', text: 'The waist turns left and the left hand opens behind.', breath: 'in' },
      { at: 94.7, name: 'Step back right, push left', text: 'The right foot reaches back; the left palm pushes.', breath: 'out' },
      { at: 97.5, name: 'Open', text: 'Turn right, opening the right hand behind.', breath: 'in' },
      { at: 99.8, name: 'Step back left, push right', text: 'Third retreat.', breath: 'out' },
      { at: 102.5, name: 'Open', text: 'Turn left, opening the left hand behind.', breath: 'in' },
      { at: 104.7, name: 'Step back right, push left', text: 'Fourth and last retreat.', breath: 'out' },
    ],
    notice: ['The foot lands toes first, then the whole foot takes weight.', 'Each foot goes back and slightly out, so the legs never cross.', 'As weight leaves the front foot, it pivots on the ball to point forward.', 'The two palms pass each other in front of the chest.'],
    purpose: 'Giving ground to escape a grip while striking with the free hand.',
    mistake: 'Falling backward onto the stepping foot instead of placing it.',
  },
  {
    n: 7, name: "Grasp Sparrow's Tail on Left", hanzi: '左揽雀尾', pinyin: 'Zuǒ Lǎn Quèwěi', start: 109.4, end: 129.3,
    summary: 'The core of Yang style: ward off, roll back, press, push, in one unbroken wave.',
    phases: [
      { at: 110.4, name: 'Hold the ball', text: 'Turn right, right hand above, left below, left foot drawing in.', breath: 'in' },
      { at: 113.5, name: 'Ward off 掤 péng', text: 'Step East. The left forearm swells forward at chest height as the right hand presses down by the hip.', breath: 'out' },
      { at: 116.5, name: 'Roll back 捋 lǚ', text: 'The hands reach out, turn to face each other, and draw down and back as the weight sits into the right leg and the waist turns right.', breath: 'in' },
      { at: 120, name: 'Press 挤 jǐ', text: 'The waist returns. The right palm joins the left wrist and both move forward with the weight.', breath: 'out', focus: 'hands' },
      { at: 122.9, name: 'Separate and sit back', text: 'Palms turn down and part to shoulder width, then draw back and sink as the left toes lift.', breath: 'in' },
      { at: 125.6, name: 'Push 按 àn', text: 'Both palms push forward and slightly up with the shift into the left leg.', breath: 'out' },
    ],
    notice: ['The feet do not move after the first step: everything comes from shifting and turning.', 'Roll back follows a curve led by the waist, not a straight pull.', 'In the push, the palms travel down and then up, like a shallow bowl.'],
    purpose: 'Four skills: expand, yield, squeeze, and push.',
    mistake: 'Sitting back by folding at the waist rather than by bending the back leg.',
  },
  {
    n: 8, name: "Grasp Sparrow's Tail on Right", hanzi: '右揽雀尾', pinyin: 'Yòu Lǎn Quèwěi', start: 129.3, end: 152.4,
    summary: 'The same four skills, mirrored to face West after a full turn of the body.',
    phases: [
      { at: 130.3, name: 'Turn around', text: 'Sit into the right leg and turn the left toes in. The right hand sweeps level across to open the arms.', breath: 'in' },
      { at: 133.6, name: 'Hold the ball', text: 'Weight returns to the left leg, left hand above, right foot drawing in.', breath: 'in' },
      { at: 135.7, name: 'Ward off 掤 péng', text: 'Step West. The right forearm swells forward, the left hand presses down.', breath: 'out' },
      { at: 139, name: 'Roll back 捋 lǚ', text: 'Reach, turn the palms, then draw down and back to the left.', breath: 'in' },
      { at: 142.8, name: 'Press 挤 jǐ', text: 'The left palm joins the right wrist and both move forward.', breath: 'out', focus: 'hands' },
      { at: 146.2, name: 'Separate and sit back', text: 'Palms part, draw back and sink; the right toes lift.', breath: 'in' },
      { at: 149.3, name: 'Push 按 àn', text: 'Push West with the shift into the right leg.', breath: 'out' },
    ],
    notice: ['The left toes turn in well past square. Without that, the right step is cramped.', 'The eyes travel with the sweeping right hand during the turn.', 'Compare with movement 7: same skills, same order, opposite side.'],
    purpose: 'As movement 7, answering from behind.',
    mistake: 'Turning the knee without the foot. They turn together.',
  },
  {
    n: 9, name: 'Single Whip', hanzi: '单鞭', pinyin: 'Dānbiān', start: 152.4, end: 164.5,
    summary: 'A wide sweep left and right gathers into a hooked hand; the other palm unrolls East.',
    phases: [
      { at: 153.3, name: 'Sweep left', text: 'Sit into the left leg and turn the right toes in. Both hands travel left, the left one high.', breath: 'in' },
      { at: 157, name: 'Sweep right, form the hook', text: 'Weight shifts to the right. The right hand circles out and its fingers gather into a hook as the left foot draws in.', breath: 'in', focus: 'hands' },
      { at: 160.2, name: 'Step and open', text: 'The left foot steps East. The left palm passes the face, turns outward and pushes as the weight arrives.', breath: 'out' },
    ],
    notice: ['The hook: five fingertips together, wrist bent, pointing down.', 'The left palm turns over gradually through the whole shift, not at the end.', 'The left elbow ends over the left knee; the hooked arm stays slightly bent.'],
    purpose: 'Deflecting with the hook while striking with the palm.',
    mistake: 'Swinging the hooked arm behind the line of the back.',
  },
  {
    n: 10, name: 'Wave Hands Like Clouds', hanzi: '云手', pinyin: 'Yúnshǒu', start: 164.5, end: 188.6,
    summary: 'Side steps to the left while the hands circle past each other, carried by the turning waist.',
    phases: [
      { at: 165.4, name: 'Turn in', text: 'Weight shifts right, the left toes turn in, the hook opens and the left hand circles low.', breath: 'in' },
      { at: 168.4, name: 'Cloud 1', text: 'The left hand rises past the face, the right sinks past the belly. Shift left; the right foot closes in, parallel.', breath: 'out' },
      { at: 172, name: 'Change over', text: 'The right hand rises past the face and the waist turns right.', breath: 'in' },
      { at: 173.8, name: 'Cloud 2', text: 'The left foot steps to the side, the hands exchange, and the right foot closes.', breath: 'out' },
      { at: 179, name: 'Change over', text: 'Turn right, right hand high.', breath: 'in' },
      { at: 180.8, name: 'Cloud 3', text: 'Step left and cloud a third time; the right foot closes with the toes slightly in, ready for the whip.', breath: 'out' },
    ],
    notice: ['The head stays at one height. Follow it against the horizon.', 'The upper palm faces in, then turns out at the end of its arc.', 'Feet stay parallel, and land toes first.', 'The waist leads; the hands are always slightly behind it.'],
    purpose: 'Brushing blows aside to either side while moving laterally.',
    mistake: 'Waving the arms with the waist still.',
  },
  {
    n: 11, name: 'Single Whip', hanzi: '单鞭', pinyin: 'Dānbiān', start: 188.6, end: 194.3,
    summary: 'The whip again, this time flowing straight out of the clouds without the long turn.',
    phases: [
      { at: 189.3, name: 'Hook and step', text: 'The right hand closes into a hook as the weight settles right; the left foot steps East.', breath: 'in', focus: 'hands' },
      { at: 190.9, name: 'Open', text: 'The left palm turns over and pushes with the shift forward.', breath: 'out' },
    ],
    notice: ['The left heel is already empty after the last cloud: no extra shift is needed.', 'The finishing shape matches movement 9 exactly.'],
    purpose: 'As movement 9.',
    mistake: 'Rushing it because it is shorter.',
  },
  {
    n: 12, name: "Stroke Horse's Back", also: 'High Pat on Horse', hanzi: '高探马', pinyin: 'Gāo Tànmǎ', start: 194.3, end: 203,
    summary: 'A half step up and a high palm over a low, upturned one.',
    phases: [
      { at: 194.9, name: 'Follow step', text: 'The right foot steps up half a pace. The hook opens and both palms turn up.', breath: 'in', focus: 'feet' },
      { at: 197.4, name: 'Sit back', text: 'Weight settles into the right leg and the waist opens slightly right.', breath: 'in' },
      { at: 198.7, name: 'Pat', text: 'The right palm passes the ear and pushes forward at eye height. The left draws back to the waist, palm up. Left toes touch.', breath: 'out' },
    ],
    notice: ['The body rises slightly here, more than in the postures around it.', 'The palms pass close together, one over the other.'],
    purpose: 'Drawing an arm in and down while striking the face or neck.',
    mistake: 'Reaching with the shoulder.',
  },
  {
    n: 13, name: 'Cross Hands, Right Heel Kick', hanzi: '右蹬脚', pinyin: 'Yòu Dēngjiǎo', start: 203, end: 212.8,
    summary: 'Arms cross, circle, cross again, and open as the right heel pushes out.',
    phases: [
      { at: 203.7, name: 'Thread and step', text: 'The left hand threads over the right wrist. The left foot steps out on a diagonal.', breath: 'in', focus: 'hands' },
      { at: 206, name: 'Circle', text: 'Shift into the left leg; the hands part and circle down to either side.', breath: 'out' },
      { at: 207.8, name: 'Gather and lift', text: 'The right foot draws in. The hands cross at the chest, right outside, as the right knee rises.', breath: 'in' },
      { at: 209.6, name: 'Kick', text: 'The heel pushes out while both palms open to the sides. The right arm follows the line of the right leg.', breath: 'out' },
    ],
    notice: ['She is fully balanced on the left leg, knee lifted, before she kicks.', 'The toes pull back: the force is in the heel.', 'Arms and leg arrive at the same instant.'],
    purpose: 'Parting the opponent’s arms to open a line for the kick.',
    mistake: 'Leaning back to gain height. A lower kick with an upright spine is better.',
  },
  {
    n: 14, name: "Strike Opponent's Ears with Fists", also: 'Double Bees Buzzing at Ears', hanzi: '双峰贯耳', pinyin: 'Shuāngfēng Guàn’ěr', start: 212.8, end: 220.7,
    summary: 'The kick folds, the hands drop past the knee, and two fists arc up to the temples.',
    phases: [
      { at: 213.5, name: 'Fold', text: 'The right shin drops and the knee stays up. Both palms turn up and fall to either side of the knee.', breath: 'in' },
      { at: 216.3, name: 'Step down', text: 'The left leg bends first, lowering the right heel softly to the ground.', breath: 'in', focus: 'feet' },
      { at: 217.4, name: 'Strike', text: 'The hands close into fists at the hips and sweep out, up and together at ear height.', breath: 'out', focus: 'hands' },
    ],
    notice: ['The fists are loose, thumb side slanting down, about a head’s width apart.', 'The step is lowered by the standing leg, never dropped.', 'The arms stay round like a pair of pincers.'],
    purpose: 'Clearing the arms downward, then striking both temples.',
    mistake: 'Hunching forward and raising the shoulders.',
  },
  {
    n: 15, name: 'Turn, Cross Hands, and Left Heel Kick', hanzi: '转身左蹬脚', pinyin: 'Zhuǎnshēn Zuǒ Dēngjiǎo', start: 220.7, end: 230.7,
    summary: 'A turn on the spot to face the other way, and the kick repeats on the left.',
    phases: [
      { at: 221.4, name: 'Turn', text: 'Sit into the left leg and turn left, right toes turning in. The fists open and the arms spread.', breath: 'in' },
      { at: 225, name: 'Gather and lift', text: 'Weight returns to the right leg. The hands circle down and cross at the chest, left outside, as the left knee rises.', breath: 'in' },
      { at: 227.8, name: 'Kick', text: 'The left heel pushes out as the palms open.', breath: 'out' },
    ],
    notice: ['The weight goes back, then forward again: two clear shifts inside one turn.', 'We see her back here. Orbit the camera to see the crossing hands.'],
    purpose: 'Answering an attack from behind.',
    mistake: 'Kicking before the balance has settled.',
  },
  {
    n: 16, name: 'Single Whip Low and Stand on Left Leg', also: 'Snake Creeps Down; Golden Rooster Stands on One Leg', hanzi: '左下势独立', pinyin: 'Zuǒ Xiàshì Dúlì', start: 230.7, end: 244.4,
    summary: 'The lowest point of the form, rising directly into one of the highest.',
    phases: [
      { at: 231.4, name: 'Fold and hook', text: 'The left leg folds without touching down. The right hand hooks and the left palm sweeps to the right shoulder.', breath: 'in' },
      { at: 234.3, name: 'Snake creeps down', text: 'The right leg bends deeply as the left slides out. The left hand threads down along the inside of the leg.', breath: 'out' },
      { at: 238, name: 'Rise forward', text: 'Left toes turn out, right toes turn in. The body comes up through a bow stance and the hook turns over behind.', breath: 'in' },
      { at: 240.6, name: 'Golden rooster', text: 'The right knee and right hand rise together, elbow above knee. The left hand presses down by the hip.', breath: 'out' },
    ],
    notice: ['The extended foot stays flat to the ground.', 'She travels along the floor first, and only then up.', 'The standing knee stays slightly bent.'],
    purpose: 'Slipping beneath an attack, then rising with knee and palm.',
    mistake: 'Bending over to seem low. Sink only as far as the back can stay open.',
  },
  {
    n: 17, name: 'Single Whip Low and Stand on Right Leg', also: 'Snake Creeps Down; Golden Rooster Stands on One Leg', hanzi: '右下势独立', pinyin: 'Yòu Xiàshì Dúlì', start: 244.4, end: 257.9,
    summary: 'The same fall and rise on the other side, now seen from the front.',
    phases: [
      { at: 245, name: 'Turn and hook', text: 'The right toes come down by the left foot, which pivots. The left hand hooks; the right palm crosses to the left shoulder.', breath: 'in' },
      { at: 247.7, name: 'Snake creeps down', text: 'The left leg bends deeply and the right slides out, with the right hand threading along it.', breath: 'out' },
      { at: 251, name: 'Rise forward', text: 'Up through a right bow stance, the hook turning over behind.', breath: 'in' },
      { at: 253.7, name: 'Golden rooster', text: 'The left knee and left hand rise together.', breath: 'out' },
    ],
    notice: ['This side faces the camera, so the threading hand can be seen clearly.', 'The hooked arm stays at shoulder height even at the lowest point.'],
    purpose: 'As movement 16.',
    mistake: 'Letting the bent knee fall inward. It follows the toes.',
  },
  {
    n: 18, name: 'Jade Lady Works Shuttles', also: 'Fair Lady Works at Shuttles', hanzi: '左右穿梭', pinyin: 'Zuǒyòu Chuānsuō', start: 257.9, end: 274,
    summary: 'Two diagonal steps, each with one arm rolling up to shield and the other palm pushing.',
    phases: [
      { at: 258.6, name: 'Step down, hold the ball', text: 'The left foot lands with toes out. Hands gather around a ball, left above, as the right foot draws in.', breath: 'in' },
      { at: 262.5, name: 'Shuttle right', text: 'Step to the right diagonal. The right arm rolls up above the brow and the left palm pushes.', breath: 'out' },
      { at: 265.9, name: 'Hold the ball', text: 'Sit back slightly, then gather on the right leg, right hand above.', breath: 'in' },
      { at: 269.9, name: 'Shuttle left', text: 'Step to the left diagonal. The left arm rolls up and the right palm pushes.', breath: 'out' },
    ],
    notice: ['The steps go to the corners, about 30° either side of the line of travel.', 'The rising forearm rotates as it lifts, so the palm ends facing out.', 'The film captions name these by the pushing hand: “Left”, then “Right”.'],
    purpose: 'Lifting an attacking arm while striking beneath it.',
    mistake: 'Lifting the shoulder of the shielding arm.',
  },
  {
    n: 19, name: 'Needle at Sea Bottom', hanzi: '海底针', pinyin: 'Hǎidǐ Zhēn', start: 274, end: 281.6,
    summary: 'The hand lifts to the ear and then points straight down, like dropping a needle in deep water.',
    phases: [
      { at: 274.7, name: 'Follow step', text: 'The right foot steps up half a pace and takes the weight.', breath: 'in', focus: 'feet' },
      { at: 276.8, name: 'Lift', text: 'The waist turns right; the right hand draws up beside the ear as the left circles down in front.', breath: 'in' },
      { at: 278.4, name: 'Needle', text: 'The waist returns and the right hand spears down in front, fingers first. The left hand brushes to the hip; the left toes touch.', breath: 'out', focus: 'hands' },
    ],
    notice: ['The fold is at the hips. The back stays long.', 'The eyes look ahead and down, not at the feet.'],
    purpose: 'Breaking a wrist grip by dropping the weight.',
    mistake: 'Rounding the back and dropping the head.',
  },
  {
    n: 20, name: 'Ward Off and Push Away', also: 'Fan Through the Back', hanzi: '闪通臂', pinyin: 'Shǎn Tōngbì', start: 281.6, end: 287.4,
    summary: 'The body rises and opens like a fan.',
    phases: [
      { at: 282.3, name: 'Rise', text: 'The torso straightens. Both hands lift in front and the left foot picks up.', breath: 'in' },
      { at: 284, name: 'Open the fan', text: 'Step into a left bow stance. The right palm turns out above the temple and the left palm pushes forward.', breath: 'out' },
    ],
    notice: ['The arms open from the back, not from the hands.', 'The front hand, knee and nose share one direction.'],
    purpose: 'Raising an arm and striking the exposed ribs.',
    mistake: 'Straightening the front arm completely.',
  },
  {
    n: 21, name: 'Turn, Intercept, and Punch', also: 'Deflect, Parry, and Punch', hanzi: '转身搬拦捶', pinyin: 'Zhuǎnshēn Bānlánchuí', start: 287.4, end: 300.7,
    summary: 'A turn to face East again, then a back-fist, a parry, and the form’s only straight punch.',
    phases: [
      { at: 288, name: 'Turn', text: 'Sit into the right leg, turn the left toes in, then shift back left. The right hand closes to a fist as it comes down past the belly.', breath: 'in' },
      { at: 291.9, name: 'Deflect 搬 bān', text: 'The right foot gathers and steps out with toes turned out, as the right back-fist rolls over and forward.', breath: 'out' },
      { at: 294.8, name: 'Parry 拦 lán', text: 'Weight moves onto the right leg. The left foot steps through and the left palm sweeps in front; the fist returns to the waist.', breath: 'in' },
      { at: 297.3, name: 'Punch 捶 chuí', text: 'Shift into the left bow stance. The right fist turns upright and drives forward at chest height, left palm by the forearm.', breath: 'out', focus: 'hands' },
    ],
    notice: ['The fist rotates as it travels: palm up at the waist, thumb on top at the finish.', 'The punch is driven by the back leg and waist; the arm adds little.', 'The left hand does not drop. It guards the right forearm.'],
    purpose: 'Deflect one attack, parry the next, then punch through the gap.',
    mistake: 'Clenching the fist all the way through.',
  },
  {
    n: 22, name: 'As If Closing Shut', also: 'Apparent Close-Up', hanzi: '如封似闭', pinyin: 'Rúfēng Sìbì', start: 300.7, end: 307.8,
    summary: 'The punching arm is freed, the weight draws back, and both palms close the door.',
    phases: [
      { at: 301.3, name: 'Thread under', text: 'The left hand slides beneath the right forearm; the fist opens and both palms turn up.', breath: 'in', focus: 'hands' },
      { at: 303.1, name: 'Sit back', text: 'Weight draws into the right leg, left toes lift, and the palms turn over in front of the chest.', breath: 'in' },
      { at: 304.7, name: 'Push', text: 'Shift forward and push, palms shoulder-width apart.', breath: 'out' },
    ],
    notice: ['The hands come back because the body does. The elbows stay just off the ribs.', 'The palms dip before they push.'],
    purpose: 'Freeing a held wrist, then pushing.',
    mistake: 'Leaning back during the withdrawal.',
  },
  {
    n: 23, name: 'Cross Hands', hanzi: '十字手', pinyin: 'Shízìshǒu', start: 307.8, end: 317,
    summary: 'The body turns to face South again, opens wide, and gathers into a cross.',
    phases: [
      { at: 308.4, name: 'Turn and open', text: 'Weight shifts right and the left toes turn in. The right hand sweeps across to open both arms.', breath: 'in' },
      { at: 311.6, name: 'Gather', text: 'Weight returns to the left leg. The arms sink in a wide curve and the right foot steps in to shoulder width.', breath: 'out' },
      { at: 313.6, name: 'Cross', text: 'The wrists cross and rise in front of the chest, right hand outside, as the legs lengthen.', breath: 'in', focus: 'hands' },
    ],
    notice: ['The arms scoop low before they cross; the legs do the lowering.', 'The arms stay round, with space under the armpits.'],
    purpose: 'Closing the centre: guarding in every direction.',
    mistake: 'Bending forward to scoop.',
  },
  {
    n: 24, name: 'Concluding Posture', also: 'Closing', hanzi: '收势', pinyin: 'Shōushì', start: 317, end: 327.1,
    summary: 'The hands part and sink, the left foot comes home, and the form ends as it began.',
    phases: [
      { at: 317.8, name: 'Part and lower', text: 'The palms turn down, separate to shoulder width and sink to the thighs.', breath: 'out', focus: 'hands' },
      { at: 322.2, name: 'Close the stance', text: 'Weight settles right; the left foot lifts and comes in beside it.', breath: 'in', focus: 'feet' },
      { at: 324.3, name: 'Stand', text: 'Still, as at the beginning.', breath: 'out' },
    ],
    notice: ['The last step undoes the first one: the same foot, in reverse.', 'The stillness is part of the form.'],
    purpose: 'Returning to rest.',
    mistake: 'Relaxing before the movement has finished.',
  },
];
