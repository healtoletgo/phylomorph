// The tour, how one experience is calculated, and Phylomorph as a library; with what the second outside reading added.
import {box,arr,svg,fig,table,h3,change,part,ul} from './lib.ts';
const L=(id:string,t:string)=>`<a href="#${id}">${t}</a>`;
const S='https://phylomorph.healtoletgo.com/';

/* ---------- the tour ---------- */
const stop=(n:number,img:string,alt:string,href:string,name:string,t:string,doit:string,why:string)=>`<li><a href="${S}${href}"><img src="${img}.jpg" alt="${alt}"></a><div><h3 id="to-${n}">${n}. ${t}</h3><p><b>Try this.</b> ${doit}</p><p><b>Why it matters.</b> ${why}</p><p><a href="${S}${href}">Open ${name}</a></p></div></li>`;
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
const DO:[string,number[],string,string,string][]=[['Leave it alone',[0,0,0,0],'Nothing is drawn. The last picture is still right.','Nothing','now'],
['Move the Sun',[0,0,0,1],'Only the colours are worked out again. The mountains keep their shape.','2 KB','now'],
['Lower the snow',[0,0,0,1],'Snow is a matter of colour here, so it costs the same as moving the Sun.','2 KB','now'],
['Turn or zoom',[0,0,1,1],'Each pixel looks somewhere new. The land itself is untouched.','2 KB','now'],
['Raise the land',[1,1,1,1],'Its shape has changed, so everything after it has too. This is the dear one.','3,300 KB','now'],
['Take a breath',[0,0,0,1],'Not built. If mist follows the breath, only the air should change.','','then'],
['Close a flower',[0,0,2,2],'Not built. Only the pixels showing the flower, and its shadow, should change.','','then']];
const DO1=DO[1];if(!DO1)throw Error('design/g.ts: the table of what each action costs has no second row (Move the Sun)');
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
<ol>${WORK.map((w,i)=>`<li data-w="${DO1[1][i]}"><span>${w}</span> <b>${DO1[1][i]?'worked out again':'kept'}</b></li>`).join('')}</ol><p class="says" role="status">${DO1[2]} <span>Sent to the graphics chip: ${DO1[3]}.</span></p></div>
<script type="application/json" id="calc-data">${JSON.stringify(DO.map(([,w,s,b])=>[w,s,b]))}</script>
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
// Every fact here is from the code. The graph and compiling: crates/arising/src/expr.rs (push folds fixed
// numbers, compile drops, sorts and gives slots); each picture: scalar.rs (update); the chip's program:
// lower.rs; the Sun's glow: day.rs solar(). The numbers for the glow were measured by compiling the
// trimmed example below through the kernel (17 steps kept, 1 dropped, 2 on the processor, 8 on the chip).
// Agreement: src/arising/field-test.js (max8Bit <= 1).
const ol=(a:string[])=>`<ol>${a.map(x=>`<li>${x}</li>`).join('')}</ol>`;
const pre=(t:string,c:string)=>`<figure><pre tabindex="0"><code>${t.replaceAll('&','&amp;').replaceAll('<','&lt;')}</code></pre><figcaption>${c}</figcaption></figure>`;
const GLOWOUT=`<table><tbody><tr><th>Whole-picture steps redone</th><td>…</td></tr><tr><th>Sent to the graphics chip</th><td>slot 0: …<br>slot 1: …<br>slot 2: …</td></tr><tr><th>Pixel steps</th><td>…</td></tr><tr><th>Compiling kept</th><td>…</td></tr></tbody></table>`;
const live=(kind:string,inner:string,first='<p>Starting the kernel…</p>')=>`<div class="live" data-example="${kind}"><p class="live-head"><b>Try it.</b> This runs the real kernel, here in the page.</p>${inner}<div class="live-out" role="status">${first}</div></div>`;
const slider=(k:string,label:string,min:number,max:number,v:number)=>`<label class="live-slider"><span>${label}</span><input type="range" data-k="${k}" min="${min}" max="${max}" value="${v}"><output></output></label>`;
const pic=(k:string,cap:string,w=240,h=150)=>`<figure><canvas data-k="${k}" width="${w}" height="${h}"></canvas><figcaption>${cap}</figcaption></figure>`;
const st=(n:string,b:string)=>`<g data-step="${n}">${b}</g>`;
const KEYS='Green: worked out once for the whole picture, on the processor. Violet: worked out for every pixel, on the graphics chip.';
export const runtime=[
part('to','rt-to','Proposed: write it once, work out only what is needed',`<p class="lead">A scene is a recipe of small calculations. The runtime is the machine that cooks it: it throws away what isn’t needed, does the parts that are the same everywhere once, and leaves only the rest to be done for each pixel.</p>
<p>This page follows one real example through that machine, step by step, with the numbers it produced. It is the working half of ${L('language','Writing a scene')} and ${L('evaluation','How it runs')}.</p>`
+h3('rt-short','The whole thing in five steps')
+fig(svg(900,180,'Write, build, compile, then for each picture the processor updates and the graphics chip draws',
  box(10,40,160,90,'1. Write','a scene|Rust today,|the language later')
  +arr('M170 85H188')+box(192,40,160,90,'2. Build','a recipe of|small steps,|a graph')
  +arr('M352 85H370')+box(374,40,160,90,'3. Compile','trim it and|sort it,|once')
  +arr('M534 85H552')+box(556,40,160,90,'4. Each picture','the processor|redoes what|changed','good')
  +arr('M716 85H734')+box(738,40,152,90,'5. Draw','the graphics|chip colours|every pixel','half'))
,'Steps 1 to 3 happen once, when the scene is made. Steps 4 and 5 happen for every picture, up to sixty times a second.')
+ol(['<b>Write.</b> Someone describes the scene: “a golden glow around the Sun, stronger when the Sun is high”.','<b>Build.</b> That description becomes a <em>graph</em>: small steps such as “multiply”, “mix two colours” or “the angle between two directions”, joined by arrows that say which step uses which answer.','<b>Compile.</b> Once, the graph is trimmed and sorted: steps nobody uses are thrown away, and each remaining step is marked as either the same for the whole picture, or different for every pixel.','<b>Each picture.</b> The computer’s main processor redoes only the whole-picture steps whose inputs changed, such as the Sun’s height when the hour moves, and sends the answers to the graphics chip.','<b>Draw.</b> The graphics chip runs the per-pixel steps for every pixel at once, using those answers.'])
+h3('rt-words','Six words this page uses')
+table(['Word','Means','In the example'],[['<b>Step</b>','One small calculation','“the angle between this pixel’s direction and the Sun”'],['<b>Graph</b>','All the steps of a scene, with arrows from each answer to the steps that use it','the Sun’s glow is 17 steps'],['<b>Input</b>','A value that comes from outside the scene, and can change between pictures','where the Sun is; where the Eye looks'],['<b>Whole-picture step</b>','A step whose answer is the same for every pixel. Done once a picture, by the processor','the Sun’s height'],['<b>Pixel step</b>','A step whose answer differs from pixel to pixel. Done for every pixel, by the graphics chip','how far this pixel is from the Sun'],['<b>Slot</b>','A numbered place where the processor leaves an answer for the graphics chip to read','slot 2 holds 0.8']])
+`<p>The <b>processor</b> is the computer’s main chip, which runs everything else. The <b>graphics chip</b> does the same small job for millions of pixels at once. Everything here is about giving each of them the right work.</p>`
+h3('rt-lang','Where the language comes in')
+`<p>The ${L('language','scene language')} is how an author will write a scene. The runtime is what works the scene out. They meet in the graph: every line of the language turns into a handful of steps, and the runtime never sees the language itself, only the graph.</p>`
+fig(svg(900,250,'A line of the scene language, or Rust code today, becomes the same graph, which the runtime works out',
  box(20,30,290,70,'The scene language','part glow = halo { … }|planned, not built yet','open')
  +box(20,150,290,70,'Rust code','a.mix(sky, gold, …)|what programmers write today')
  +arr('M310 65 376 110')+arr('M310 185 376 140')
  +box(380,90,190,70,'The graph','the same, whichever|way it was written')
  +arr('M570 125H616')
  +box(620,90,260,70,'The runtime','compiles it once,|works it out each picture','good'))
,'The language isn’t built yet. Today programmers build the same graphs by calling the steps directly in Rust. The runtime can’t tell the difference, so it can be finished first, and the language put on top.')
+table(['The language has…','It becomes, in the graph','For example'],[['A fixed value','a step that always gives the same answer','<code>30cm</code>, <code>gold</code>'],['A value from outside','an input','<code>sun</code>, the hour, a breath'],['A function','a few steps joined together','<code>1 - 0.5 * shade.depth</code> is two steps'],['An object','a group of steps, built by one function','a <code>halo</code> is the 10 steps of the glow below'],['A name used elsewhere','an arrow','<code>shade.depth</code> in the meadow is an arrow from the shade’s steps']])
+h3('rt-meadow','One line of the language, as a graph')
+`<p>The ${L('ln-sketch','language page')} has the line <code>height = 30cm * (1 - 0.5 * shade.depth)</code>: grass is up to half as tall where the shade is deep. It becomes four steps:</p>`
+fig(svg(900,170,'shade.depth, times 0.5, one minus that, times 30 cm, gives the grass height',
  box(10,50,170,64,'shade.depth','differs from|place to place','half')
  +arr('M180 82H216')+box(220,50,130,64,'× 0.5','','half')
  +arr('M350 82H386')+box(390,50,140,64,'1 − that','','half')
  +arr('M530 82H566')+box(570,50,140,64,'× 30 cm','','half')
  +arr('M710 82H746')+box(750,50,140,64,'grass height','in this place','half'))
,'All four are pixel steps: each reads the shade’s depth, which differs from place to place, so each must be done again for every place seen.')
+`<p>Now suppose the author writes <code>shade.depth</code> as a fixed <code>0</code>. The steps are worked out the moment they are built: <code>0.5 × 0 = 0</code>, <code>1 − 0 = 1</code>, <code>30cm × 1 = 30cm</code>. The whole line becomes the single fixed value <code>30cm</code>, and nothing is left to do for any picture or any pixel.</p>`
+live('meadow',`<div class="pics">${pic('cpu','The grass height across a meadow, worked out by the processor. Brighter is taller.',480,60)}</div><label class="live-check"><input type="checkbox" data-k="fixed"> Make <code>shade.depth</code> the fixed number 0</label><pre class="live-code" data-k="code"></pre>`)
+h3('rt-glow','The example: the Sun’s glow')
+`<p>The rest of this page follows one real piece of the sky in Arising: the golden glow around the Sun. In the language it might one day be written like this:</p>`
+pre(`part glow = halo { around = sun   colour = gold   strength = 0.35 * sun.height }`,'<b>A sketch</b>, in the spelling of the language page. Not running code.')
+`<p>Today it is written in Rust. This is the glow, trimmed from <code>solar()</code> in <code>crates/arising/src/day.rs</code>. Each line builds one or two steps; nothing is worked out yet.</p>`
+pre(`let sun    = a.input3(0, "sun direction");     // where the Sun is
let centre = a.input3(1, "where the Eye looks");
let ray    = a.norm(a.minus(centre, a.pixel())); // this pixel's direction
let angle  = a.acos(a.dot(ray, sun));          // angle to the Sun
let glow   = a.exp(a.mul(a.f(-4.), angle));    // 1 at the Sun, then fading
let strength = a.mul(a.f(1.6), a.y(sun));     // more when the Sun is high
let clouds = a.input(2, "cloud cover");        // written, never used
let colour = a.mix(sky_blue, gold, a.mul(glow, strength));`,'Trimmed from the real sky, which works out each pixel’s direction from three more inputs, and blends the glow into the air. This is exactly the graph the boxes below run.')
+fig(svg(900,440,'The graph of the Sun’s glow. Inputs at the top, the colour at the bottom, cloud cover unused',
  st('sun',box(20,20,190,56,'sun direction','(0, 0.5, 0.87)','good'))
  +st('centre',box(240,20,170,56,'where the Eye looks','(120, 75, 120)','good'))
  +box(440,20,170,56,'this pixel','its position','half')
  +st('clouds',box(690,20,190,56,'cloud cover','nothing uses it','open'))
  +st('height',box(20,130,190,56,'the Sun’s height','0.5','good'))
  +st('strength',box(20,240,190,56,'× 1.6','= 0.8','good'))
  +st('ray',box(340,130,200,56,'which way it looks','from the Eye','half'))
  +st('angle',box(340,240,200,56,'angle to the Sun','different everywhere','half'))
  +st('glow',box(600,240,170,56,'glow','e to the −4 × angle','half'))
  +st('colour',box(560,355,320,56,'the colour','mix blue and gold by glow × 0.8','half'))
  +arr('M115 76V126')+arr('M115 186V236')+arr('M325 76 420 126')+arr('M525 76 460 126')+arr('M440 186V236')
  +arr('M200 76 360 236')+arr('M540 268H596')+arr('M685 296V351')+arr('M210 280 556 380'))
,KEYS+' Dashed: thrown away when compiled. Move a slider below, and the steps it redoes light up.')
+live('glow',`<div class="pics">${pic('cpu','Worked out by the processor, pixel by pixel')}${pic('gpu','Drawn by the graphics chip')}</div>${slider('el','The Sun’s height',-15,30,20)}${slider('look','Look left or right',-60,60,0)}${slider('clouds','Cloud cover',0,100,0)}`,GLOWOUT)
+h3('rt-kinds','Three kinds of value')
+`<p>Every step gives back one of three kinds of value, and every step says which kinds it takes. Rust checks this while the scene is being written, before anything runs.</p>`
+table(['Kind','What it holds','In the glow'],[['<b>A number</b>','one number','the Sun’s height, 0.5; the strength, 0.8; −4'],['<b>A vector</b>','three numbers','the Sun’s direction (0, 0.5, 0.87); gold (1, 0.85, 0.55)'],['<b>Yes or no</b>','true or false','is the Sun above the horizon? (in the real sky)']])
+`<p>A mistake of kind is caught at once. Writing <code>a.mix(sky_blue, gold, sun)</code> asks to mix by a <em>direction</em> where an <em>amount</em> is needed, and Rust refuses: <code>expected F, found V</code> (a number was expected, a vector was given). The language will need the same check, and say it in words an author understands.</p>`
+h3('rt-compile','Compiling: four jobs, done once')
+`<p>When the graph is finished it is compiled once. The kernel does four jobs, and none needs a person.</p>`
+table(['Job','What it does','In the glow'],[['<b>1. Work out fixed parts at once</b>','A step whose inputs are all fixed is replaced by its answer as soon as it is built','the meadow line above, when the shade is 0'],['<b>2. Throw away what nobody uses</b>','Follow the arrows back from the final colour. Every step not reached is dropped','cloud cover: 18 steps built, 17 kept'],['<b>3. Sort the rest</b>','A step that reads the pixel, or reads a step that does, is a pixel step. Every other step is a whole-picture step','2 whole-picture steps, 8 pixel steps (the other 7 are inputs and fixed values)'],['<b>4. Write the chip’s program</b>','The pixel steps are written out in WGSL, the language graphics chips run. Each answer the chip needs from the processor gets a slot','3 slots: the Sun, where the Eye looks, and 0.8']])
+fig(svg(900,300,'The processor leaves three answers in three slots; the chip’s program reads them for every pixel',
  box(20,30,300,60,'sun direction','(0, 0.5, 0.87)','good')
  +box(20,120,300,60,'where the Eye looks','(120, 75, 120)','good')
  +box(20,210,300,60,'the Sun’s height × 1.6','0.5 × 1.6 = 0.8','good')
  +box(600,30,280,240,'the chip’s program','runs for every pixel,|reading slots 0, 1 and 2','half')
  +arr('M320 60H596','slot 0',458,50)+arr('M320 150H596','slot 1',458,140)+arr('M320 240H596','slot 2',458,230))
,'The border between the two halves. Only three small answers cross it, whatever the size of the screen.')
+`<p>This is the chip’s program that the kernel wrote for the glow. Only the comments are ours, and the numbering is the kernel’s:</p>`
+pre(`let n0  = bindings[0].xyz;          // slot 0: the Sun's direction
let n1  = bindings[1].xyz;          // slot 1: where the Eye looks
let n3  = n1 - sample_point;        // from this pixel to the centre
let n4  = safe_normalize(n3);       // which way this pixel looks
let n7  = bindings[2].x;            // slot 2: 0.8, worked out by the processor
let n11 = dot(n4, n0);
let n12 = acos(clamp(n11, -1.0, 1.0)); // the angle to the Sun
let n14 = -4.0f * n12;
let n15 = exp(n14);                 // the glow
let n16 = n15 * n7;
let n17 = mix(vec3f(0.1f, 0.2f, 0.55f), vec3f(1.0f, 0.85f, 0.55f), n16);
return n17;                         // this pixel's colour`,'Eight pixel steps, one line each. Cloud cover isn’t here at all. The Sun’s height isn’t worked out here either: it arrives finished, in slot 2.')
+h3('rt-picture','Each new picture')
+`<p>For every picture, the page gathers its inputs (where the Eye looks, the screen’s size, the date, the hour and the place) and hands them to the kernel. The kernel remembers every answer from the last picture, and redoes a whole-picture step only if something it reads has changed. It sends a slot only if its numbers changed. Measured on the glow:</p>`
+fig(svg(900,170,'Four kinds of new picture, and the work each causes',
  box(10,30,200,110,'Nothing changes','worked out: 0|sent: nothing')
  +box(230,30,200,110,'The view turns','worked out: 0|sent: slot 1|(where the Eye looks)','good')
  +box(450,30,200,110,'The Sun moves','worked out: 2|sent: slots 0 and 2|0.8 becomes 0.64','good')
  +box(670,30,220,110,'The clouds change','worked out: 0|sent: nothing|nothing uses them'))
,'Turning the view changes only an input the chip reads, so the processor has nothing to redo. Moving the Sun redoes the two steps that read it.')
+`<p>The graphics chip still colours every pixel of each new picture. That part is fast, because it was sorted to be. Changing a value never changes the chip’s program: the kernel’s own test checks that the program is unchanged after its inputs change. Only a new graph, such as a second moon added to the sky, needs a new program, and that is built in the background while the old picture stays up.</p>`
+`<p>The same counts, for the whole of Arising’s mountain scene:</p>`
+table(['When…','Sent to the graphics chip'],[['nothing changes','<b>0 bytes</b>'],['the hour or the snow line moves','<b>2,160 bytes</b> of slots'],['the Eye turns or zooms','<b>2,352 bytes</b>: the slots, and the land’s distances worked out again'],['the land is raised','<b>3.3 million bytes</b>: its picture of heights is made again, in about 16 ms']])
+h3('rt-skip','Three ways work is skipped')
+table(['Skipped…','How','Example'],[['<b>Never built</b>','Dropped while compiling, because nothing uses it','cloud cover in the glow'],['<b>Not redone</b>','Kept from the last picture, because nothing it reads changed','the Sun’s height, while the view turns'],['<b>Not done for this pixel</b>','A test around a group of pixel steps. Where the test fails, the whole group is skipped','at night, the glow'],])
+`<p>The last one, in the real sky. <code>h</code> is the Sun’s height. If the Sun is more than about 11° below the horizon, every pixel skips the whole glow, and keeps the plain air:</p>`
+pre(`a.when(a.less(a.f(-0.2), h), air, || {
    // ...the glow: the angle, the core, the halo, and their colours...
})`,'From <code>solar()</code> in <code>day.rs</code>. On the chip it becomes an <code>if</code>. The processor skips it in the same way when it works out a pixel.')
+live('night',`<div class="pics">${pic('cpu','The glow, with the night test around it')}</div>${slider('el','The Sun’s height',-30,30,10)}`)
+h3('rt-who','Who does what')
+fig(svg(900,250,'The page asks, Rust compiles and does the whole-picture steps, the graphics chip does the pixel steps',
  box(20,80,250,100,'The page','JavaScript: the menus,|the touches, the clock;|gathers the inputs')
  +arr('M270 130H330','inputs',300,118)
  +box(334,80,230,100,'The kernel','Rust, run in the browser|as WebAssembly: the graph,|whole-picture steps','good')
  +arr('M564 130H624','slots',594,118)
  +box(628,80,252,100,'The graphics chip','WGSL, written by|the kernel:|the pixel steps','half'))
,'Only the inputs and the slots cross between them. The page never learns how a pixel is coloured, and the kernel never learns what a menu is.')
+`<p>The kernel can also work out a single pixel by itself, without the chip. It does that to turn a touch on the screen into a direction in the world, and to check the chip’s work.</p>`
+h3('rt-agree','Checking the processor and the chip agree')
+`<p>The chip’s program and the processor’s steps come from one graph, so they should give the same colours. A test makes sure:</p>`
+fig(svg(900,230,'The chip draws, 32 points are read back, Rust works out the same 32 points, and each colour must match within one step in 255',
  box(20,20,300,70,'The graphics chip','draws a test picture','half')
  +box(20,140,300,70,'The kernel, in Rust','works out the same 32 points','good')
  +arr('M320 55 556 100','32 points read back',440,60)+arr('M320 175 556 135')
  +box(560,80,320,80,'Compare','every colour within|1 step in 255','bad'))
,'Colours are stored as steps from 0 to 255. One step is the smallest difference a picture can hold.')
+live('agree',`<div class="pics">${pic('cpu','The processor')}${pic('gpu','The graphics chip')}</div>${slider('el','The Sun’s height',-15,30,12)}<p><button type="button" data-k="compare">Compare every pixel</button></p>`)
+`<p>A second check moves a brush across a strip of 256 points, and compares them at three moments. The test runs from a scene’s benchmark, on whatever device the page is open on. It is not part of the check that runs on every change.</p>`),
part('mid','rt-mid','What is still open',
`<p>The machine above is built, and checks itself when asked. Four things about it are open. None blocks the work that is done.</p>`
+ul(['<b>The agreement is checked by hand.</b> It runs when someone opens the benchmark, on the devices they have. A new step could disagree on a phone, and nothing would say so until then.',
`<b>A larger split is still made by hand.</b> The kernel sorts whole-picture from pixel steps by itself. But finding a surface once and colouring it many times, as the land does when its heights are baked into a picture, was arranged by hand for two scenes. Whether a program can find that split is ${L('ev-stage','still a hope')}.`,
'<b>A new graph needs a new program.</b> It is built in the background, so nothing freezes, but how long that takes on a warm phone hasn’t been measured.',
'<b>Only three kinds of value.</b> There are no lists, and no pictures as values. The land’s picture of heights is read through one special step.'])),
part('from','rt-from','x',
`<p>The runtime is the most finished part of Arising.</p>`
+table(['Part','Today'],[['Building a graph, compiling it, writing the chip’s program','<b>Built</b>'],['Sorting whole-picture from pixel steps','<b>Built</b> By itself'],['Redoing and sending only what changed','<b>Built</b> A still picture sends nothing'],['The processor and the chip agreeing','<b>Built</b> Within one step in 255, checked by hand'],['Separating a surface from its colour','<b>Partly</b> By hand, for two scenes'],['Writing a scene in the language','<b>None</b> Programmers build graphs in Rust'],])
+`<p>Nobody but a programmer can write a graph yet. ${L('language','Writing a scene')} is where that changes.</p>`)];
