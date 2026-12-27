// Where recorded movement comes from: what each source is, on what terms, and how to fetch it. The files themselves are never
// committed (meta/design/movement-library.md).

export interface File {
  /** its name on this machine */
  name: string;
  url: string;
  /** as the source gives them; one that gives none is held to the SHA-256 of our first fetch (fetched.json) */
  bytes?: number;
  md5?: string;
}
export interface Database {
  title: string;
  page: string;
  /** in the source's own words */
  licence: string;
  credit: string;
  /** what may be published of what is made from it: from the licence, read by us */
  shares: 'freely' | 'with credit, not for sale' | 'with credit, not for sale, on the same terms';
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
} satisfies Record<string, Database>;
