// The tour, how one experience is calculated, and Phylomorph as a library; with what the second outside reading added.
import {B,txt,mid,box,arr,svg,fig,table,h3,change,part,ul} from './lib.mjs';
const L=(id,t)=>`<a href="#${id}">${t}</a>`;
const S='https://phylomorph.healtoletgo.com/';

/* ---------- the tour ---------- */
const stop=(n,img,alt,href,name,t,doit,why)=>`<li><a href="${S}${href}"><img src="${img}.jpg" alt="${alt}"></a><div><h3 id="to-${n}">${n}. ${t}</h3><p><b>Try this.</b> ${doit}</p><p><b>Why it matters.</b> ${why}</p><p><a href="${S}${href}">Open ${name}</a></p></div></li>`;
export const tour=[
part('to','to-six','Six discoveries',`<p class="lead">Each of these runs in the browser, and each found something the finished work needs. No single one has them all.</p>
<ol class="tour">${[
stop(1,'t-eye','Snowy mountains over a green slope','arising/?eye','The Eye','The world turns around you','Hold a mountain under your finger, and pull.','You never travel. The world comes round to you, and that one rule makes everything else cheaper to draw.'),
stop(2,'t-headland','The Sun setting behind a dark headland, over the sea','arising/?headland','The Headland','Light changes the whole experience','Take hold of the Sun, and drag it.','Land, sea and sky answer together. The shape of the coast isn’t worked out again.'),
stop(3,'t-landfall','Pines and flowers below snowy peaks','landfall/','Landfall','A description can become a world','Look down into the meadow, then up to the far trees.','This whole place is 450 lines of writing, using words that take 209 more to define.'),
stop(4,'t-plant','A leaf glowing green with the Sun behind it','plant.html','Plants','The world comes within reach','Look at the veins, where light passes through.','A leaf close enough to touch does more for a sense of place than a distant range.'),
stop(5,'t-vegetation','A flower whose six petals each carry a word','vegetation/study.html','Vegetation','A living thing can be an interface','Choose a petal.','Where does the flower end, and the menu begin?'),
stop(6,'t-evening','A seated figure at dusk, under a branch','scene.html','Evening, one breath','You belong to the picture','Watch for a minute. Then drag the Sun.','A body, a branch and the light share one composition. It is among the oldest studies, and still one of the most affecting.')].join('')}</ol>`
+h3('to-seven','The seventh, which doesn’t exist yet')
+`<p>One picture with the best of all six: the mountains, an extraordinary flower within reach, a hand resting in the same low light, a thought, and someone to talk to. No panel covers it.</p><p>It is a target, and every later version can be held against it. ${L('pl-weeks','The next four weeks')} build toward it.</p>`
+h3('to-lost','What was lost on the way')
+`<p>The newest studies are the most capable, and some of the oldest are the most moving. The early ones had something <em>right here</em>: a branch leaning in, a leaf near enough to touch, small imperfections. Getting that back matters as much as anything technical.</p>`
+table(['Study','Gets right','Lacks'],[['The Eye','Scale, distance, ease of looking','Anything close, rich ground'],['Bedrock','Standing in grass','Variety, depth'],['Landfall','The most of nature in one place','One simple way of drawing it'],['Plants and Vegetation','Light through leaves and petals','A world around them'],['Evening','Composition, stillness, a person','Fine detail'],['Human form','A body that can be posed','Warmth, grace']])
+`<p>All the demos, old and new, are on <a href="${S}#demos">the home page</a>.</p>`)];

