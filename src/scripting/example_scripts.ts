export interface ExampleScript {
    title: string;
    preview: string;
    description: string;
    code: string;
}

const tutorialCode = `\
// Add a stack of drops at the center. New ink pushes older ink outward.
const operations = [];
const palette = colorSets[0];
const w = this.canvasWidth, h = this.canvasHeight;
const center = new Vec2(w/2, h/2);
const radius = Math.min(w, h) / 5;
for (let i = 0; i < 16; i++) {
    operations.push(new InkDropOperation(center, radius, palette[i % palette.length]));
}

// Rake concentric arcs from opposite sides.
for (const edge of [0, w]) {
    operations.push(new CircularLineTine(new Vec2(edge, h/2), w/4, 2, w/8));
}
return operations;\
`;

const concentricCirclesCode = `\
// Start with the outermost disc and paint smaller discs on top.
// Passing false keeps the circles from pushing each other outward.
const center = new Vec2(this.canvasWidth/2, this.canvasHeight/2);
const radius = Math.min(this.canvasWidth, this.canvasHeight) * 0.48;
const palette = colorSets[1];
const operations = [];
for (let i = 20; i > 0; i--) {
    operations.push(new InkDropOperation(center, radius*i/20, palette[i % palette.length], false));
}
return operations;\
`;

const floatingInk = `\
// Suminagashi. Touch the water with ink, then clear the center.
const w = this.canvasWidth, h = this.canvasHeight;
const size = Math.sqrt(w*h);
const paper = Color.withHex("f5f2e9");
const washes = ["232a2c", "545957", "96978e", "363b3b", "747975"].map(Color.withHex);
const ops = [new ChangeBaseColorOperation(paper)];
let seed = 41;
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

function pool(x, y, radius, rings) {
    const step = size * radius / Math.sqrt(rings);
    let center = new Vec2(w*x, h*y);
    for (let i = 0; i < rings; i++) {
        // Let the brush wander as the pool grows.
        center = center.add(new Vec2(random()-0.5, random()-0.5).scale(step*0.51));
        const r = step * Math.sqrt(1 - i/rings);
        const ink = washes[Math.floor(random()*washes.length)];
        ops.push(new InkDropOperation(center, r*(0.36 + random()*0.44), ink));
        ops.push(new InkDropOperation(center, r*(0.53 + random()*0.84), paper));
    }
}

pool(0.33, 0.45, 0.81, 39);
pool(0.78, 0.64, 0.37, 18);
pool(0.52, 0.17, 0.18, 7);

// A breath moves the whole sheet. Smaller ripples disturb the edges.
function drift(angle, wavelength, amplitude) {
    const direction = new Vec2(Math.cos(angle), Math.sin(angle)).scale(size);
    const wave = {wavelength: size*wavelength, amplitude: size*amplitude, phase: angle};
    ops.push(new WavyLineTine(Vec2.zero(), direction, 1, 1, size*50, wave));
}
drift(0.35, 0.72, 0.13);
drift(1.75, 0.57, 0.093);
ops.push(new Vortex(new Vec2(w*0.55, h*0.46), size*0.34));
drift(-0.64, 0.29, 0.029);
drift(1.17, 0.13, 0.008);
drift(0.16, 0.056, 0.0016);
return ops;`;

const nonpareil = `\
// Nonpareil study. Try changing pitch to 14 for a fine comb.
const w = this.canvasWidth, h = this.canvasHeight;
const pitch = 19;
const colors = ["162b3b", "287a79", "f3d899", "b64134", "501e38", "e69446"].map(Color.withHex);
const ops = [new ChangeBaseColorOperation(colors[0])];

// Build bands of ink. Each new drop pushes the earlier ones outward.
const center = new Vec2(w/2, h/2);
const radius = Math.hypot(w, h) * 0.62;
const bands = 52;
for (let i = 0; i < bands; i++) {
    const r = radius * Math.sqrt(2*(bands-i)-1) / bands;
    ops.push(new InkDropOperation(center, r, colors[i%colors.length]));
}

// Two broad, opposing passes, offset by half a tooth.
const columns = Math.ceil(w/92);
ops.push(new LineTine(new Vec2(0, 0), new Vec2(0, h*1.35), columns, 92));
ops.push(new LineTine(new Vec2(46, h), new Vec2(0, -h*1.35), columns, 92));

// A tooth pulls a narrow point to the left. Halfway to the next tooth
// the ink bows out to the right. Stack shorter ripples at the same phase
// so their peaks line up at each tooth and cancel between teeth.
const pull = pitch*0.435;
for (let n = 1; n <= 8; n++) {
    const amplitude = pull * (1 - (n/10)**2) / n**1.42;
    const wave = {wavelength: pitch/n, amplitude, phase: Math.PI/2};
    ops.push(new WavyLineTine(Vec2.zero(), new Vec2(0, h), 1, 1, 4000, wave));
}

// Let the rows drift a little as the comb passes through.
ops.push(new WavyLineTine(Vec2.zero(), new Vec2(w, 0), 1, 1, 4000,
    {wavelength: pitch*21, amplitude: pitch*0.38}));
return ops;`;

