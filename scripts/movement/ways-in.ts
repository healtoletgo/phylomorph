// The pose each yoga pose is gone into from, and come out of by, as it is taught. The poses came from still pictures, so nobody was
// recorded going to them or from them. Read from the descriptions of Open Yoga Poses (github.com/syntithenai/open-yoga-poses, commit
// 36b699f, © Steve Ryan and Open Yoga Poses contributors, CC BY-SA 4.0), and put as poses of this library; this table has the same licence.

/** by the pose that they are gone into from */
const FROM: Readonly<Record<string, readonly string[]>> = {
  Mountain: [
    ...['Open heart dancer', 'Standing knee to chest, hands bound', 'Bound lord of the dance', 'Big toe forward bend'],
    ...['Bird of paradise', 'Dancer', 'Eagle', 'One-handed side stretch', 'One-legged standing crescent', 'Chair'],
    ...[
      'Standing figure four',
      'One-legged chair II',
      'One-legged forward bend II',
      'Garland',
      'Goddess',
      'High lunge',
    ],
    ...['Standing hand to big toe, leg to the side', 'Humble flamingo', 'Standing crescent', 'Kali', 'Side stretch'],
    ...['Standing knee lift', 'Toppling tree', 'Tiptoe chair', 'Revolved bird of paradise', 'Tree', 'Easy tree'],
    ...[
      'Revolved standing hand to big toe',
      'Revolved triangle',
      'Standing back bend',
      'Standing foot behind the head',
    ],
    ...['Standing foot to head', 'Standing forward bend, half bound lotus', 'Standing hand to big toe', 'Forward fold'],
    ...['Backbend holding the ankles', 'Extended triangle', 'Tree, hands in prayer', 'Warrior II', 'Warrior III'],
    ...['Wide-legged forward bend I', 'Wide-legged forward bend II', 'Angle', 'Triangle', 'Side lunge'],
  ],
  'Forward fold': ['Half moon bow, preparation', 'Half moon', 'Standing splits', 'Standing firefly'],
  Tree: ['Tree, bending sideways'],
  'Standing figure four': ['Flying pigeon', 'Toe stand'],
  Chair: ['Bound revolved chair', 'Revolved chair', 'Tiptoe squat, arms raised'],
  'Half moon': ['Revolved half moon bow'],
  'Warrior II': ['Bound side angle', 'Extended side angle', 'Reverse warrior', 'Flying warrior', 'Humble warrior'],
  'Wide-legged forward bend I': [
    ...['Wide-legged forward bend III', 'Wide-legged forward bend IV', 'Wide-legged forward bend V'],
    ...['Wide-legged forward bend, revolved', 'Wide-legged forward bend, arms wrapped'],
    ...['Wide-legged forward bend, to one side', 'Standing forward bend, to one side'],
  ],
  Garland: [
    ...['Bound garland', 'Crow, preparation', 'Firefly', 'Flying man', 'Noose', 'Shoulder pressing', 'Side crow'],
    ...['Easy noose', 'Tiptoe squat'],
  ],
  'Tiptoe squat': ['Sitting on the heels, on tiptoe'],
  'Crow, preparation': ['Crane', 'Crow'],
  Table: [
    ...['Bird dog', 'Child', 'Chin stand', 'Dolphin', 'Downward-facing dog', 'Unsupported tiger', 'Tiger', 'Puppy'],
    ...[
      'Pendant',
      'Thread the needle',
      'Eight-point',
      'Headstand, preparation',
      'Tripod headstand',
      'Low lunge',
      'Plank',
    ],
    ...['Half pigeon', 'Pigeon', 'Gate'],
  ],
  Dolphin: ['Elbow balance', 'Forearm balance'],
  'Forearm balance': ['Scorpion'],
  'Headstand, preparation': ['Supported headstand'],
  'Downward-facing dog': ['Handstand'],
  Plank: ['Side plank', 'Forearm plank'],
  'Side plank': ['Side plank, holding the big toe', 'Extended side plank', 'Wild thing'],
  'Half pigeon': ['One-legged king pigeon', 'One-legged king pigeon I', 'King pigeon'],
  'Low lunge': [
    ...['Front splits', 'Half splits', 'Lizard', 'Low lunge quad stretch', 'Revolved low lunge', 'Horse'],
    ...['Low lunge, bending sideways'],
  ],
  Kneeling: ['Half camel', 'Camel', 'Kneeling eagle', 'Kneeling pigeon backbend', 'Little thunderbolt'],
  Thunderbolt: ['Hero', 'Rabbit', 'Peacock', 'Revolved child', 'Kneeling', 'Table'],
  Hero: ['Revolved hero', 'Reclined hero'],
  'Lying face down, hands by the shoulders': [
    ...[
      'Goddess Arani',
      'Cobra I',
      'Cobra',
      'Bow',
      'Frog',
      'Sage Gheranda VI',
      'Sage Gheranda',
      'Half bow',
      'Locust I',
    ],
    ...['Locust III', 'Locust', 'Crocodile', 'Big toe bow', 'Full cobra', 'Snake', 'Sphinx', 'Inverted locust'],
  ],
  Sphinx: ['Sphinx, legs twined', 'Sphinx, one leg raised'],
  'Lying on the back': [
    ...['Sleeping Vishnu', 'One knee to chest', 'Banana', 'Fish', 'Lying, knees bent', 'Morning stretch'],
    ...['Supine hand to big toe, leg to the side', 'Reclining butterfly', 'Supine foot to head', 'Supine straddle'],
    ...['Supine hand to big toe', 'Supine spinal twist', 'Knees to chest', 'Waterfall'],
  ],
  'Knees to chest': ['Plow', 'Happy baby', 'Revolved belly', 'Sleeping yogi', 'Both feet behind the head I'],
  Plow: [
    ...['Knees to the ears', 'Knees to the ears, to one side', 'Shoulder stand', 'Shoulder stand, unsupported'],
    ...['Inverted staff', 'Inverted tortoise'],
  ],
  'Lying, knees bent': ['Bridge', 'One-legged bridge', 'Uneven bridge', 'Wheel', 'Reclined figure four'],
  Staff: [
    ...[
      'Archer',
      'Half boat',
      'Boat',
      'Half lotus',
      'Reverse tabletop',
      'Bound angle',
      'Easy seat',
      'Foot behind the head I',
    ],
    ...['Half lord of the fishes II', 'Both feet behind the head II', 'Elephant trunk', 'Floating stick', 'Heron'],
    ...['Foot behind the head II', 'Head to knee I', 'Baby cradle', 'Full lord of the fishes', 'Revolved head-to-knee'],
    ...[
      'Sage Marichi I',
      'Sage Marichi II',
      'Sage Marichi III',
      'Sage Marichi IV',
      'Seated forward bend I',
      'Easy fish',
    ],
    ...['Seated forward bend, half bound lotus', 'Seated forward bend, one leg folded back', 'Seated twist'],
    ...['Seated gate', 'Three-limbed forward bend', 'Upward plank', 'Wide-legged seated forward bend', 'Compass'],
    ...["Bharadvaja's twist", 'Dragonfly', 'Cow face', 'Skull-shining breath'],
  ],
  'Elephant trunk': ['Eight angle', 'Uneven eight angle'],
  Heron: ['Revolved heron'],
  'Wide-legged seated forward bend': ['Revolved straddle, half bound', 'Tortoise', 'Wide splits'],
  'Easy seat': [
    ...['Belly breath', 'Bellows breath', 'Humming bee breath', 'Alternate nostril breath', 'Ocean breath', 'Lotus'],
    ...['Cross-legged forward fold', 'Embryo in womb', 'Lying eagle arms', 'Revolved easy seat, bound'],
    ...['Revolved easy seat', 'Easy seat, bending sideways', 'Seated cactus arms'],
  ],
  Lotus: ['Side rooster', 'Rooster', 'Reclining lotus'],
};

/** the pose that one is gone into from, by its name */
export const WAY_IN: ReadonlyMap<string, string> = new Map(
  Object.entries(FROM).flatMap(([from, poses]) => poses.map((pose) => [pose, from] as const)),
);
