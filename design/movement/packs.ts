// A proposal: the packs that are not built yet, with every pose that the movement library lists and no pack has. They hang from those that
// are built (scripts/movement/packs/) or from one another. `propose.ts` checks and counts them, and the page at /poses/ shows them.

/** what each pack that is built is for */
export const BUILT: Record<string, string> = {
  Core: 'The poses that all the others are got to by.',
  'Seated stretches': 'Folds, twists and boats from a seat with the legs long.',
};

export interface Proposed {
  name: string;
  /** one line: what it is for */
  says: string;
  /** the packs that it hangs from */
  requires: readonly string[];
  /** from a pose that is there already, to each that is got to from it */
  tree: readonly (readonly [from: string, to: readonly string[]])[];
  /** more links, so that one need not go back the way one came */
  more: readonly (readonly [string, string])[];
}
export const PROPOSED: readonly Proposed[] = [
  {
    name: 'Talking and waiting',
    says: 'How people stand while they talk, listen and wait.',
    requires: ['Core'],
    tree: [
      [
        'Standing at ease',
        [
          'Hands clasped at the waist',
          'Talking, hands low',
          'Arms slightly out',
          'Hands on hips',
          'Arms behind',
          'Arms folded low',
        ],
      ],
      [
        'Talking, hands low',
        ['Talking, hands raised', 'Gesturing with one hand', 'Signing, arms wide', 'Raising one hand'],
      ],
      ['Gesturing with one hand', ['Pointing forward', 'Hand to the chin']],
      ['Raising one hand', ['One arm raised beside the head']],
      ['Hands on hips', ['One hand on the hip', 'One hand at the waist', 'Hands on hips, legs crossed']],
      ['One hand on the hip', ['Hand on the hip, one hand raised', 'Hand on the hip, pointing']],
      ['Arms folded low', ['Arms crossed', 'Holding the elbow']],
      ['Arms behind', ['Hands behind the back']],
    ],
    more: [
      ['Hand to the chin', 'Holding the elbow'],
      ['Talking, hands raised', 'Gesturing with one hand'],
      ['Arms crossed', 'Hand to the chin'],
      ['Hands clasped at the waist', 'Talking, hands low'],
    ],
  },
  {
    name: 'Feelings',
    says: 'Grief, fear, pain and triumph, as actors showed them.',
    requires: ['Core'],
    tree: [
      [
        'Standing at ease',
        [
          'Hunched, hands clutched',
          'Shielding the face',
          'Hand to the forehead',
          'Hands up',
          'Hands beating the chest, elbows out',
          'Bent forward, hands on the thighs',
        ],
      ],
      ['Hunched, hands clutched', ['Clutching the belly', 'Hands over the face']],
      ['Shielding the face', ['Forearm across the face', 'Startled, one foot lifted', 'Pushing away with one arm']],
      ['Hand to the forehead', ['Hand over the eyes']],
      ['Hands up', ['Hands on the head', 'Arms up in a V']],
      ['Bent forward, hands on the thighs', ['Bent forward, hands on the knees', 'Bent over, head in the hands']],
      ['Crouching, hands to the floor', ['Crouching, arms round the knees']],
      [
        'Crouching, arms round the knees',
        [
          'Crouching, arms folded on the knees',
          'Crouching, face in the hands',
          'Squatting on one foot, arms hugged in',
        ],
      ],
    ],
    more: [
      ['Bent over, head in the hands', 'Crouching, face in the hands'],
      ['Hands over the face', 'Hand to the forehead'],
      ['Hands on the head', 'Bent over, head in the hands'],
    ],
  },
  {
    name: 'Exercise and dance',
    says: 'Swings, stretches, steps and jumps.',
    requires: ['Core'],
    tree: [
      [
        'Standing at ease',
        [
          'T-pose',
          'Arms held forward',
          'Marching, knee raised',
          'Running lunge',
          'Sweeping the floor',
          'Dance, curled in, knees together',
        ],
      ],
      ['T-pose', ['Aeroplane arms', 'Triangle, arm up', 'Dance, bowing, arms spread']],
      ['Arms held forward', ['Arms stretched forward together', 'Squat, arms raised']],
      ['Squat, arms raised', ['Squat, arms swept back']],
      ['Squat, arms swept back', ['Bent forward, arms stretched back']],
      ['Marching, knee raised', ['Low kick forward']],
      ['Running lunge', ['Pushing with the shoulder', 'Flying forward, one arm ahead']],
      ['Arms overhead, leaning back', ['Reaching up with both arms']],
      ['Reaching up with both arms', ['Side bend, arm overhead', 'Jumping jack, arms up', 'Dance, arms up in a curve']],
      ['Crouching, hands to the floor', ['Crouching, lifting from the floor', 'Squatting, forearms on the knees']],
      ['Squatting, forearms on the knees', ['Hanging squat, legs open']],
    ],
    more: [
      ['T-pose', 'Reaching up with both arms'],
      ['Dance, curled in, knees together', 'Dance, bowing, arms spread'],
      ['Squat, arms swept back', 'Crouching, lifting from the floor'],
    ],
  },
  {
    name: 'Tai chi',
    says: 'Slow weight from foot to foot. Its moves are best learned from recordings.',
    requires: ['Core'],
    tree: [
      ['Standing at ease', ['Tai chi, weight back, arms rounded', 'Tai chi, sinking, arms open']],
      [
        'Tai chi, weight back, arms rounded',
        [
          'Tai chi, high hand and low hand',
          'Tai chi, palm in front of the face',
          'Tai chi, one arm forward, one to the side',
          'Tai chi, bow stance, hands together',
          'Tai chi, knee raised, hands at the chest',
        ],
      ],
      [
        'Tai chi, bow stance, hands together',
        [
          'Tai chi, bow stance, hand forward',
          'Tai chi, bow stance, hands at the chest, foot ahead',
          'Tai chi, bow stance, hand by the ear',
          'Tai chi, bow stance, one palm raised',
        ],
      ],
      [
        'Tai chi, knee raised, hands at the chest',
        [
          'Tai chi, knee raised, hands crossed',
          'Tai chi, knee raised, arm forward',
          'Tai chi, standing on one leg, hand up',
        ],
      ],
      ['Tai chi, knee raised, hands at the chest', ['Tai chi, heel kick']],
    ],
    more: [
      ['Tai chi, knee raised, hands crossed', 'Tai chi, heel kick'],
      ['Tai chi, knee raised, arm forward', 'Tai chi, heel kick'],
      ['Tai chi, bow stance, hand forward', 'Tai chi, palm in front of the face'],
      ['Tai chi, standing on one leg, hand up', 'Tai chi, high hand and low hand'],
      ['Tai chi, sinking, arms open', 'Tai chi, weight back, arms rounded'],
    ],
  },
  {
    name: 'Stances and strikes',
    says: 'Karate guards, blocks, punches and kicks.',
    requires: ['Core'],
    tree: [
      ['Standing at ease', ['Fighting guard', 'Front stance, guard']],
      [
        'Fighting guard',
        [
          'Close guard, one hand forward',
          'Guard, hand beside the head',
          'High guard, one palm out',
          'Back stance, guard',
          'Knee raised, guard up',
        ],
      ],
      [
        'Front stance, guard',
        ['Front stance, reverse punch', 'Lunge punch', 'Lunge, fist at the hip', 'Horse stance, reverse punch'],
      ],
      ['Back stance, guard', ['Back stance, reverse punch']],
      [
        'Guard, hand beside the head',
        ['One-armed block, arm high', 'Two-handed high block', 'Crossed forearm block, high'],
      ],
      [
        'Knee raised, guard up',
        [
          'Knee raised, high guard',
          'Knee raised, hands together',
          'High front kick, leaning back',
          'Side kick, leaning away',
        ],
      ],
    ],
    more: [
      ['Fighting guard', 'Front stance, guard'],
      ['Front stance, reverse punch', 'Lunge punch'],
      ['High guard, one palm out', 'Two-handed high block'],
      ['Side kick, leaning away', 'Back stance, guard'],
    ],
  },
  {
    name: 'Bends and squats',
    says: 'Yoga with the feet together: folding, arching, sinking.',
    requires: ['Core'],
    tree: [
      ['Standing at ease', ['Revolved chair', 'Tiptoe chair']],
      ['Arms overhead, leaning back', ['Standing crescent', 'Standing back bend']],
      ['Standing back bend', ['Backbend holding the ankles']],
      ['Forward fold', ['Big toe forward bend', 'Side stretch']],
      ['Crouching, hands to the floor', ['Garland', 'Tiptoe squat']],
      ['Garland', ['Bound garland', 'Noose', 'Easy noose', 'Kali']],
      ['Tiptoe squat', ['Sitting on the heels, on tiptoe', 'Toe stand', 'Tiptoe squat, arms raised']],
      ['Revolved chair', ['Bound revolved chair']],
    ],
    more: [
      ['Easy noose', 'Noose'],
      ['Tiptoe chair', 'Tiptoe squat'],
      ['Garland', 'Tiptoe squat'],
      ['Forward fold', 'Revolved chair'],
    ],
  },
  {
    name: 'Warriors and triangles',
    says: 'Yoga with the feet wide: lunges, side bends, wide folds.',
    requires: ['Core'],
    tree: [
      ['Standing at ease', ['Warrior II']],
      ['Warrior II', ['Reverse warrior', 'Extended side angle', 'Triangle', 'Goddess']],
      ['Extended side angle', ['Bound side angle']],
      ['Triangle', ['Extended triangle']],
      ['Goddess', ['Side lunge', 'Angle']],
      ['Forward fold', ['Low lunge, hands on the floor', 'Wide-legged forward bend I']],
      ['Low lunge, hands on the floor', ['High lunge', 'Half splits', 'Revolved triangle']],
      ['High lunge', ['Humble warrior']],
      [
        'Wide-legged forward bend I',
        [
          'Wide-legged forward bend II',
          'Wide-legged forward bend III',
          'Wide-legged forward bend IV',
          'Wide-legged forward bend V',
          'Wide-legged forward bend, revolved',
          'Wide-legged forward bend, to one side',
          'Wide-legged forward bend, arms wrapped',
        ],
      ],
    ],
    more: [
      ['Downward-facing dog', 'Low lunge, hands on the floor'],
      ['Warrior II', 'High lunge'],
      ['Warrior II', 'Wide-legged forward bend I'],
      ['Reverse warrior', 'Extended side angle'],
      ['Side lunge', 'Wide-legged forward bend I'],
    ],
  },
  {
    name: 'Balances',
    says: 'One leg, and steady.',
    requires: ['Core'],
    tree: [
      ['Standing at ease', ['Standing knee lift', 'Easy tree', 'Foot held behind, arm out']],
      ['Easy tree', ['Tree']],
      [
        'Tree',
        [
          'Tree, hands in prayer',
          'Tree, arms wide',
          'Tree, foot at the thigh, arms wide',
          'Tree, bending sideways',
          'Toppling tree',
        ],
      ],
      [
        'Standing knee lift',
        [
          'Knee held to the chest, arm out',
          'Standing figure four',
          'Balancing on one leg, arms out',
          'Eagle',
          'Standing half lotus, arms wide',
          'One-legged standing crescent',
        ],
      ],
      ['Standing figure four', ['One-legged chair II']],
      ['Foot held behind, arm out', ['Dancer']],
      ['Forward fold', ['Warrior III']],
      ['Warrior III', ['Half moon', 'One-handed side stretch']],
    ],
    more: [
      ['Standing knee lift', 'Warrior III'],
      ['Standing knee lift', 'Easy tree'],
      ['Dancer', 'Warrior III'],
      ['Eagle', 'One-legged chair II'],
    ],
  },
  {
    name: 'Deep balances',
    says: 'One leg, with the other held, bound or split.',
    requires: ['Core', 'Balances'],
    tree: [
      ['Standing knee lift', ['Standing hand to big toe', 'Standing knee to chest, hands bound']],
      [
        'Standing hand to big toe',
        [
          'Standing hand to big toe, leg to the side',
          'Revolved standing hand to big toe',
          'Standing foot behind the head',
        ],
      ],
      ['Standing knee to chest, hands bound', ['Bird of paradise', 'Revolved bird of paradise']],
      ['Dancer', ['Open heart dancer', 'Bound lord of the dance', 'Standing foot to head']],
      ['Half moon', ['Half moon bow, preparation', 'Revolved half moon bow']],
      [
        'Forward fold',
        [
          'Standing splits',
          'Standing forward bend, half bound lotus',
          'Standing forward bend, to one side',
          'Standing firefly',
        ],
      ],
      ['Standing splits', ['One-legged forward bend II', 'Humble flamingo']],
    ],
    more: [
      ['Warrior III', 'Standing splits'],
      ['Half moon', 'Standing splits'],
      ['Half moon bow, preparation', 'Revolved half moon bow'],
      ['Bird of paradise', 'Standing hand to big toe, leg to the side'],
      ['Standing hand to big toe', 'Standing knee to chest, hands bound'],
    ],
  },
  {
    name: 'On the knees',
    says: 'On the knees and shins: lunges, backbends, rest.',
    requires: ['Core'],
    tree: [
      ['Kneeling', ['Hero', 'Half camel', 'Camel', 'Gate', 'Horse', 'Low lunge']],
      ['Table', ['Child']],
      ['Camel', ['Little thunderbolt', 'Kneeling pigeon backbend']],
      ['Child', ['Rabbit', 'Revolved child']],
      ['Hero', ['Revolved hero', 'Kneeling eagle']],
      [
        'Low lunge',
        ['Low lunge quad stretch', 'Low lunge, bending sideways', 'Revolved low lunge', 'One-legged king pigeon I'],
      ],
    ],
    more: [
      ['Child', 'Hero'],
      ['Downward-facing dog', 'Low lunge'],
      ['Half camel', 'Camel'],
    ],
  },
  {
    name: 'Hands and knees',
    says: 'The ground between standing and lying: crawls, planks and their turns.',
    requires: ['Core'],
    tree: [
      ['Table', ['On hands and knees', 'Bird dog', 'Tiger', 'Thread the needle', 'Puppy']],
      ['Tiger', ['Unsupported tiger']],
      ['Plank', ['Push-up position', 'Forearm plank', 'Eight-point']],
      ['Downward-facing dog', ['Dolphin', 'Lizard', 'Wild thing']],
      ['Staff', ['Reverse tabletop', 'Upward plank']],
    ],
    more: [
      ['Bird dog', 'Tiger'],
      ['Forearm plank', 'Dolphin'],
      ['Reverse tabletop', 'Upward plank'],
      ['Eight-point', 'Puppy'],
    ],
  },
  {
    name: 'Sitting and breath',
    says: 'Settled seats, and the breathing that is done in them.',
    requires: ['Core'],
    tree: [
      ['Lotus', ['Half lotus', 'Belly breath', 'Easy seat']],
      ['Staff', ['Sitting, legs forward, hands behind', 'Bound angle', 'Seated gate']],
      [
        'Sitting, legs forward, hands behind',
        ['Sitting, leaning back on the hands', 'Sitting, one knee up, leaning back'],
      ],
      [
        'Easy seat',
        [
          'Revolved easy seat',
          'Easy seat, bending sideways',
          'Cross-legged forward fold',
          'Seated cactus arms',
          'Cow face',
        ],
      ],
      [
        'Belly breath',
        ['Ocean breath', 'Alternate nostril breath', 'Humming bee breath', 'Bellows breath', 'Skull-shining breath'],
      ],
      ['Revolved easy seat', ['Revolved easy seat, bound']],
    ],
    more: [
      ['Bound angle', 'Easy seat'],
      ['Half lotus', 'Easy seat'],
      ['Staff', 'Easy seat'],
      ['Sitting, leaning back on the hands', 'Easy seat'],
    ],
  },
  {
    name: 'Deep hips',
    says: 'Splits, pigeons, and feet behind the head.',
    requires: ['Core', 'Seated stretches'],
    tree: [
      ['Baby cradle', ['Foot behind the head I', 'Compass', 'Embryo in womb', 'Floating stick']],
      ['Foot behind the head I', ['Foot behind the head II']],
      ['Staff', ['Tortoise']],
      ['Tortoise', ['Both feet behind the head I']],
      ['Both feet behind the head I', ['Both feet behind the head II', 'Sleeping yogi']],
      ['Wide-legged seated forward bend', ['Wide splits']],
      ['Half pigeon', ['Front splits', 'Pigeon']],
      ['Pigeon', ['One-legged king pigeon']],
    ],
    more: [
      ['Front splits', 'Wide splits'],
      ['Foot behind the head I', 'Both feet behind the head I'],
      ['Wide-legged seated forward bend', 'Tortoise'],
    ],
  },
  {
    name: 'On the back',
    says: 'Rest, twists, bridges and the wheel.',
    requires: ['Core'],
    tree: [
      [
        'Lying on the back',
        ['Lying, knees bent', 'One knee to chest', 'Morning stretch', 'Easy fish', 'Sleeping Vishnu', 'Reclined hero'],
      ],
      [
        'Lying, knees bent',
        [
          'Knees to chest',
          'Bridge',
          'Supine spinal twist',
          'Reclining butterfly',
          'Reclined figure four',
          'Lying eagle arms',
        ],
      ],
      ['Knees to chest', ['Happy baby', 'Waterfall', 'Revolved belly']],
      ['Waterfall', ['Supine straddle']],
      ['One knee to chest', ['Supine hand to big toe']],
      ['Supine hand to big toe', ['Supine hand to big toe, leg to the side', 'Supine foot to head']],
      ['Bridge', ['One-legged bridge', 'Uneven bridge', 'Wheel']],
      ['Reclining butterfly', ['Reclining lotus']],
      ['Morning stretch', ['Banana']],
      ['Easy fish', ['Fish']],
    ],
    more: [
      ['Lying on the back', 'Knees to chest'],
      ['One knee to chest', 'Knees to chest'],
      ['Supine spinal twist', 'Revolved belly'],
      ['Happy baby', 'Supine straddle'],
      ['Waterfall', 'Supine hand to big toe'],
    ],
  },
  {
    name: 'On the belly',
    says: 'Crocodile to cobra to bow.',
    requires: ['Core'],
    tree: [
      [
        'Lying face down, hands by the shoulders',
        [
          'Lying face down, head on the hands',
          'Lying face down, propped on the arms',
          'Sphinx',
          'Cobra I',
          'Locust I',
          'Half bow',
        ],
      ],
      ['Lying face down, head on the hands', ['Crocodile']],
      ['Lying face down, propped on the arms', ['Crawling on the belly']],
      ['Sphinx', ['Sphinx, one leg raised', 'Sphinx, legs twined']],
      ['Cobra I', ['Full cobra']],
      ['Full cobra', ['King pigeon']],
      ['Locust I', ['Locust', 'Locust III', 'Snake']],
      ['Half bow', ['Bow', 'Frog', 'Sage Gheranda']],
      ['Bow', ['Big toe bow', 'Sage Gheranda VI']],
    ],
    more: [
      ['Upward dog', 'Cobra I'],
      ['Sphinx', 'Cobra I'],
      ['Lying face down, propped on the arms', 'Sphinx'],
      ['Frog', 'Bow'],
    ],
  },
  {
    name: 'Upside down',
    says: 'Shoulders, head, forearms and hands.',
    requires: ['Core'],
    tree: [
      ['Lying on the back', ['Plow']],
      ['Plow', ['Shoulder stand', 'Knees to the ears']],
      ['Knees to the ears', ['Knees to the ears, to one side']],
      ['Shoulder stand', ['Shoulder stand, unsupported', 'Goddess Arani']],
      ['Downward-facing dog', ['Headstand, preparation', 'Half handstand', 'Forearm balance']],
      ['Headstand, preparation', ['Supported headstand', 'Tripod headstand']],
      ['Supported headstand', ['Inverted staff', 'Inverted tortoise']],
      ['Forearm balance', ['Scorpion']],
      ['Half handstand', ['Handstand']],
      ['Lying face down, hands by the shoulders', ['Chin stand', 'Inverted locust']],
    ],
    more: [
      ['Shoulder stand', 'Knees to the ears'],
      ['Headstand, preparation', 'Forearm balance'],
    ],
  },
  {
    name: 'Arm balances',
    says: 'The whole body on the hands.',
    requires: ['Core'],
    tree: [
      ['Crouching, hands to the floor', ['Crow, preparation', 'Shoulder pressing', 'Pendant']],
      ['Crow, preparation', ['Crow', 'Side crow']],
      ['Crow', ['Crane', 'Flying pigeon']],
      ['Side crow', ['Elbow balance', 'Dragonfly']],
      ['Shoulder pressing', ['Firefly', 'Flying man']],
      ['Staff', ['Elephant trunk', 'Rooster']],
      ['Elephant trunk', ['Eight angle']],
      ['Eight angle', ['Uneven eight angle']],
      ['Rooster', ['Side rooster']],
      ['Plank', ['Peacock', 'Extended side plank']],
      ['Extended side plank', ['Side plank, holding the big toe']],
      ['Downward-facing dog', ['Flying warrior']],
    ],
    more: [
      ['Crow', 'Side crow'],
      ['Shoulder pressing', 'Elephant trunk'],
      ['Flying warrior', 'Flying man'],
    ],
  },
];