const frenchCurl = `\
// French curl study. Change the seed for a different stone ground.
let seed = 73;
function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
}
const w = this.canvasWidth, h = this.canvasHeight;
const colors = ["231c39", "994257", "e6835b", "ffe0a4", "336975"].map(Color.withHex);
const ops = [new ChangeBaseColorOperation(colors[0])];
const scale = Math.sqrt(w*h / 32);

// Throw small clusters of contrasting colors onto the bath.
for (let i = 0; i < 16; i++) {
    const p = new Vec2(random()*w, random()*h);
    for (let j = 0; j < 3; j++) {
        const r = scale * (0.9 - j*0.26);
        ops.push(new InkDropOperation(p, r, colors[(i+j)%colors.length]));
    }
}

// Turn a stylus in staggered rows. Repeat a turn for tighter curls.
const step = Math.max(150, scale*1.5);
for (let row = 0; row*step < h; row++) {
    for (let x = step*(row%2 ? 0.85 : 0.35); x < w; x += step) {
        const p = new Vec2(x, step*(row+0.5));
        ops.push(new Vortex(p, step*0.85));
    }
}
return ops;`;

const peacock = `\
// A modern fan pattern. A comb pulls nested eyes into plumes.
const w = this.canvasWidth, h = this.canvasHeight;
const pitch = Math.max(w, h)/5;
const colors = ["092439", "daa64d", "176971", "3bb4a2", "0e4857", "f4d587", "132d50"].map(Color.withHex);
const ops = [new ChangeBaseColorOperation(colors[0])];
const center = new Vec2(w/2, h/2);
for (let i = 0; i < 21; i++) {
    const radius = pitch * (i%7 === 1 ? 0.42 : 0.86);
    ops.push(new InkDropOperation(center, radius, colors[i%7]));
}

// Pull alternating points up and down, then bend the whole fan.
ops.push(new LineTine(new Vec2(w/2, h), new Vec2(0, -h*1.6), 3, pitch));
ops.push(new LineTine(new Vec2(w/2 + pitch/2, 0), new Vec2(0, h*1.6), 3, pitch));
ops.push(new WavyLineTine(new Vec2(w/2, 0), new Vec2(0, h*0.28), 1, 1));

// Scatter a gold filigree around the eye, all in one undo step.
const gold = [];
for (let i = 0; i < 36; i++) {
    const a = i * Math.PI / 18;
    const offset = new Vec2(0.32*Math.cos(a), 0.55*Math.sin(a));
    gold.push({center: center.add(offset.scale(pitch)), radius: pitch*0.012, color: colors[5]});
}
ops.push(new ScatterOperation(gold));
return ops;`;

