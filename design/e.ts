import {B,txt,box,arr,svg,fig,table,h3,ul} from './lib.ts';
const L=(id:string,t:string)=>`<a href="#${id}">${t}</a>`;
const fold=(t:string,h:string)=>`<details><summary>${t}</summary>${h}</details>`;
const code=(t:string,c:string)=>`<figure><pre tabindex="0"><code>${t}</code></pre><figcaption>${c}</figcaption></figure>`;
// joins the end of each page's first part
export const more2={
philosophy:h3('ph-three','Could three ideas be enough?')
+`<p>A reader of this design suggested that everything here might rest on three ideas.</p>`
+table(['Idea','What it does'],[['<b>Forms</b>','Describe what is possible'],['<b>Relationships</b>','Say how those possibilities depend on one another'],['<b>Attention</b>','Decides what is asked of them, here and now']])
+`<p>Matter, ink, light, bodies, thoughts and even the line between interface and world would then be built from these, and not assumed. It is a guess worth testing, and nothing should be built on it yet. ${L('pl-to','The connected scenes')} will show whether anything else is needed.</p>`,

thoughts:h3('th-where','Where is a thought?')
+`<p>“We camped here” has more than one place, and mixing them up causes trouble.</p>`
+fig(svg(900,300,'A thought about a mountain is shown beside the peak, while the campsite it remembers is in the meadow and stays lit',
 `<rect width="900" height="300" rx="8" fill="var(--dusk)"/><path d="M60 200 230 60 300 120 350 90 480 200Z" fill="var(--violet)" opacity=".6"/><path d="M0 200Q450 160 900 206V300H0Z" fill="var(--goodbg)"/><ellipse cx="400" cy="250" rx="70" ry="16" fill="#f3d58a" opacity=".85"/><path d="M380 250 400 222 420 250Z" fill="var(--coral)"/>`
 +box(560,36,190,58,'We camped here','')+arr('M556 66H242','about the mountain',420,52)+arr('M640 96 474 240')+txt(588,166,'remembers this spot')+txt(478,276,'the campsite: moonlight falls here',B)),'If the words move to make room for a keyboard, the moonlight stays at the campsite.')
+table(['A thought can have','In this example'],[['A <b>subject</b>: what it is about','The mountain'],['A <b>remembered place</b>','The campsite in the meadow'],['A <b>place on screen</b>','Beside the peak, wherever there is room'],['A <b>felt distance</b>','Close to awareness, though the mountain is far'],['A <b>person it comes from</b>','Whoever wrote it']])
+`<p>All five are optional, and each is changed on purpose. Moving the campsite moves the light. Tidying the screen doesn’t.</p>`
+h3('th-offer','Offering a thought')
+`<p>A pulse in the hand can be a whole thought. So can a photo, a video, a bell or a change of light, and one thought can combine several. From a phone, a person can type, speak, record or attach something. What they had selected appears as a small reference that can be removed.</p>`
+table(['Action','What it does'],[['<b>Dismiss</b>','Ends the showing, on every channel. The thought stays in the history'],['<b>Stop</b>','Ends sound and vibration that are still going'],['<b>Keep</b>','Holds it available, even when folded away']])
+`<p>How long a thought lasts says nothing about how much it matters. A brief bell can matter more than a note that stays all day. If a device can’t vibrate or make sound, the thought finds another way to arrive.</p>`
+h3('th-recall','Remembering by association')
+`<p>Look at the mountain pass again, and what belongs to it can come back: a photo, an earlier conversation, an unfinished change. One memory can lead to another, and there is always a way back. A quiet sign that something is there may be enough.</p>`
+fold('How to test it','<p>Visit at dusk, attach a photo and move the snow line. Come back a week later, facing another way. Both should be found through the pass, without searching a timeline. Nobody else should ever see the association.</p>')
+h3('th-states','Selected, in focus, and given attention')
+table(['','What it means','Example'],[['<b>Selected</b>','What a change will apply to','The mountain'],['<b>In focus</b>','What the person is engaged with now','Its photograph'],['<b>Attention</b>','How much space and emphasis each thing gets','The photo is large, and a note is folded']])
+`<p>Turn to follow a bird, and the photo steps back. The mountain is still selected and the unfinished change survives. If something finishes loading meanwhile, it doesn’t pull the view back.</p>`
+h3('th-events','One history of what happened')
+`<p>You selected the pass. The world recalled a photo. You drew a boundary. The companion proposed snow. You accepted. The slope changed.</p>
<p>Each entry says who acted, why, on what, and who could see it. A preview and an accepted change are separate entries, and a whole drag counts as one.</p>`
+fold('What history keeps, and what it doesn’t',ul(['Small movements, hovering and retries are left out, unless someone turns on diagnostics.','An entry about something that has gone still says what it was.','Permission is checked before anything is fetched or shown. Selecting something never permits sending it anywhere.','History can be exported or deleted, and deleting a photo deletes its small previews. If a shared copy remains elsewhere, that is explained.','It is a personal record, and doesn’t claim to be tamper-proof.']))
+h3('th-layout','Later: fitting everything together')
+`<p>The first rule is simple: beside the subject, over the emptiest part of the view. This is where it could go next, as an experiment.</p>`
+fold('The fuller design',ul(['Hands, tools, words, media and controls share one layout, which leaves room for the keyboard and panels.','Related thoughts sit near their subject. Unrelated ones stay at a quiet edge. The centre is kept clear, unless someone asks for something there.','Things keep their earlier places when they can. A thin line or a matching glow shows what a thought is about when nearness isn’t enough.','Selecting two peaks may offer a view that holds both. If they don’t fit, keep the active one and show which way the other lies.','Touch cancels anything automatic, and automatic framing can be turned off. No reply that is still loading ever holds up a gesture.'])
 +'<p>An earlier sketch set limits to start from: 12 candidate views, 4 visible thoughts and 6 positions each, or 288 attempts in all, in under 2 milliseconds for 95 of every 100 pictures. It should record why a position won. None of this has been measured.</p>'),

experience:h3('ux-orient','Finding the way in a dream')
+`<p>In a dream nobody asks for a compass bearing. They want to find the river they heard, return to a tree they remember, or notice what has changed. Two resting marks for Orient should be compared before either is called final.</p>`
+table(['Mark','Shows','Good for'],[['The present compass','Direction and time','Someone who wants precision'],['A tiny curved horizon','The real skyline around the Eye, with a ridge, Sun, Moon or river at its centre','Someone who wants to know where they are']])
+`<p><b>The test:</b> turn away, then find a remembered place again without reading a number or opening a map. Try both marks at real phone size, over bright and dark scenes. Other ideas are a trail of what held attention, landmarks chosen by the person, or a squeezed view of what lies out of sight.</p>`
+fold('Orient when opened: a proposal','<p>The mark unfolds into a narrow ribbon along the short edge of the screen. Drag along it to change one thing, such as direction, time or latitude. Drag across it to change <em>which</em> thing. It carries on with momentum, can tick under the finger, and folds away when done. Ordinary buttons do the same for anyone who doesn’t find the gesture.</p>'),

making:h3('mk-edge','Changing a boundary')
+`<p>Once selected, an area can be reshaped in place: move a point, drag an edge, bend a curve, turn it, or change its height or how softly it ends. Turning the view or zooming never alters the selection. A short pulse of light says “selected”, and a still outline says the same for anyone who prefers less motion.</p>`
+fold('How to test it','<p>Edit the edge of a clearing while standing inside it. Turn past a tree that hides part of the edge, then return with a wider view.</p>')
+h3('mk-process','Painting an idea')
+`<p>A brush can carry more than a colour. It can carry shelter, wear or age, and the land decides what that means where it falls.</p>`
+table(['One stroke of…','On this','Might give'],[['Wear','A steep face','Bare rock'],['Wear','A hill','A rounder top'],['Wear','A riverbank','An undercut edge'],['Mountains','A line on the horizon','One long ridge, or several related peaks']])
+`<p>These are artistic answers, and no erosion is being simulated. A brush can also be opened up. Take “ancient riverbank”, remove the reeds, change the stones, and keep it as a brush of your own. Where strokes overlap, the author decides whether they blend or one replaces the other.</p>`,

light:h3('li-tests','Hard cases for later')
+fold('Sky and weather tests',ul(['A ridge and a moon that look the same size hide the same part of the Sun, yet their shadows on nearby land differ.','Partial, ring-shaped and total eclipses, with a tiny, an equal and a giant moon.','Stars that appear at the right moment as the sky dims, while glare, corona, air and stars can each be changed alone.','Black space beyond the air, a low moon seen through coloured haze, and an aurora that glows along a path.','Rain and snow drawn as single drops nearby and as a veil far away, without being counted twice.','Moving to another star keeps every star’s identity, and shifts its position and brightness correctly. Turning the head rebuilds nothing.'])),

water:h3('wa-answers','The land plays the water')
+`<p>A bend or a stone can be thought of as playing the water, as a hand plays a string. There are two ways to draw that, and it isn’t decided which is better.</p>`
+table(['Way','How the wake appears'],[['From the flow','The rock changes a described current, and the wake follows from it'],['Painted','The rock is known to have a wake, so one is placed behind it']])
+`<p><b>The test:</b> put a rock in the stream, slide it across, then take it away. Compare how the edges join, what changes downstream, and whether a change made by hand survives. Either way, the artist can move the wake, hide it or invent another.</p>`,

plants:h3('pa-many','How to describe a million of something')
+`<p>Nobody lists every tree. A forest can be described by three things: where it grows, how it is spread, and what one tree is like. A grove can hold smaller groups in the same way. Stones, leaves, stars and raindrops may fit the same description.</p>`
+ul(['<b>One meadow</b> runs from the feet to the horizon. Moving between ways of drawing never replants it.','<b>A blade is always itself.</b> Zoom in, look away, come back: the same blade, with any change made to it.','<b>Editing one patch</b> never reshuffles its neighbours.','<b>Finding one tree</b> never means working out the whole forest.','<b>What is within reach is part of the world</b>, even when nobody is looking. It just isn’t worked out until someone does.'])
+fold('For builders','<p>Members come from fixed cells of the world, the identity of their parent and a local number. Searches for a place or a neighbour have a set limit, and so does memory. On a phone, measure close detail, the average look, wind, cell edges and extreme zoom.</p>'),

language:h3('ln-context','The hard question: where, and when?')
+`<p>Look again at one line of the example.</p>`
+code('height = 30cm * (1 - 0.5 * shade.depth)','Half as tall, where the shade is deep.')
+`<p>It reads easily, and hides a real problem. A shadow is deeper in some places than others, and it moves. So <em>which</em> shade does a blade of grass read?</p>`
+table(['It could mean the shade…','What that would look like'],[['At the blade’s root','Each blade has one height. The likeliest meaning'],['All along the blade','The tip and the root disagree about how tall the blade is'],['In the middle of the meadow','Every blade is the same height, and the shadow’s shape is lost'],['Over everything one distant pixel covers','Right for a far hillside, and only if it is the average of the blades'],['Right now','Grass springs up and down as the Sun moves'],['Over the time it grew','Grass is short where shade is <em>usually</em> deep']])
+`<p>The author shouldn’t have to choose from this list each time. The aim is for the short line to be enough, because the setting supplies the rest:</p>`
+table(['Question','A likely default'],[['<b>Where?</b>','At the place of the thing being described: here, the blade’s root'],['<b>How finely?</b>','As finely as the question asked. The meaning is fixed first, and averaging comes after'],['<b>When?</b>','Now, unless the line says otherwise'],['<b>Whose?</b>','The value belongs to one lasting thing, and stays with it as the view changes']])
+`<p>These are proposals. ${L('dr-grass','One patch of grass')} is where they will be tested, and it is the most important language work in this plan.</p>`
+h3('ln-inside','Things inside things')
+`<p>A rock belongs inside a hill, moss belongs to the rock, and a flower grows in the moss. Each can be placed relative to its parent, or by direction and distance from the Eye. A thing can also refer beyond its parent, as in “the nearest point on this river to that tree”.</p>`
+table(['When things move, a thing can…','Example: move the hill, then divert the river'],[['<b>Follow its parent</b>','The rock goes with the hill'],['<b>Track something else</b>','The flower keeps to the nearest bank'],['<b>Stay put</b>','A frozen rock stays exactly where it was']])
+`<p>Owning a thing, placing it and depending on it are three different links, and one family tree can’t hold them all. “Nearest” also needs care: nearest by what measure, what happens in a tie, and what if there is no river?</p>`
+h3('ln-choose','Looking isn’t choosing')
+`<p>A description can leave room. “Flowers wherever the ground is gentle, inside the clearing but off the path” has many answers, and the picture shows one of them, the same one each time. Seeing it doesn’t settle it.</p>
<p>Choosing does. “Keep this flower beside the stone, and vary the rest” fixes one, and leaves the others free. If no place fits, the author is told, and nothing is quietly moved. Whether a chosen thing keeps following its rule is ${L('oq-list','an open question')}.</p>`
+h3('ln-apart','A language that isn’t only for Phylomorph')
+`<p>The Eye, the screen and ways of drawing belong to Phylomorph, and not to the language. A sister project, Dharma Tiles, makes terrain for 3D printing and could use the same one. “A cliff, an outcrop on it, grass above” should make sense to both: one draws it, the other works out what can be printed.</p>
<p>A second use isn’t required. It is a good check, though. A description that can be understood without being drawn is a description of the thing, and not of a picture.</p>`,

evaluation:h3('ev-jobs','Two kinds of author')
+`<p>The program can’t discover every shortcut from a formula alone. So two people share the work.</p>`
+table(['Who','What they provide'],[['<b>The author of a scene</b>','Things, and how they relate'],['<b>The author of a library</b>','What a grass or a mountain is, with hints: how far it can reach, how to find its parts quickly, what it looks like from far away and how wrong that might be']])
+`<p>The program chooses between the valid ways to answer. The scene’s author never sees the hints.</p>`
+fold('Questions this has to answer',ul(['Which inputs stay fixed for a scene, a patch, one thing, a moment, a view or a single sample?','Do a check of one point and the full picture agree, within a stated tolerance?','Can the program say why it kept something, what it cost to make and store, and what will make it out of date?'])+'<p><b>How to compare.</b> Try working directly against settled, indexed and stored versions. Turn, relight, edit the land and move a thought, each on its own. Count the time to build, first and repeat runs, the slowest cases, memory and visible error. Fewer steps alone prove little.</p>'),

approach:h3('ap-settled','Settled, until something changes')
+`<blockquote>Everything stays settled for as long as the facts it depends on stay the same.</blockquote>
<p>This is the deeper rule. The fixed Eye is its best example, because it is a fact that never changes. But what the Eye can <em>see</em> also depends on the land.</p>`
+table(['When…','This must be worked out again'],[['The head turns','Nothing about what hides what'],['A mountain dissolves','Whatever it was hiding'],['Grass grows, or a tree sways','What is behind its edges'],['Something solid turns clear','Everything behind it']])
+`<p>Only what depended on the change is reopened. The rest stays settled.</p>`,

errors:h3('re-why','Asking why')
+`<p>Why is this one blade dark? Point at it, and follow the answer back: the blade, the shadow on it, the peak that casts the shadow, and the change that turned it toward the Sun. Alter that change, and see what was worked out again.</p>`
+ul(['It goes as deep as a person wants. A visitor gets a sentence, an author the line, and a developer the cost.','Selecting a line of the scene lights up what it affects.','If a line is right but nothing shows, it says why: hidden, out of view, or out of season. That is different from a setting that isn’t supported.','A circle of things that depend on one another is reported by naming each one.','While something is broken, the last good scene stays, marked as old.'])
+fold('Measurements and credits','<p>A small graph of drawing time can be turned on. It separates the processor, the graphics chip, attention and any companion, and marks whatever can’t be measured. It is off by default.</p><p>About shows the scene’s title, maker and version, the app’s version, licences, and credit for every borrowed asset. Copied reports leave out private content.</p>'),

plan:h3('pl-dusk','A third test: dusk, and a bird')
+`<p>The two scenes test the machinery. This one tests the experience, with a scripted companion, one photo and one bell.</p>`
+table(['Step','What must happen'],[['Attach a photo to a mountain pass','A bell sounds when the pass first appears at dusk. The photo returns only if the visitor stays'],['Enlarge the photo','The ridge stays in view beside it, with no rearranging'],['Say “put snow down to here”, and draw the line','A preview, then one accepted change with a name on it'],['Follow a bird while a reply is loading','The photo gives way, and the view stays with the hand'],['Come back to the pass','The photo and the snow line are both there. Undo the snow, and the photo stays'],['Ask who can see each thing','The answer is clear, and right']])
+`<p>Watch for missed taps, covered subjects, unwanted turns of the view, and whether a newcomer knows what stayed private. If people keep undoing the framing, automate less before polishing the movement.</p>`,

history:h3('hi-question','The question that came first')
+`<blockquote>What is the language of dreams?</blockquote>
<p>Shawn Vincent has been asking this for decades, long before any of the versions below. How do appearances arise, take on meaning through what they are related to, change and dissolve? Buddhist thought on emptiness and dependent arising informs the question. Nobody needs those beliefs, or those words, to enjoy the result.</p>
<p>It also explains why beauty is one of ${L('ph-criteria','the criteria')}. Beauty is a way of testing an idea. If a description seems right on paper and the experience feels dead, the description needs another look.</p>`
+h3('hi-lineage','Earlier attempts at the question')
+table(['Project','What it explored','What it asks of Phylomorph'],[['<b>Moksa</b>','Making particular things from a deliberately incomplete description','How much can be left unsaid? '+L('ln-choose','Choosing')],['<b>SoulScapes</b>','Beings that draw closer with attention, attract or repel, gather, and hold spaces of their own','Can nearness mean importance? '+L('ph-depth','Depth')],['<b>Dreamfield</b>','Affinity and attention as ways to arrange a field of experience','What belongs near what? '+L('th-layout','Layout')],['<b>Dreamweaver</b>','Memory that returns by resonance. A dream being can express a memory without putting it into words','Can the world remember with you? '+L('th-recall','Recall')],['<b>Activity Beings</b>','Intentions nested in one another, which unfold in time and become memories','Is a practice one of these? '+L('pr-score','Practices')]])
+`<p>These are sources of questions, not features to bring back. Phylomorph has no universal force between things, doesn’t delete fading memories and doesn’t claim to model a mind.</p>`};
