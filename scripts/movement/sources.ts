// Where recorded movement comes from: what each source is, on what terms, and how to fetch it. The files themselves are never
// committed (meta/design/movement-library.md).

export interface File {
  /** its name on this machine */
  name: string;
  url: string;
  /** as the source gives them; one that gives none is held to the SHA-256 of our first fetch (fetched.json) */
  bytes?: number;
  md5?: string;
  sha1?: string;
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
const YOGA_AT =
  'https://raw.githubusercontent.com/syntithenai/open-yoga-poses/36b699fb4c7b05d707094539077a7270bc07f11e';

export const DATABASES = {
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
    licence: 'Zenodo: CC BY 4.0. The authors’ README: CC BY-NC-SA 4.0. The stricter is followed.',
    credit:
      'Tits, M., Laraba, S., Caulier, E., Tilmanne, J., & Dutoit, T. (2018). UMONS-TAICHI: A Multimodal Motion Capture Dataset of Expertise in Taijiquan Gestures. Data in Brief. https://doi.org/10.1016/j.dib.2018.05.088',
    shares: 'with credit, not for sale, on the same terms',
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