/* ---------- how one experience is calculated ---------- */
const WORK=['The shape of the land','Which land can ever be seen','What each pixel is looking at','Its colour, in this light and air'];
const DO=[['Leave it alone',[0,0,0,0],'Nothing is drawn. The last picture is still right.','Nothing','now'],
['Move the Sun',[0,0,0,1],'Only the colours are worked out again. The mountains keep their shape.','2 KB','now'],
['Lower the snow',[0,0,0,1],'Snow is a matter of colour here, so it costs the same as moving the Sun.','2 KB','now'],
['Turn or zoom',[0,0,1,1],'Each pixel looks somewhere new. The land itself is untouched.','2 KB','now'],
['Raise the land',[1,1,1,1],'Its shape has changed, so everything after it has too. This is the dear one.','3,300 KB','now'],
['Take a breath',[0,0,0,1],'Not built. If mist follows the breath, only the air should change.','','then'],
['Close a flower',[0,0,2,2],'Not built. Only the pixels showing the flower, and its shadow, should change.','','then']];
export const calculated=[
part('to','ca-to','Proposed: start from what is asked',`<p class="lead">A scene can be described far more richly than it ever needs to be worked out. What is calculated depends on what somebody just asked to see.</p>`
+h3('ca-write','What was written')
+`<pre>mountain   shape = alpine
           snow above 1700 m
Sun        afternoon
flower     within reach, unfolding
valley     mist follows the breath</pre><p>The mountain, the snow and the Sun exist today, set with sliders. The flower, the mist and this way of writing them don’t.</p>`
+h3('ca-try','Change something')
+`<p>Choose a change, and see what has to be done again. The first five were counted in <a href="${S}arising/?eye">The Eye</a>.</p>
<div class="calc" id="calc"><div class="does" role="group" aria-label="Change something">${DO.map(([t,,,,w],i)=>`<button type="button" data-i="${i}" aria-pressed="${i===1}"${w==='then'?' class="then"':''}>${t}</button>`).join('')}</div>
<ol>${WORK.map((w,i)=>`<li data-w="${DO[1][1][i]}"><span>${w}</span> <b>${DO[1][1][i]?'worked out again':'kept'}</b></li>`).join('')}</ol><p class="says" role="status">${DO[1][2]} <span>Sent to the graphics chip: ${DO[1][3]}.</span></p></div>
<script type="application/json" id="calc-data">${JSON.stringify(DO.map(([t,w,s,b])=>[w,s,b]))}</script>
<p class="cap">Counted on a desktop computer, 21 December 2026, by asking the app what it had done after each change. These are counts of work and not timings.</p>`
+h3('ca-path','From a sentence to a pixel')
+fig(svg(900,330,'Writing becomes dependencies, which are reduced by what is known and by what is asked, and only the remainder is calculated',
 box(20,30,190,74,'What was written','forms and|relationships','soft')+arr('M212 67H246')+box(250,30,190,74,'What needs what','followed back from|the question')+arr('M442 67H476')+box(480,30,190,74,'Settle the known','and drop what|makes no difference')+arr('M672 67H706')+box(710,30,170,74,'What is left','a small formula','good')
 +arr('M795 106V146')+box(690,150,190,70,'Asked by the Eye','this way, this finely')+arr('M688 185H654')+box(460,150,190,70,'Graphics chip','once for each pixel')+arr('M458 185H424')+box(230,150,190,70,'The picture','','good')
 +box(460,252,190,60,'Kept for next time','')+arr('M555 222V248')+arr('M652 282H785V224','if it still holds',720,302)),'It starts from the question and works backwards. Whatever the question doesn’t need is never reached.')
+h3('ca-small','The question worth weeks of work')
+`<blockquote>Given a rich, stable world and one fixed Eye, how small can the remaining work become, as someone turns, zooms, notices something, or changes one relationship?</blockquote>
<p>Most of what is unusual about Phylomorph, as a piece of engineering, is an attempt to answer that.</p>`
+table(['Something can be…','So it needs'],[['written down, and never looked at','Nothing at all'],['seen directly','Its appearance, as finely as a pixel can show'],['out of sight, but casting a shadow','Only where it blocks the light'],['seen only in a reflection','A second question, from the water'],['opened up and inspected','Its whole description']])
+h3('ca-angle','A mountain may never need to be solid')
+`<p>Because it is only ever seen from one place, a far mountain could be a skyline and a few layers of slope, each made finer when looked at closely. A leaf in the hand needs something quite different. Both are allowed.</p>
<p>A reflection is a question too, and an author can ask a strange one. A river can reflect the stars at noon. A pool can hold a mountain that is no longer there.</p>`),
part('mid','ca-mid','x',
change('ca-show','Show what had to be calculated','The app already counts what it redoes. The counts are in a report that only a programmer would open.','One switch, <b>Show the work</b>. What was kept stays quiet, and what was redone lights up. Touch it to see what caused it.','It would be a way to find faults, a way to make things faster and a way to explain the idea. It would also show at once whether the idea is working.',[['A graph of drawing time only','Says that something was slow, and not why.'],['Leave it to outside tools','They show the graphics chip’s work, and know nothing of mountains or breath.']],`It answers the same question as ${L('re-why','asking why')}, with the cost added.`)),
part('from','ca-from','x',table(['Step','Who does it today'],[['Follow back from the question, and drop the rest','<b>Built</b> The kernel does it'],['Settle what can be settled once for each change','<b>Built</b> The kernel does it'],['Turn what is left into a program for the graphics chip','<b>Built</b> The kernel does it'],['Separate finding a surface from colouring it','<b>Partly</b> Arranged by hand'],['Keep a result, and know when it is out of date','<b>Partly</b> Arranged by hand'],['Work out which land can ever be seen','<b>Partly</b> By a method written for land alone'],['Redo only the part of the picture that changed','<b>None</b>']])
+`<p>That difference is the honest measure of progress. The more of this table the kernel does by itself, the closer the idea is to being true.</p>`)];