const bouquet = `\
// Bouquet study. Stagger the fans by half a repeat on alternate rows.
const w = this.canvasWidth, h = this.canvasHeight;
const pitch = Math.max(w, h) / 3.5;
const colors = ["742c24", "e4b954", "932c1f", "f3dc92", "254d91", "d89a43", "ad3720", "f5dc9d"].map(Color.withHex);
const ops = [new ChangeBaseColorOperation(colors[0])];
const teeth = 14;

// Build each row across the previous one, leaving the crowns visible.
for (let row = 0; row < h/(pitch*0.84) + 1; row++) {
    const y = (row*0.84 + 0.12) * pitch;
    for (let col = 0; col < w/pitch + 0.5; col++) {
        const x = (col + (row%2)/2) * pitch;
        for (let i = 0; i < 9; i++) {
            const center = new Vec2(x, y + i*pitch*0.05);
            const radius = pitch * (0.545 - i*0.058);
            const color = colors[(i + row*3 + col)%colors.length];
            ops.push(new InkDropOperation(center, radius, color, false));
        }
    }
}

// Combine two ripples to round the tops and pinch the gaps between them.
function ripple(wavelength, amplitude) {
    const wave = {wavelength, amplitude, phase: Math.PI/2};
    ops.push(new WavyLineTine(new Vec2(0, 0), new Vec2(w, 0), 1, 1, 4000, wave));
}
ripple(pitch/teeth, -pitch*0.016);
ripple(pitch/(2*teeth), pitch*0.0035);

// Let the stems drift gently from side to side.
ops.push(new WavyLineTine(new Vec2(0, 0), new Vec2(0, h), 1, 1, 4000,
    {wavelength: pitch*1.7, amplitude: pitch*0.07}));
return ops;`;

const agate = `\
// Stones / Agate. Change the seed to throw a new sheet.
let seed = 341;
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const w = this.canvasWidth, h = this.canvasHeight;
const scale = Math.sqrt(w*h);
const ops = [new ChangeBaseColorOperation(Color.withHex("8d3423"))];
function point() {
    return new Vec2(w*random(), h*random());
}

// Each successive throw squeezes the earlier colors into veins.
function throwInk(hex, count, size) {
    const color = Color.withHex(hex);
    for (let i = 0; i < count; i++) {
        const radius = scale * size * (0.45 + random());
        ops.push(new InkDropOperation(point(), radius, color));
    }
}
throwInk("e79e37", 12, 0.16);
throwInk("963422", 9, 0.098);
throwInk("243d49", 16, 0.093);
throwInk("3869a2", 17, 0.095);
throwInk("9daea6", 26, 0.071);
throwInk("34578a", 9, 0.042);
throwInk("afbab0", 16, 0.036);

// Finish with a spray of pale limestone chips.
const chips = [];
for (let i = 0; i < 215; i++) {
    const radius = scale * (0.001 + 0.018 * random()**2);
    chips.push({center: point(), radius, color: Color.withHex("fae6bb")});
}
ops.push(new ScatterOperation(chips));
return ops;`;

const fantasy = `\
// Fancy marble. Alternate two pigments, then trail a stylus through them.
const w = this.canvasWidth, h = this.canvasHeight;
const size = Math.sqrt(w*h);
const jade = Color.withHex("31645c");
const paper = Color.withHex("d5dfc7");
const ops = [new ChangeBaseColorOperation(jade)];
let seed = 307;
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
for (let i = 0; i < 6; i++) {
    const center = new Vec2(w*random(), h*random());
    for (const r of [0.24, 0.20, 0.189, 0.172, 0.14, 0.136, 0.112, 0.08]) {
        const color = ops.length%2 ? paper : jade;
        ops.push(new InkDropOperation(center, size*r, color));
    }
}

// A few splashes will stretch into fine threads under the stylus.
const spray = [];
for (let i = 0; i < 65; i++) {
    const center = new Vec2(w*random(), h*random());
    spray.push({center, radius: size*(0.002 + 0.014*random()), color: i%2 ? jade : paper});
}
ops.push(new ScatterOperation(spray));

// Sweep across the bath, turning back through the wet folds.
ops.push(new WavyLineTine(new Vec2(0, 0), new Vec2(w, h*0.4), 1, 1));
ops.push(new WavyLineTine(new Vec2(w, 0), new Vec2(-w*0.2, h*1.15), 1, 1));
for (const [x,y,reverse] of [[0.22,0.27,true], [0.76,0.18,false],
    [0.54,0.55,true], [0.13,0.82,false], [0.86,0.83,false]]) {
    const center = new Vec2(w*x, h*y);
    ops.push(new Vortex(center, size*0.46, reverse));
    ops.push(new Vortex(center, size*0.26, reverse));
}
return ops;`;

