// Where recorded movement comes from: what each source is, on what terms, and how to fetch it. The files themselves are never
// committed (meta/design/movement-library.md).

import fs from 'node:fs';

export interface File {
  /** its name on this machine */
  name: string;
  url: string;
  /** as the source gives them; one that gives none is held to the SHA-256 of our first fetch (fetched.json) */
  bytes?: number;
  md5?: string;
  sha1?: string;
  sha256?: string;
  /** for a file with terms, a performer and a subject of its own */
  own?: { page: string; licence: string; credit: string; person: string; says: string };
}
export interface Database {
  title: string;
  page: string;
  /** in the source's own words */
  licence: string;
  credit: string;
  /** what may be published of what is made from it: from the licence, read by us */
  shares:
    | 'freely'
    | 'with credit, on the same terms'
    | 'with credit, not for sale'
    | 'with credit, not for sale, on the same terms';
  /** what it has, for whoever chooses */
  holds: string;
  files: readonly File[];
}

/** the CMU recordings of whole-body practice: tai chi, karate, yoga, stretching, dance, acrobatics */
const CMU: Record<string, readonly number[]> = {
  '05': [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
  '12': [4],
  '14': [1, 2, 3, 6, 14, 20],
  '42': [1],
  '49': [2, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22],
  '86': [1, 2, 3, 4, 5, 6, 7, 8],
  '88': [3, 4, 6, 7, 9, 10, 11],
  '90': [2, 3, 4, 5, 6, 7],
  '111': [38, 39, 40, 41],
  '113': [28, 29],
  '135': [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  '144': [...Array(34).keys()].map((i) => i + 1),
};
const PINNED = 'https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/09a07f54f3bbb58797325f009282d0b2048a2871';
const zenodo = (name: string, bytes: number, md5: string): File => ({
  ...{ name, bytes, md5 },
  url: `https://zenodo.org/api/records/2784581/files/${name}/content`,
});
const figshare = (name: string, id: number, bytes: number, md5: string): File => ({
  ...{ name, bytes, md5 },
  url: `https://ndownloader.figshare.com/files/${id}`,
});

const commons = (at: string, bytes: number, sha1: string, licence: string, author: string, says: string): File => {
  const name = decodeURIComponent(at.split('/').at(-1) as string);
  const page = `https://commons.wikimedia.org/wiki/File:${at.split('/').at(-1)}`;
  return {
    ...{ name, bytes, sha1, url: `https://upload.wikimedia.org/wikipedia/commons/${at}` },
    own: { page, licence, credit: `${author}, Wikimedia Commons`, person: author, says },
  };
};
const archive = (id: string, file: string, bytes: number, md5: string, author: string, says: string): File => ({
  ...{ name: `${id}.mp4`, bytes, md5, url: `https://archive.org/download/${id}/${encodeURIComponent(file)}` },
  own: {
    page: `https://archive.org/details/${id}`,
    licence: 'Public Domain Mark 1.0, as its uploader says',
    credit: `${author}, Internet Archive`,
    ...{ person: author, says },
  },
});

/** the recordings of HOLD that are taken, with their bytes: everything done with boxes and chairs, the reaching, and one or two
 * of each way of walking and running. (It has many more of those, and each a second time in a mirror and at four fifths the size.) */
const HOLD = `
  A1_3_blade 1486702, A2_2_blade 1848867, A3_2_blade 1992184, A4_2_blade 1621250, B1_2_blade 1471003,
  B2_2_blade 1699260, B3_2_blade 1505090, B4_2_blade 1684999, B5_2_blade 2107048, B6_2_blade 1885054,
  B6_4_blade 2174015, Backward_Walk_Align_Take_001 972152, Backward_Walk_Align_Take_002 839918,
  Backward_Walk_Align_Take_003 835112, Backward_Walk_Align_Take_004 789535, Backward_Walk_Strafe_Take_001 757986,
  Backward_Walk_Strafe_Take_002 783499, Backward_Walk_Strafe_Take_003 653440, Backward_Walk_Strafe_Take_004 685407,
  BiNarrowAR_000 15731806, BimanualARStepAndReach_004 10237915, C1_Fast 567051, C1_Medium 564118, C1_Slow 296736,
  C2_Fast 566479, C2_Medium 678675, C2_Slow 412309, C3_Fast 507615, C3_Medium 590665, C3_Slow 367377,
  C4_Fast 481656, C4_Medium 493149, C4_Slow 286373, D1_Fast 529181, D1_Medium 529311, D1_Slow 590998,
  D2_Fast 522412, D2_Medium 585226, D2_Slow 675462, D3_Fast 530000, D3_Medium 566014, D3_Slow 658969,
  D4_Fast 500648, D4_Medium 539264, D4_Slow 554032, D5_Fast 422012, D5_Fast_2 468606, D5_Medium 458601,
  D5_Slow 623371, D6_Fast 610757, D6_Medium 662747, D6_Slow 726903, E1 1822859, E2 2506371, E3 2137098, E4 1994360,
  E5 2136931, F1 649280, F2 504648, F3 429053, F4 533399, G1 559359, G2 534734, G3 502555, G4 528586, G4_2 519369,
  H1 610663, H10 727487, H11 721240, H2 504124, H3 647849, H4 592403, H5 609087, H6 631624, H7 708279, H8 716861,
  H9 694802, I1 1415679, I10 1700510, I11 1619310, I12 1693366, I13 1498160, I14 1467031, I15 1509833, I16 891212,
  I2 1407134, I3 1582155, I4 1475248, I5 1228157, I6 1469829, I7 1323326, I8 1547826, I9 1619264, J1 1226434,
  J1_Shoulder_Push 1370671, J2 1397482, J2_Shoulder_Push 1714230, J3 1208854, J3_Shoulder_Push 1511880, J4 1268834,
  J4_Shoulder_Push 1457492, K1 2271647, K2 2315480, K3 1935065, K4 2343984, K5 3632038, L1 1547225, L2 1726244,
  L3 1865772, L4 1843756, L5 2194003, L6 2468774, M1 3092707, M4 3141276, M5 2890614, M6 3539745, M7 2690267,
  N1 1062614, N2 1031751, N3 1115552, N4 1023671, S0_fast_walk_0 6232246, S0_normal_walk_0 8354756,
  S0_slow_walk_0 12367709, S0_sprint_0 5571614, SingleHandAR_003 15073437, Walk_Jog_Random_Take_001 11385792,
  Walk_Random_Speed_Transitions_Take_001 11560647, Walk_Random_Take_002 3113381, Walk_Random_Take_005 3145042,
  fast_sidestep 2522402, natural_reach_1st_depth_left_side_10 12264354,
  natural_reach_1st_depth_right_side_07 10659057, natural_reach_2nd_depth_left_side_11 14152802,
  natural_reach_2nd_depth_right_side_08 12278330, natural_reach_3rd_depth_left_side_12 16471943,
  natural_reach_3rd_depth_right_side_09 16963381, normal_sidestep 5022234, push_recover_from_stand 14561184,
  s0_jog_000 2113170, s3_jog_000 9209406, shuffle_turn_in_place 18685545, slow_sidestep 10654403,
  squating_000 6556551, squatting_001 2935287, stand_and_reach_1st_depth_left_side_04 11450919,
  stand_and_reach_1st_depth_right_side_01 10623835, stand_and_reach_2nd_depth_left_side_05 11613015,
  stand_and_reach_2nd_depth_right_side_02 10691013, stand_and_reach_3rd_depth_left_side_06 11996219,
  stand_and_reach_3rd_depth_right_side_03 11803933, u4_mixed_sharp_000 5820257, u4_mixed_smooth_000 12041244,
  unstructured_step_14 32574168
`;
const HOLD_AT =
  'https://media.githubusercontent.com/media/rai-opensource/hold/f80b04d384d4ec8922c88deada878c88597a3cf9/data/bvh/100_percent_scale';
const accad = (who: string, bytes: number): File => ({
  ...{ name: `${who}_bvh.zip`, bytes, url: `https://accad.osu.edu/sites/accad.osu.edu/files/${who}_bvh.zip` },
});

/** the yoga poses of Open Yoga Poses, by their names there */
const YOGA = `
anahata-chakra-natarajasana anantasana aranyasana archers ardha-chandrachapasana-prep ardha-chandrasana-namaskar
ardha-matsyendrasana-2 ardha-navasana ardha-padmasana ardha-purvottanasana ardha-ushtrasana ardha-vayu-muktyasana
baddha-hasta-utthita-stiti-vayu-muktyasana-prep baddha-malasana baddha-natarajasana baddha-virabhadrasana-1 banana
bharadvajasana-1 bhujangasana-1 big-toe bird-dog bird-of-paradise boat both-feet-behind-the-head-i
both-feet-behind-the-head-ii bound-angle bound-revolved-chair bound-side-angle bow breath-belly breath-bhastrika
breath-bhramari breath-dirga breath-kapalabhati breath-kumbhaka breath-nadi-shodhana breath-sama-vritti
breath-sheetali breath-ujjayi bridge camel cat chair chair-eagle-arms chair-figure-four chair-hinge-fold
chair-mountain chair-pigeon chair-sit-to-stand chair-spine-twist chair-standing-hinge childs chin-stand cobra corpse
cow cow-face crane cross-legged-forward-fold crow-kakasana crow-prep dancer deaf-mans dolphin downward-facing-dog
dragonfly eagle easy eight-angle eight-point eka-hasta-parshvasana eka-pada-indudalasana eka-pada-raja-kapotasana-1-b
eka-pada-setu-bandhasana eka-pada-utkatasana-1 eka-pada-utkatasana-2 eka-pada-uttanasana-2
eka-padangushta-vasishtasana elbow-balance elephant-trunk embryo-in-womb extended-side-angle extended-side-plank
extended-standing-hand-to-big-toe extended-supine-hand-to-big-toe figure-four fire-log firefly fish floating-stick
flying-man flying-pigeon flying-warrior foot-behind-the-head-i foot-behind-the-head-ii forearm-balance
four-limbed-staff frog front-splits garland gate gherandasana-6 goddess gorakshasana gorilla half-bow half-handstand
half-pigeon half-splits half-standing-forward-bend handstand happy-baby hasta-pada-parivritta-ardha-chandrachapasana
head-to-knee head-to-knee-i head-to-knee-ii head-to-knee-iii headstand-prep hero heron high-lunge hindolasana horse
humble-flamingo indudalasana inverted-staff janu-garudasana jatara-parivartanasana kalyasana kapotasana khanjanasana
knee-lift kneeling konasana laghuvajrasana legs-up-wall lizard locust-i locust-ii locust-iii lotus low-lunge
low-lunge-quad lunge makara-dandasana makarasana mat-eagle-arms morning-stretch mountain niralamba-sarvangasana
niralamba-vyaghrasana noose one-legged-king-pigeon padangushta-dhanurasana paripurna-bhujangasana
paripurna-matsyendrasana paripurna-navasana parivritta-anjaneyasana parivritta-baddha-sukhasana parivritta-balasana
parivritta-janu-shirshasana parivritta-krounchasana parivritta-parshva-konasana parivritta-samakonasana
parivritta-sukhasana parivritta-virasana parshva-anjaneyasana parshva-karnapidasana parshva-kukkutasana
parshva-sukhasana parshva-uttanasana parshva-vrikshasana parshvasana patan-vrikshasana peacock pendant pigeon plank
plow prapada-utkatasana prapadasana prasarita-padottanasana-5 puppy pyramid raja-kapotasana reclined-bent-knees
reclining-butterfly reverse-corpse reverse-warrior revolved-bird-of-paradise revolved-chair revolved-half-moon
revolved-standing-hand-to-big-toe revolved-triangle revolved-wide-legged-forward-bend rooster sage-gherandas
sage-marichis-i sage-marichis-ii sage-marichis-iii sage-marichis-iv salamba-parivid-pada-bhujangasana sasangasana
sayana-dandasana scorpion seated-cactus-arms seated-cat seated-cow seated-forward-bend-i seated-forward-bend-ii
seated-forward-bend-iii seated-gate seated-half-bound-lotus-forward-bend seated-rest seated-three-limbed-forward-bend
seated-twist seated-warrior-arms shalabhasana shoulder-pressing side-crow side-lunge side-plank
side-wide-legged-forward-bend sleeping-yogi snake sphinx staff standing-back-bend standing-foot-behind-the-head
standing-foot-to-head standing-forward-bend standing-half-bound-lotus-forward-bend standing-hand-to-big-toe
standing-hinge standing-side-bend standing-splits sukha-matsyasana sukha-pashasana sukha-vrikshasana
supine-foot-to-head supine-hand-to-big-toe supine-spinal-twist supine-straddle supported-calf-raise
supported-headstand supported-shoulder-stand supta-padmasana supta-virasana surya-yantrasana-1 table tadasana-namaskar
tadasana-urdhva-baddha-hastasana tandavasana thread-needle thunderbolt tiger tiryang-mukhottanasana tittibhasana-3-a
toe-stand tortoise tree trianga-mukhaikapada-paschimottanasana triangle tripod-headstand tulya-baddha-konasana-1
upavishta-prapadasana upward-facing-dog upward-plank upward-salute urdhva-hasta-prapadasana
utthita-pada-vishama-salamba-bhujangasana utthita-trikonasana viparita-kurmasana viparita-shalabhasana
vishama-ashtavakrasana vishama-setu-bandha-sarvangasana vrikshasana-namaskar warrior-i warrior-ii warrior-iii
waterfall wheel wide-legged-forward-bend-arms-wrapped wide-legged-forward-bend-i wide-legged-forward-bend-ii
wide-legged-forward-bend-iii wide-legged-forward-bend-iv wide-seated-fold wide-splits wild-thing wind-removing
`;
/** where a person can look at one of their files, by its name */
export const YOGA_PAGE =
  'https://github.com/syntithenai/open-yoga-poses/blob/36b699fb4c7b05d707094539077a7270bc07f11e/poses';
const YOGA_AT =
  'https://raw.githubusercontent.com/syntithenai/open-yoga-poses/36b699fb4c7b05d707094539077a7270bc07f11e';

/** Of BEAT's 2,508 recordings, 120: from each of its 30 people one talk and one conversation, both plain, and two of the seven
 * feelings, by turns. Path there, bytes and SHA-256. */
const BEAT = JSON.parse(fs.readFileSync(new URL('beat.json', import.meta.url), 'utf8')) as [string, number, string][];

export const DATABASES = {
  beat: {
    title: 'BEAT: Body-Expression-Audio-Text',
    page: 'https://huggingface.co/datasets/H-Liu1997/BEAT',
    licence: 'Apache License 2.0',
    credit:
      'Liu, H., Zhu, Z., Iwamoto, N., Peng, Y., Li, Z., Zhou, Y., Bozkurt, E., & Zheng, B. (2022). BEAT: A Large-Scale Semantic and Emotional Multi-Modal Dataset for Conversational Gestures Synthesis. ECCV.',
    shares: 'freely',
    holds: '30 people who talk, plainly and with seven feelings: the body, every finger, and the face as ARKit has it.',
    files: BEAT.map(([path, bytes, sha256]) => ({
      ...{ name: path.split('/').at(-1) as string, bytes, sha256 },
      url: `https://huggingface.co/datasets/H-Liu1997/BEAT/resolve/main/beat_english_v0.2.1/beat_english_v0.2.1/${path}`,
    })),
  },
  still: {
    title: 'Headphones–Speakers: human standstill and micromotion to music',
    page: 'https://zenodo.org/records/22040643',
    licence: 'Creative Commons Attribution 4.0 International',
    credit:
      'Zelechowska, A., Gonzalez-Sanchez, V. E., & Jensenius, A. R. Headphones–Speakers. fourMs Lab, University of Oslo.',
    shares: 'freely',
    holds: '42 people who only stand, for eight minutes twice: 20 markers, and a belt that follows the breath.',
    files: [
      {
        ...{ name: 'HpSp.zip', bytes: 1801477521, md5: '4a3b8404ba7934c1e838845b37ddc665' },
        url: 'https://zenodo.org/api/records/22040643/files/HpSp.zip/content',
      },
    ],
  },
  signs: {
    title: 'Sign Language Mocap Archive',
    page: 'https://github.com/StudioGalt/Sign-Language-Mocap-Archive',
    licence: 'CC0 1.0',
    credit: 'Studio Galt, Sign Language Mocap Archive. https://doi.org/10.5281/zenodo.24378054',
    shares: 'freely',
    holds:
      'About 2,700 signs of American Sign Language, its letters and numbers, by one signer: the arms and every finger.',
    files: [
      {
        ...{ name: 'signs.zip', bytes: 144556398 },
        sha256: '5c775c941d31710fcccaa69743451b94ff0de09641a398615f3465cef61aaff3',
        url: 'https://huggingface.co/datasets/StudioGaltMocap/sign-language-mocap-archive/resolve/main/packs/SLMA-2026-12-01-json.zip',
      },
    ],
  },
  cmu: {
    title: 'CMU Graphics Lab Motion Capture Database, as BVH by Bruce Hahne',
    page: 'http://mocap.cs.cmu.edu',
    licence:
      'This data is free for use in research projects. You may include this data in commercially-sold products, but you may not resell this data directly, even in converted form.',
    credit:
      'The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. BVH conversion by Bruce Hahne.',
    shares: 'freely',
    holds: 'Tai chi, karate kata, yoga, stretching, dance and acrobatics; mostly one performer for each.',
    files: [
      { name: 'index.txt', url: `${PINNED}/cmu-mocap-index-text.txt` },
      ...Object.entries(CMU).flatMap(([who, trials]) =>
        trials.map((trial) => {
          const name = `${who}_${String(trial).padStart(2, '0')}.bvh`;
          return { name, url: `${PINNED}/data/${who.padStart(3, '0')}/${name}` };
        }),
      ),
    ],
  },
  umons: {
    title: 'UMONS-TAICHI',
    page: 'https://zenodo.org/records/2784581',
    licence: 'Creative Commons Attribution 4.0 International, as published at Zenodo',
    credit:
      'Tits, M., Laraba, S., Caulier, E., Tilmanne, J., & Dutoit, T. (2018). UMONS-TAICHI: A Multimodal Motion Capture Dataset of Expertise in Taijiquan Gestures. Data in Brief. https://doi.org/10.1016/j.dib.2018.05.088',
    shares: 'freely',
    holds: '13 techniques of tai chi by 12 people, about 2200 samples: 68 markers, and a Kinect at the same time.',
    files: [
      zenodo('Labels.zip', 42456, '35de96a035c9d3b41619ac1f9932f946'),
      zenodo('Segmented_Kinect.zip', 152968528, 'f783bbe1c8c19dbebb9ca3dbc2265f83'),
      zenodo('Segmented_C3D.zip', 2668864662, '6b2746280984014fb18a59f38d0a95d2'),
    ],
  },
  kyokushin: {
    title: 'Multimodal dataset of 37 Kyokushin karate athletes',
    page: 'https://doi.org/10.6084/m9.figshare.12315629',
    licence: 'CC0',
    credit: 'Szczęsna, A. et al., Scientific Data (2021). https://doi.org/10.1038/s41597-021-00801-5',
    shares: 'freely',
    holds: 'Reverse punch and front, roundhouse and spinning back kicks by 37 people, 3229 in all: 39 markers.',
    files: [figshare('Karate.zip', 24601187, 9865898389, 'b7f9da78ee9665c401dc0f45d3608e9f')],
  },
  stances: {
    title: 'A Biomechanical Dataset of Fundamental Karate-dō Stances',
    page: 'https://doi.org/10.6084/m9.figshare.32288943',
    licence: 'CC0, by its README (figshare’s own licence field is empty)',
    credit: 'Pavani et al. (2026). https://doi.org/10.6084/m9.figshare.32288943',
    shares: 'freely',
    holds: 'Reverse punch from three stances by 12 people, 180 trials: joints worked out from many cameras.',
    files: [
      figshare('README.md', 72320449, 15272, '9484935d91df64bbea7eac23b225b7b8'),
      figshare('KDS_kinematic_timeseries.zip', 64605942, 108305530, '581336c57147c2f1218a5f5781598c28'),
      figshare('KDS_kinematic_raw_c3d.zip', 64605945, 851767443, 'be86b53f8382146babc2058eb7c8f031'),
    ],
  },
  aist: {
    title: 'AIST++ dance motions',
    page: 'https://google.github.io/aistplusplus_dataset/',
    licence:
      'The annotations are licensed by Google LLC under CC BY 4.0 license. (The AIST videos are not, and are not fetched.)',
    credit:
      'Li, R., Yang, S., Ross, D. A., & Kanazawa, A. (2021). AI Choreographer: Music Conditioned 3D Dance Generation with AIST++. ICCV.',
    shares: 'freely',
    holds: '1408 dances of 10 kinds by 30 people, as joint turns.',
    files: [
      {
        name: 'motions.zip',
        url: 'https://github.com/google/aistplusplus_dataset/releases/download/v1.0/motions.zip',
      },
    ],
  },
  hold: {
    title: 'HOLD: Humanoid Omniskill Loco-manipulation Dataset',
    page: 'https://github.com/rai-opensource/hold',
    licence: 'Creative Commons Attribution 4.0 International',
    credit: 'RAI Institute and Boston Dynamics (2026). HOLD. Performed by Jonathan Foster.',
    shares: 'freely',
    holds:
      'One person walking, running, turning, sidestepping, reaching, squatting, and at work with boxes and a chair.',
    files: HOLD.trim()
      .split(/,\s*/)
      .map((one) => one.split(' ') as [string, string])
      .map(([name, bytes]) => ({ name: `${name}.bvh`, bytes: Number(bytes), url: `${HOLD_AT}/${name}.bvh` })),
  },
  style: {
    title: '100STYLE',
    page: 'https://www.ianxmason.com/100style/',
    licence: 'Creative Commons Attribution 4.0 International',
    credit:
      'Mason, I., Starke, S., & Komura, T. (2022). Real-Time Style Modelling of Human Locomotion via Feature-Wise Transformations and Local Motion Phases.',
    shares: 'freely',
    holds: 'One person standing, walking and running in 100 put-on ways: angry, old, proud, on tiptoe, as a robot.',
    files: [
      {
        ...{ name: '100STYLE.zip', bytes: 1468515354, md5: '3cf627852fd8192024c04a8d0ef49583' },
        url: 'https://zenodo.org/api/records/8127870/files/100STYLE.zip/content',
      },
    ],
  },
  accad: {
    title: 'ACCAD Open Motion Project',
    page: 'https://accad.ohio-state.edu/research/motion-lab/mocap-system-and-data',
    licence: 'Creative Commons Attribution 3.0 Unported License',
    credit: 'Open Motion Project by ACCAD/The Ohio State University',
    shares: 'freely',
    holds:
      'Three people: standing, walking, running, lifting a box, crouching, lying down, crawling; and one, martial arts.',
    files: [accad('Female1', 5171377), accad('Male1', 3283636), accad('Male2', 7242625)],
  },
  korean: {
    title: 'Emotional body motion data',
    page: 'https://zenodo.org/records/10052504',
    licence: 'Creative Commons Attribution 4.0 International',
    credit: 'Jung, M., Cho, Y., Kim, J., Kim, H., & Kim, K. (2023). Emotional body motion data.',
    shares: 'freely',
    holds: '29 people, none of them actors, who act seven feelings with their whole body, 5 seconds at a time.',
    files: [
      {
        ...{ name: 'motion.zip', bytes: 304786747, md5: '03965a5bb33369c5ba22338fd4ca783a' },
        url: 'https://zenodo.org/api/records/10052504/files/Emotional%20Body%20Motion%20Data.zip/content',
      },
    ],
  },
  mpi: {
    title: 'MPI Emotional Body Expressions Database for Narrative Scenarios',
    page: 'https://doi.org/10.6084/m9.figshare.1220428.v1',
    licence: 'Creative Commons Attribution 4.0 International',
    credit:
      'Volkova, E., de la Rosa, S., Bülthoff, H. H., & Mohler, B. (2014). The MPI Emotional Body Expressions Database for Narrative Scenarios.',
    shares: 'freely',
    // (the file is as its site has it, by its size and MD5, and it breaks off: the other people are not in it)
    holds: 'Two people who tell stories and act ten feelings.',
    files: [figshare('bvh.zip', 1763862, 50099276, 'fceb078bafc1a0002fb7b0a3a81e3079')],
  },
  yoga: {
    title: 'Open Yoga Poses',
    page: 'https://github.com/syntithenai/open-yoga-poses',
    licence: 'CC BY-SA 4.0',
    credit:
      'Pose data from Open Yoga Poses (https://github.com/syntithenai/open-yoga-poses), © Steve Ryan and contributors',
    shares: 'with credit, on the same terms',
    holds: '291 yoga poses, fitted from photographs and refined by hand, on the same rig as our body. No movement.',
    files: [
      { name: 'catalog.json', url: `${YOGA_AT}/catalog.json` },
      ...YOGA.trim()
        .split(/\s+/)
        .map((name) => ({ name: `${name}.json`, url: `${YOGA_AT}/poses/${name}.json` })),
    ],
  },
  videos: {
    title: 'Videos of one person each, openly licensed, and the model that sees the person in them',
    page: 'https://commons.wikimedia.org and https://archive.org',
    licence: 'Each its own: see the file. The model: Apache License 2.0.',
    credit: 'Each its own: see the file. The model: MediaPipe Pose Landmarker (heavy), Google.',
    shares: 'freely',
    holds: 'Sun salutation, headstand, karate kata and basics, wushu, tai chi, exercise.',
    files: [
      {
        name: 'pose_landmarker_heavy.task',
        url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task',
        bytes: 30664242,
      },
      ...[
        [
          'b/b7/Surya_namaskar.ogv',
          3451840,
          '34494bcca9740cf9ac7f2891a8588bc236944442',
          'CC BY-SA 3.0',
          'Joseph Renger',
          'sun salutation',
        ],
        [
          'e/e4/A_position_of_Sirsasana.ogv',
          13407662,
          '448599e63c6a1c9c8417fee4834ff4485b988c54',
          'CC BY-SA 3.0',
          'Thamizhpparithi Maari',
          'headstand (sirsasana)',
        ],
        [
          '9/98/Heian_Godan.ogv',
          49448648,
          '62d7eb3992ba2658012ed3be761124e927b52dea',
          'CC BY 2.0',
          'ColoradoKarateClub',
          'karate kata Heian Godan',
        ],
        [
          'd/d6/Kihon_for_the_6th_kyu_test.ogv',
          44192150,
          'a43411099bf19bd6269ac2225190b4845905d492',
          'CC BY 2.0',
          'ColoradoKarateClub',
          'karate basics (kihon)',
        ],
        [
          'e/e4/Alex_Chui_Quan_-_drunken_form.webm',
          29497455,
          '6d089d4b8d18727858a63879c2761595af9f80a3',
          'CC BY-SA 3.0',
          'TMDNE',
          'wushu, drunken form',
        ],
        [
          '5/57/Jumping_jacks_and_burpees.webm',
          6544177,
          'de0408ee2f90afba376f23d86f48d6c98d4eb42b',
          'CC BY-SA 4.0',
          'Taco Fleur',
          'jumping jacks and burpees',
        ],
      ].map((one) => commons(...(one as Parameters<typeof commons>))),
      ...[
        [
          'Tai-Chi-Apeldoorn-Yang-Stijl',
          '20160807_173906.mp4',
          130542073,
          'c3598e3a8486d0317b0e29b67ef76152',
          'Douwe Geluk',
          'tai chi, Yang style, 37 forms',
        ],
        [
          'small-circle-form-tai-chi-apeldoorn',
          'smallcircleform.mp4',
          40104398,
          'f662e0e4078cd14a5a5a75038dcf8b0d',
          'Douwe Geluk',
          'tai chi, small circle form',
        ],
        [
          'TSUBAKICOLLECTION',
          'AndrewTsubaki-TaiChiDemo.mp4',
          73548800,
          'e0725dea194aaa0b0d399855231e11a1',
          'Andrew Tsubaki',
          'tai chi demonstration',
        ],
      ].map((one) => archive(...(one as Parameters<typeof archive>))),
    ],
  },
  webcam: {
    title: 'What the webcam needs besides: the models that see hands and faces, and how our rig’s face moves',
    page: 'https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker, https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker and https://github.com/makehumancommunity/makehuman',
    licence: 'The models: Apache License 2.0. The face’s pose units: CC0.',
    credit:
      'MediaPipe Hand Landmarker and Face Landmarker, Google. Face pose units: Data Collection AB, Joel Palmius, Jonas Hauquier.',
    shares: 'freely',
    holds: 'No movement: two models, and 59 things a face does, as turns of the bones that our body has.',
    files: [
      {
        name: 'hand_landmarker.task',
        url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
        bytes: 7819105,
      },
      {
        name: 'face_landmarker.task',
        url: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
        bytes: 3758596,
      },
      ...['bvh', 'json'].map((kind) => ({
        name: `face-poseunits.${kind}`,
        url: `https://raw.githubusercontent.com/makehumancommunity/makehuman/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/poseunits/face-poseunits.${kind}`,
      })),
    ],
  },
} satisfies Record<string, Database>;