/* ---------- as a library ---------- */
export const library=[
part('to','lb-to','Proposed: a library, with an app in charge',`<p class="lead">Phylomorph is a library. Another program uses it to show a living scene, and stays in charge of everything else.</p>`
+h3('lb-first','The first program to use it')
+`<p><a href="https://bell.healtoletgo.com/">Bell &amp; Silence</a> is a meditation app. It already plays practices as scores, with bells, breath and words. What it shows is a drawn sky and small pictures of the breath: a pond, a blossom, a wave. Phylomorph will give it a whole place, worth looking at for forty minutes.</p>`
+fig(svg(900,250,'Bell and Silence supplies time, breath, bells and words. Phylomorph returns a picture and reports what was touched and what went wrong',
 box(20,40,300,170,'Bell &amp; Silence','keeps the time|plays the bells|owns Start, Pause and Stop|saves the person’s settings','soft')+box(580,40,300,170,'Phylomorph','the scene and its language|works out what is needed|draws it','good')
 +arr('M322 92H576','time, breath, bells, words',449,80)+arr('M576 158H324','what was touched, what went wrong',449,184)),'The app never has to know how a mountain is drawn. The scene never has to know what a meditation is.')
+h3('lb-who','Who does what')
+table(['Who','Provides','Never has to'],[['<b>The app</b>','Time, signals such as breath, a space on the screen, its own controls','Learn about graphics'],['<b>The author of a scene</b>','Forms, and how they relate','Learn a programming language'],['<b>The author of a library of forms</b>',`What a flower or a mountain is, and ${L('ev-jobs','hints for drawing it cheaply')}`,'Write a separate control for each form'],['<b>Phylomorph</b>','The language, the evaluation, the picture','Decide what the app does next']])
+h3('lb-author','What it takes to write a form')
+ul(['<b>Say what it is</b>, with values that have names: height, opening, colour.','<b>Say what it needs</b>: light, wind, ground, or nothing.','<b>Say how it looks</b> from close, from far and in between.','<b>Say how it answers</b> when it is noticed, or leave that to a sensible default.','Naming, saving, undo, selecting and explaining then come free.'])
+h3('lb-where','Where it should run')
+table(['Place','How','Standing'],[['The web','Rust as WebAssembly, drawing with WebGPU','<b>Built</b>'],['iPhone','The same, inside the app’s web view. Going fully native is a later experiment','<b>Partly</b> In a browser only'],['Desktop','The same, with a pointer and keyboard','<b>Partly</b> In a browser only']])
+`<p>A mountain, a flower or a thought must never depend on a web page, a browser’s clock or a browser’s storage. The web version may still use everything the web offers.</p>`),
part('mid','lb-mid','x',
change('lb-input','Give the library one small door','Arising reads its sliders and its clock directly. Nothing outside can tell it that a bell has rung.','A short list of named signals that an app can send: the time, the breath, a bell, some words. A scene uses them like any other value.','A breath that comes from an app and a breath that comes from a slider should be the same thing to a flower.',[['Let the app reach in and change things','Quick, and every later change to either would break the other.'],['Teach Phylomorph about meditation','It would then be an app, and of use to one program only.']])
+change('lb-page','Separate the library from its page','Arising <em>is</em> a web page. Its drawing, menus, notes and controls know about one another.','The scene goes in a rectangle that an app provides. Arising becomes the first app to use it, with its three marks and its notes.','Only one can be shown at a time today, and only full screen.',[['Embed the whole page in the app','Works in a day, and brings menus, notes and a clock that the app doesn’t want.'],['Write a second renderer for apps','Two of everything, for ever.']],'The test: two scenes in one page, each in its own rectangle, with none of Arising’s controls.')
+change('lb-host','Let a failure stay inside the picture','A graphics fault asks the person to reload the page.','The library reports the fault, keeps the last picture and tries again. The app decides what to say.','In a meditation, the bell must still ring when the landscape fails.',[['Let the library show its own messages','Right for Arising. In someone else’s app they would be a stranger’s voice.']],`${L('re-recover','Recovery')} does the rest.`)),
part('from','lb-from','x',table(['Part','Today'],[['A kernel with no knowledge of the page','<b>Built</b>'],['Signals from outside','<b>None</b>'],['More than one scene in a page','<b>None</b>'],['A scene in part of the screen','<b>None</b>'],['Use by another app','<b>None</b>']])+`<p>Nothing here holds up work on beauty. But a library that no app has used is only a hope.</p>`)];