const tulip = `\
// Ebru tulip. Draw in a 600-unit square centered in the window.
const w = this.canvasWidth, h = this.canvasHeight;
const scale = Math.min(w,h)/600;
const at = (x,y) => new Vec2(w/2+(x-300)*scale, h/2+(y-300)*scale);
const ops = [new ChangeBaseColorOperation(Color.withHex("122f40"))];
function drop(x,y,r,hex) {
    ops.push(new InkDropOperation(at(x,y), r*scale, Color.withHex(hex), false));
}
function pull(path, radius, sharpness = 2) {
    ops.push(new StylusStroke(path.map(([x,y]) => at(x,y)), radius*scale, 115, sharpness));
}

// A slender curved stem made of overlapping beads of green ink.
const stem = [];
for (let y=240; y<=520; y+=3) {
    const x = 299 - 11*Math.sin((y-260)/69);
    stem.push({center: at(x,y), radius: 6*scale, color: Color.withHex("74b570")});
}
ops.push(new ScatterOperation(stem));

// Bend two layered green drops into leaves.
for (const [x,y,side] of [[236,427,-1],[352,398,1]]) {
    drop(x,y,48,"178778");
    drop(x-side*6,y,38,"78b874");
    drop(x-side*15,y,30,"186950");
    drop(x-side*25,y,20,"c8d886");
    pull([[x,y+19],[x-side*16,y+55],[300,519]],55);
    pull([[x,y-22],[x+side*22,y-63],[x+side*75,y-95],[x+side*118,y-128],[x+side*136,y-159]],66,2);
}

// A cup of nested reds. Pull the outside petals first.
drop(313,197,85,"971e32");
drop(314,185,77,"ef4639");
drop(314,167,62,"ffb357");
drop(314,159,57,"b81d36");
drop(314,155,47,"fb6046");
drop(314,145,32,"da2235");
drop(314,129,24,"ffab51");
pull([[256,162],[232,120],[220,66]],62);
pull([[372,162],[400,129],[426,79]],62);
pull([[314,120],[318,95],[343,52]],62,3);
pull([[312,253],[303,279],[297,293]],32);
return ops;`;

// Library of starter scripts surfaced by the script editor's "Load example"
// button (see ExamplesDialog). The first entry doubles as the editor's
// default seed doc, kept under its own name below so that role stays
// explicit at the call site.
export const examples: ExampleScript[] = [
    {
        title: "Tutorial",
        preview: "tutorial",
        description: "Layered ink drops with arcs raked through them from both sides.",
        code: tutorialCode,
    },
    {
        title: "Tulip · Freehand stylus",
        preview: "tulip",
        description: "Pull nested drops into a scarlet tulip with pointed petals and curved leaves.",
        code: tulip,
    },
    {
        title: "Suminagashi · Floating ink",
        preview: "suminagashi",
        description: "Float fine rings of charcoal ink on warm paper and let them fold into a small eddy.",
        code: floatingInk,
    },
    {
        title: "Nonpareil · Ribbon comb",
        preview: "nonpareil",
        description: "Fold teal and scarlet bands back and forth, then pull a fine comb through them.",
        code: nonpareil,
    },
    {
        title: "French curl · Spiced stone",
        preview: "french-curl",
        description: "Twist a ground of scattered ochre and plum into rows of spirals.",
        code: frenchCurl,
    },
    {
        title: "Peacock fans",
        preview: "peacock",
        description: "Comb turquoise bands into plumes and finish the central eye with gold dots.",
        code: peacock,
    },
    {
        title: "Bouquet",
        preview: "bouquet",
        description: "Ripple the edges of staggered fans of madder red, gold and cobalt.",
        code: bouquet,
    },
    {
        title: "Stones / Agate",
        preview: "agate",
        description: "Build blue and sage stones between ochre veins, then spatter with cream.",
        code: agate,
    },
    {
        title: "Fancy / Fantasy",
        preview: "fantasy",
        description: "Trail a stylus through sea green and ivory to make loose, curling folds.",
        code: fantasy,
    },
    {
        title: "Concentric circles",
        preview: "circles",
        description: "Paint nested discs in slate and blue without pushing earlier ink outward.",
        code: concentricCirclesCode,
    },
];

export const tutorialProgram = tutorialCode;
