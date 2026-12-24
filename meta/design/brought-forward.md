# Every idea, brought into the Eye

Shawn, 2026-12-23: "dig through all of the previous demos and all the cool things like plants growing and shrinking ... and bring all of it forward. Every idea we've ever had." This is the list, and how each would stand in the meadow. The seed is the way in: a leaf gives you one of them.

## The list
| Idea | From | In the Eye | State |
|---|---|---|---|
| A menu that grows and flowers | vegetation, "An organic interface" | the seed | done |
| Light through a leaf | vegetation, plant | the seed's leaves | done |
| Another person | human form, evening | someone, by the rock | done |
| Leaves in spring, a branch in season | vegetation, branch workshops | the year's seasons | done |
| Growing from nothing, and back | vegetation, six workshops; Landfall's trees | a `growth` leaf, below | done |
| Weather you can change | terrain, landfall | a `weather` leaf, below | done |
| Mist and low fog in the valley | landfall's opening, terrain | needs its own low air: the haze alone leaves the sky behind it clear, and the mountains go flat | to do |
| Ten breaths, one ensō | ten breaths, evening | a `breathing` leaf, below | done |
| The hand, lit; a felt place | guide, human form | a light resting on a place of the person's body | |
| Chakras, meridians, points, bones | human form | the person seen within: lines and lights in the body | |
| A person becoming a meadow | matter R11, evening | the person's ink goes out into flowers, and comes home | |
| Ensō of petals | matter R11 | the ring's drops are petals of the meadow's flowers | |
| The sun dividing into stars | matter R11 | the disc parts into drops that settle as the night's stars | |
| Roots | guide | light growing from where the person sits, down and out through the ground | |
| Footfalls | guide | a walk through the grass, a light at each step | |
| Attention resting on the sky | guide, lying under the sky | a soft light where you press the sky | |
| Two moons | Arising, a pair of moons | a second moon in the night | |
| Rivers, eddies, standing waves | water labs | the river has them; more to show close up | |
| Aurora | intention 8 | curtains in the northern night | |
| Falling leaves, falling snow | seasons | the trees that shed let their leaves go while they are shedding; in the cold, thick cloud snows | done |
| Any look on any thing | looks, ink, board | the whole picture as ink on paper, or light on the dark | |

## Growing, and back
In the workshops a plant grew where real plants grow, from nothing, and could be run back. Here the whole meadow does it, by the rule Landfall's trees had. `growth { name; grown }` says how much of its growth everything living has: 0 is bare earth, 1 is as it stands. A world may have one, beside its `weather` and its `opening`; without it all is full grown. It is its own form because it is not a time: a moment stays a day and an hour.

Press the leaf and growth runs to that share, forward or back; all of it takes 16 seconds. Your gaze returns to the view the seed was opened from, so that you see it, and Back to the leaves brings you to the plant again. You may look about meanwhile. The grass comes up first, then the flowers. The biggest trees start first, the slightest last. Wood lengthens from its tips and thickens with its years, and a leaf opens where the tip has just been. Drawing back is the same way in reverse. The person, the rocks and the seed stay. With Still on it is simply there. The page's Growth slider does the same by hand.

## Weather
A `weather` may be a leaf, as a `moment` may, and then has a `name`. Inside a world the word `weather` already means that world's own, so a leaf is a version of it: `weather { name = "Clear"; cumulus = 0 }` is otherwise as the scene has it, and `weather { name = "Fair" }` is the scene's own weather. (The design first said that what a leaf leaves out stays as it is on the page; the language's own scoping gives something simpler, a leaf that always means the same whole weather.) A weather must have all five of its inputs, so the prelude gives none. Pressed, it comes in 6 seconds, the wind blowing on from where it is; with Still, at once. The page has a slider for the clouds and one for the wind. The river's and the sea's ripples follow the wind's speed and way; their waves keep the shapes the scene's own wind gave them. Mist is left out: the haze alone leaves the sky behind clear.

## Ten breaths
`breathing` is a new kind, a leaf and only that: `input name; input count = 10; input inhale = 4s; input exhale = 6s`. `count` is a whole number of 1 or more, and both times are over 0. Pressed, a drop of light hangs in the air before you, at the Eye's height over the meadow. It swells as you breathe in. On each breath out it lays its share of a circle (one in `count`), and the grass leans with the breath's air. After the last breath the ring closes, turns once, and gathers back into the drop, which goes home to the stone. Your gaze comes level, and wide enough for the ring. Press the drop, or Escape, to let it go early; the next Escape goes back to the leaves, if one of them took you from them, and the last closes the plant. With Still on nothing travels: each arc is simply there when its breath is done, and the drop's light rises and falls. The page has a Breathe button.

Language check
- Words: `growth`, `grown` (the vegetation studies' word for the same share), `breathing`, `inhale`, `exhale`; and `Time`, a type beside `Length` and `Angle` (`4s`). `weather` and `moment` keep their meaning.
- Kinds: a leaf is one of five: view, moment, growth, weather, breathing; or a shoot, with more leaves. Each has one stated effect.
- Kernel: `growth` is one number beside the date and the hour. `breathing` is a practice with a length, not a state of the world.
- Second paths: `growth` is not the season: a bare branch in winter is a grown tree.
- Holes: none open. The page has a slider for the clouds and one for the wind, and a Breathe button.

Reviewed by Orin on 2026-12-24: approved with changes, all taken above.