/* ---------- additions to other pages ---------- */
export const more3={
philosophy:h3('ph-fun','It should be fun')
+`<p>Go into a world, poke at it, make something, talk to someone about it, change how reality works and see what happens. That pleasure is a goal in itself, and a good test of the others. If nobody plays with it, something is wrong with the ideas or with the making.</p>`,
painting:h3('pn-dream','Dreamlike naturalism')
+`<p>That is the name for the look being aimed at. Things have real scale, depth and irregularity, and light passes through what is thin. Then ordinary rules can be set aside whenever the artist likes.</p><p>The two help each other. A flower convincing enough to touch is far stranger when it turns out to hold a night sky. Realism isn’t the measure, though: sometimes one brushstroke persuades more than a thousand exact calculations.</p>`,
plants:h3('pa-reach','Within reach')
+`<p>Mountains say how large a world is. What is close says that you are <em>in</em> it. Between a finer range of mountains and a plainer one with a single luminous flower forty centimetres away, the flower wins.</p>`
+table(['One extraordinary plant has','So that'],[['Petals and leaves that are all a little different','It was grown, and not stamped'],['Veins, and thin and thick places','Light passes through it unevenly'],['An upper and a lower side','A turning leaf changes colour'],['Shadows of one part on another','It has depth in the hand'],['A bitten edge, a fading petal','It has a history'],['A stem that carries each movement','It moves as one thing'],['Roots in real ground','It belongs there']])
+`<p>Then it joins in. It opens. It answers a breath. A word appears inside it. It becomes something else.</p>`,
body:h3('bo-hand','One beautiful hand')
+`<p>Look down. A hand rests on a knee, its fingers slightly curved. Late sunlight comes between them, and the fingertips are warm and faintly clear. A flower grows beside it, in the same light.</p><p>A whole beautiful body is a very large task. One hand is difficult enough, says a great deal, and is the part of us we see most. The studies so far are good anatomy without much feeling, and a grey figure in an empty space can’t say warmth, weight or ease.</p>`,
making:h3('mk-notice','Being noticed')
+`<p>When you notice one flower in a meadow, it doesn’t get an orange outline. It becomes more itself: clearer, more particular, a little apart from the rest. Selecting should begin there, and only become an instrument when precision is needed.</p>`
+table(['The person…','The thing…','It shows'],[['<b>notices</b> it','catches the light, or stirs','Almost nothing. Just enough to say <em>yes, this</em>'],['<b>looks closer</b>, so it is in focus','reveals itself: its veins, its neighbours, the thoughts that belong to it','More of what it is'],['<b>selects</b> it, to change it','stands still for exact work','Edges, handles and measurements, as below']])
+`<p>How a thing answers can be written like any other relationship. Noticing is one more value a scene can use:</p><pre>when a flower is noticed     light its veins
when a river is noticed      send a pulse of light upstream</pre><p>Anything that says nothing about it gets a dependable default.</p>`,
language:h3('ln-cross','Can one idea be used where nobody expected it?')
+`<p>“A flower that opens at sunrise” is easy if a flower already has an <em>opening</em>. “A mountain whose ridges open like petals” is the real question. Can the flower’s way of opening be lent to a mountain, or must someone write a special mountain? <b>Nobody knows yet.</b></p>`
+table(['Operation','Where it’s expected','Where it isn’t'],[['Open','A flower','A mountain range'],['Breathe','A body','A valley'],['Reflect','Water','A remembered thought'],['Shine on','The Sun','A sentence'],['Gather','Drops of ink','Stars'],['Dissolve','Mist','A menu'],['Grow','A tree','A conversation'],['Scatter','Seeds','Words']])
+`<p>Some will be easy, and some will find a real weakness. Finding out is the aim, and not making every pair work at any cost. The first to try is <em>open</em>, because ${L('pa-flower','the first plant')} will need it anyway.</p>`,
errors:h3('re-ask','Questions it must be able to answer')
+ul(['Why is this flower open?','What contributes to how it looks?','Which of that was worked out, and which did someone choose?','What would change if I removed this link?','Why did that take so long?','What stops the link I want from working?'])
+`<p>If almost anything can affect anything else, a scene can become impossible to follow, even with no circles in it. Being able to explain a picture may matter as much as being able to draw it.</p>`,
thoughts:h3('th-talk','What talking to it could be like')
+`<p>Someone has selected a flower.</p><div class="say"><p><b>Make this enormous.</b> The flower rises into the sky.</p><p><b>No, keep the flower small. Make me feel small.</b> The plants around it tower overhead.</p><p><b>Fill the meadow with them, no two alike, and close them when the Sun sets.</b> Two lasting relationships are added.</p><p><b>Why is that one still open?</b> It brightens, and so does a reflection on the water.</p><p><b>Ah. Let moonlight keep all the white ones open.</b></p></div>
<p>Nobody had to learn a programming language. But the companion needed a precise description that it could read, change and explain, and that is why ${L('language','the language')} matters so much.</p>
<p>Words also lead back into the picture. When it says “<u>these flowers</u> are answering <u>reflected light</u>”, touching either phrase shows what is meant. Sometimes the best reply is only to show it.</p>`,
review:h3('rv-second','What a later reading changed')
+`<p>An outside critic then read the whole document and argued that it explained the parts and hid the excitement. That was right.</p>`
+table(['It said','Answer'],[['Say what this is, and why anyone would want it, on the first page',`<b>Yes</b> ${L('overview','The overview')} was rewritten`],['Drop matter as a foundation',`<b>Yes</b> ${L('forms','Forms and appearances')} replaced it`],['Show how one experience is calculated',`<b>Yes</b> ${L('calculated','A page of its own')}, with counts from the running app`],['Put one extraordinary plant before a meadow',`<b>Partly</b> ${L('pa-flower','The plant comes first')}. The patch of grass stays, because a single plant can’t show whether huge numbers work`],['Begin the body with one hand',`<b>Yes</b> ${L('bo-first','After breath')}`],['Bring the companion forward',`<b>Partly</b> ${L('th-comp','Into one small scene')}, once undo works there`],['Four weeks: the machine, the plant, the answering world, a meditation',`<b>Yes</b> ${L('pl-weeks','As time limits, and not promises')}. Saving still comes first`],['Seven founding concepts: form, situated form, appearance, relationship, transformation, experience, demand',`<b>No</b> Three do the work, and ${L('mf-few','the rest can be made from them')}`]])};
export const more3mid={
plants:change('pa-flower','Make one extraordinary plant first','Nothing grows in Arising. The best leaves and petals are in separate studies.','One plant within reach, in the mountain valley, lit by the same Sun. It opens, casts a shadow and can be selected.','It is where presence comes from, and it puts something near and detailed into a method that has only drawn far, smooth land.',[['Start with a meadow','A million plain blades prove speed, and move nobody.'],['Carry over the old plant study whole','It has its own lamp and its own way of drawing. Take what it learned about veins and thickness.']],`${L('pa-patch','The patch of grass')} grows around its foot, and comes next.`)};


