/**
 * Official Yang-style Taijiquan foundations & reference notes:
 * - Yang Chengfu's Ten Essentials (太极拳十要, 1934)
 * - Official 1956 Chinese National Sports Commission Simplified 24-Form core stances & hand shapes
 */

export interface Essential {
  n: number;
  hanzi: string;
  pinyin: string;
  title: string;
  text: string;
}

export const TEN_ESSENTIALS: Essential[] = [
  {
    n: 1,
    hanzi: '虚领顶劲',
    pinyin: 'Xūlíng Dǐngjìn',
    title: 'Suspend the crown lightly',
    text: 'Keep the head upright as though lifted by a silk thread at the crown, with the neck relaxed and chin softly tucked. Never tilt the head or stiffen the neck.',
  },
  {
    n: 2,
    hanzi: '含胸拔背',
    pinyin: 'Hánxiōng Bábèi',
    title: 'Contain the chest and round the back',
    text: 'Relax the sternum gently inward without slouching so the upper back broadens smoothly. This lets the breath sink naturally and connects the arms through the spine.',
  },
  {
    n: 3,
    hanzi: '松腰',
    pinyin: 'Sōngyāo',
    title: 'Loosen the waist',
    text: 'The waist is the commander of the whole body. Every weight shift, turn, and arm arc originates from a loose waist and folding hip creases (kuà), never from rigid limbs.',
  },
  {
    n: 4,
    hanzi: '分虚实',
    pinyin: 'Fēn Xūshí',
    title: 'Distinguish full and empty',
    text: 'At every moment know which leg bears weight (full / substantial) and which is free to step or pivot (empty / insubstantial). Avoid standing stalled 50/50 when transitioning.',
  },
  {
    n: 5,
    hanzi: '沉肩坠肘',
    pinyin: 'Chénjiān Zhuìzhǒu',
    title: 'Sink the shoulders and drop the elbows',
    text: 'Let the shoulder joints release downward and keep the elbows heavy and slightly bent below the wrists. Raised shoulders break your root and float the breath.',
  },
  {
    n: 6,
    hanzi: '用意不用力',
    pinyin: 'Yòngyì Bùyònglì',
    title: 'Use intent rather than brute force',
    text: 'Guide every movement with calm attention and structural alignment instead of muscular straining. Soft does not mean limp—seek buoyant, spring-like structure.',
  },
  {
    n: 7,
    hanzi: '上下相随',
    pinyin: 'Shàngxià Xiāngsuí',
    title: 'Coordinate upper and lower body',
    text: 'Rooted in the feet, driven by the legs, directed by the waist, and expressed in the fingers. Stepping foot, shifting knee, turning waist, and arriving hand finish together.',
  },
  {
    n: 8,
    hanzi: '内外相合',
    pinyin: 'Nèiwài Xiānghé',
    title: 'Harmonise internal and external',
    text: 'Unite mind, breath, and gaze with the outer shape. Inhale softly as movements gather and store; exhale smoothly as movements open, push, or settle.',
  },
  {
    n: 9,
    hanzi: '相连不断',
    pinyin: 'Xiānglián Bùduàn',
    title: 'Move continuously without breaks',
    text: 'Flow like drawing a single silk thread from a cocoon—unhurried, circular, and unbroken from Commencing Form through Closing Form.',
  },
  {
    n: 10,
    hanzi: '动中求静',
    pinyin: 'Dòngzhōng Qiújìng',
    title: 'Seek stillness within movement',
    text: 'Though the body moves steadily through all 24 postures, the mind remains unhurried, quiet, and settled, with deep, natural breathing throughout.',
  },
];

export const OFFICIAL_SOURCES = [
  {
    title: 'Simplified "Taijiquan" (简化太极拳)',
    detail: 'Chinese National Physical Culture & Sports Commission (1956), standardized by Li Tianji and colleagues; Foreign Languages Press, Beijing. Source of the official 24-movement sequence, stance widths (~30 cm), foot angles (30°–60°), and traditional solid/dashed diagram conventions.',
  },
  {
    title: 'The Essence and Applications of Taijiquan (太极拳体用全书)',
    detail: 'Yang Chengfu (1934). Source of the Ten Essentials (太极拳十要), seated palm, hollow chest, sunk elbows, and internal alignment principles.',
  },
  {
    title: 'Chinese Wushu Association / IWUF 24-Form Standard',
    detail: 'Modern competition criteria for upright spine, gaze coordination (yǎnshén), balance in heel kicks and Golden Rooster, and continuous waist-led transitions.',
  },
  {
    title: 'Demonstration Film by Gao Jiamin (高佳敏)',
    detail: 'The 3D motion, cloth drape, and timing come directly from Gao Jiamin’s performance (footage credited to taiji.de; English titles Robert C. Martin; Chinese titles K.S. Teow).',
  },
];