/* ---------- Architecture: the function runtime ---------- */
// How the kernel runs today: crates/arising/src/expr.rs (the graph, compile),
// scalar.rs (update, the processor's answer), lower.rs (WGSL), src/arising/field-test.js (agreement).
export const runtime=[
part('to','rt-to','Proposed: one description, worked out two ways',`<p class="lead">A scene is written once, as a graph of small calculations. The runtime works out only what a picture asks for, settles the part that cannot change before the picture is drawn, and gives the same answer on the processor and on the graphics chip.</p>
<p>This is the machine under ${L('evaluation','How it runs')} and ${L('calculated','How one experience is calculated')}, as it is in the code today. Everything on this page is built, except what the last part names.</p>`
+h3('rt-arena','A scene is a graph of calculations')
+`<p>A programmer builds a scene by calling small operations: add, mix, clamp, a sine, a hash, a direction. Each call adds one node to a graph and gives back a small handle to it. The graph is the scene. Nothing is worked out while it is being built, except one thing: when every input to a node is a fixed number, the node is replaced by its answer at once.</p>`
+fig(svg(900,250,'A graph of calculations. The root asks for a colour. Nodes it reads are reached; one it never reads is not',
  box(360,20,180,50,'the root','a colour','soft')
  +box(80,130,170,56,'the Sun','an input','soft')
  +box(290,130,150,56,'the land','a height')
  +box(480,130,150,56,'the pixel','this one')
  +box(690,130,170,56,'a cloud layer','never read','open')
  +arr('M410 70 180 126')+arr('M440 70 365 126')+arr('M480 70 550 126'))
,'The root reaches three nodes. The cloud layer was written but nothing reads it, so it is dropped before anything runs.')
+h3('rt-values','Three kinds of value')
+`<p>Every node gives back one of three kinds of value, and the handle carries the kind. An operation that wants a direction cannot be given a single number: the program will not compile.</p>`
+table(['Kind','What it holds','For example'],[['<b>A number</b>','one decimal number','a height, the hour, a strength'],['<b>A vector</b>','three numbers','a direction, a colour, a place'],['<b>Yes or no</b>','true or false','is this point in shadow?']])
+`<p>On its way to the graphics chip each value travels in a slot of four numbers, so the chip reads all three kinds the same way.</p>`
+h3('rt-compile','Compiling keeps only what is reached')
+`<p>When the graph is finished, it is compiled once into a <b>plan</b>. Compiling does three things, and none of them needs a person:</p>`
+ul(['<b>It follows the graph back from the root</b>, and drops every node the root never reads.','<b>It marks each node as “once per change” or “once per pixel”.</b> A node is once per pixel if it reads the pixel, or reads anything that does. Everything else can be worked out once, before the picture is drawn.','<b>It gives each value on the border between the two a slot</b>, through which the settled answer is handed to the chip.'])
+fig(svg(900,260,'The graph is compiled to a plan. The plan becomes a program for the chip and a calculation the processor can run',
  box(20,100,170,60,'the graph','written by a|programmer','soft')
  +arr('M190 130H236')
  +box(240,100,170,60,'compile','follow back, mark,|give slots','half')
  +arr('M410 130H456')
  +box(460,100,150,60,'the plan','what is reached','soft')
  +arr('M610 115 690 60')+arr('M610 145 690 200')
  +box(694,30,186,60,'a program for the chip','written out in WGSL','good')
  +box(694,170,186,60,'the same plan','run by the processor,|in Rust','good'))
,'One source, two ways to run it. Neither is written by hand, so they can’t drift apart unnoticed. The next sections say how that is checked.')
+h3('rt-partials','The split happens by itself')
+`<p>The “once per change” half is everything that is the same for every pixel of one picture: where the Sun is, the colour of the sky at the horizon, how far the Eye can see. The processor works it out, and hands the chip only the few numbers on the border. The chip then does the “once per pixel” half, millions of times, with those numbers fixed.</p>`
+fig(svg(900,230,'The plan splits by itself. The settled half is worked out once, and only the numbers on the border go to the chip',
  box(20,70,270,90,'once per change','the Sun, the sky’s colours,|the Eye|on the processor','good')
  +box(610,70,270,90,'once per pixel','the colour in|this direction|on the graphics chip','half')
  +arr('M290 115H606','a few slots of four numbers',448,103))
,'The chip never works out the settled half, and the processor works out a pixel only when it is asked about one.')
+`<p>A larger split is still made by hand: finding a surface once and colouring it many times, as the land does when it is baked into a picture of heights. Letting the program find that one too is ${L('ev-stage','a change in step 4')}.</p>`
+h3('rt-lazy','Nothing is worked out twice')
+`<p>The plan remembers every answer from the last picture. When a new picture is asked for, a node in the settled half is worked out again only if something it reads has changed. A slot is sent to the chip only if its numbers changed. If nothing changed, nothing is worked out and nothing is sent.</p>`
+fig(svg(900,250,'Only the hour changed, so only the nodes that read the hour are worked out again',
  box(40,30,170,50,'the hour','changed','bad')
  +box(40,170,170,50,'the place','unchanged')
  +box(330,30,200,50,'where the Sun is','worked out again','bad')
  +box(330,170,200,50,'the mountains’ shape','kept')
  +box(650,100,210,50,'the sky’s colour','worked out again','bad')
  +arr('M210 55H326')+arr('M210 195H326')+arr('M530 55 646 115')+arr('M530 195 646 135'))
,'Move the hour, and the Sun and the sky are worked out again. The mountains’ shape doesn’t read the hour, so it is kept.')
+`<p>The pixel half is lazy too. A part of the program can be put inside a test, such as “only if this point faces the Sun”. Where the test fails, that part is skipped, both on the chip and on the processor.</p>`
+h3('rt-invocation','How a picture is asked for')
+`<p>The viewer, written in JavaScript, gathers what is being asked for into a short list of numbers: the size of the screen, where the Eye looks, how wide it sees, the date, the hour and the place. It hands that list to the plan. The plan updates what has changed, and the viewer draws with the slots that came back.</p>`
+fig(svg(900,200,'Each picture: the viewer gathers the question, the plan updates, the slots go to the chip, the chip draws',
  box(20,70,180,60,'the viewer','gathers the|question','soft')
  +arr('M200 100H246')
  +box(250,70,180,60,'the plan','updates only|what changed','soft')
  +arr('M430 100H476')
  +box(480,70,170,60,'changed slots','sent, if any','half')
  +arr('M650 100H696')
  +box(700,70,180,60,'the chip','draws the picture','good'))
,'The same four steps for every picture. When the person is still, the plan finds nothing changed, and the chip isn’t asked to draw again.')
+table(['When…','Sent to the chip, measured'],[['nothing changes','<b>0 bytes</b>'],['the hour or the snow line moves','<b>2,160 bytes</b> of slots'],['the Eye turns or zooms','<b>2,352 bytes</b>, because the land’s distances are worked out again'],['the land is raised','<b>3.3 million bytes</b>, because its picture of heights is made again (about 16 ms)']])
+`<p>Changing a value never changes the program the chip runs. Only a new graph does, such as a moon added to the sky. Then a new program is built in the background, while the old picture stays on the screen.</p>`
+h3('rt-three','Three places, one plan')
+`<p>The plan is built in Rust and runs in the browser as WebAssembly. The viewer is JavaScript. The chip runs WGSL, written out by Rust from the plan. Only the plan, the question and the slots cross between them.</p>`
+fig(svg(900,250,'JavaScript asks, Rust compiles and answers, the graphics chip draws',
  box(20,85,250,90,'JavaScript','the page, the controls,|asks the question','soft')
  +arr('M270 130 330 130','numbers',300,118)
  +box(334,85,230,90,'Rust, in WebAssembly','the graph, the plan,|the settled half','soft')
  +arr('M564 130 624 130','slots',594,118)
  +box(628,85,252,90,'the graphics chip','the pixel half,|in WGSL','good'))
,'The viewer never learns how a pixel is coloured, and the kernel never learns what a scene is for.')
+`<p>Rust can also work out a single pixel by itself, without the chip. That is how a point on the screen is turned into a direction in the world, and how the two answers are compared.</p>`
+h3('rt-agree','The two answers are checked against each other')
+`<p>Because the processor and the chip run one plan, they can be given the same question and compared. A test in the page draws a picture on the chip, reads back chosen pixels, and works out the same pixels in Rust. They must agree to within <b>one step in 255</b> in each colour. A picture that is kept and reused must agree with one drawn directly to within two steps.</p>`
+`<p>The test runs from the scene’s benchmark, on whatever device the page is open on. It is not part of the check that runs on every change.</p>`),
part('mid','rt-mid','What is still open',
`<p>The machine above is built, and it checks itself when asked. Four things about it are still open. None of them blocks the work that is done.</p>`
+ul(['<b>The agreement is checked by hand.</b> It runs when someone opens the benchmark, on the devices they happen to have. A new operation could disagree on a phone, and nothing would say so until then.',
`<b>The larger split is made by hand.</b> The kernel splits change from pixel by itself, but separating a surface from its colour was arranged for two scenes. Whether a program can find that split is ${L('ev-stage','still a hope')}.`,
'<b>A new graph builds a new program.</b> It is built in the background, so nothing freezes, but how long it takes on a warm phone has not been measured.',
'<b>There are only three kinds of value.</b> No lists, no pictures as values. The land’s picture of heights is read through one special operation, not as a value of its own.'])),
part('from','rt-from','x',
`<p>The runtime is the most finished part of Arising.</p>`
+table(['Part','Today'],[['The graph, compiling, and the two ways to run it','<b>Built</b>'],['Splitting change from pixel','<b>Built</b> By itself'],['Working out only what changed, and sending only that','<b>Built</b> A still picture costs nothing'],['The processor and the chip agreeing','<b>Built</b> Within one step in 255, checked by hand'],['Splitting a surface from its colour','<b>Partly</b> By hand, for two scenes'],['A scene written in the language','<b>None</b> The graphs are written in Rust by programmers']])
+`<p>Nobody but a programmer can write these graphs yet. ${L('language','Writing a scene')} is where that changes.</p>`)];
