const $ = selector => document.querySelector(selector);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const lerp = (a, b, t) => a + (b - a) * t;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const swipe = still || matchMedia('(max-width: 760px), (hover: none)').matches;
const sections = [...document.querySelectorAll('section')];
// The file names under photo stand-ins are notes for Steven, so visitors to the public site don't see them.
const local = ['', 'localhost', '127.0.0.1'].includes(location.hostname);
document.documentElement.classList.toggle('live', !local);
document.documentElement.classList.toggle('still', still);
document.documentElement.classList.toggle('swipe', swipe);

/* ---------- Circuit traces behind the page: buses of parallel lines with 45 degree bends ---------- */

function drawTraces() {
  const W = innerWidth, H = innerHeight, PITCH = 16;
  let seed = 11, lines = '', vias = '';
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let bus = 0; bus < Math.max(4, W / 150); bus++) {
    const wires = 2 + Math.floor(random() * 4), turn = random() < .5 ? 1 : -1;
    const x0 = random() < .4 ? -10 : random() * W * .7, y0 = random() * H;
    const bend = x0 + 80 + random() * W * .3, drop = 60 + random() * 260, end = bend + drop + 60 + random() * W * .35;
    for (let k = 0; k < wires; k++) {
      const x = bend - k * PITCH * .414, y = y0 + turn * k * PITCH, stop = end + (k % 2 ? 26 : 0);
      lines += `M${x0} ${y}H${x}l${drop} ${turn * drop}H${stop}`;
      vias += `<circle cx="${stop + 4}" cy="${y + turn * drop}" r="4"/>`;
      if (x0 > 0) vias += `<circle cx="${x0 - 4}" cy="${y}" r="4"/>`;
    }
  }
  $('#traces').innerHTML = `<path d="${lines}"/>${vias}`;
  wires = lines.split(/(?=M)/);
}
let wires = [];
// Now and then a packet runs along one of the traces.
if (!still) setInterval(() => {
  if (document.hidden || !wires.length) return;
  const pulse = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  pulse.setAttribute('d', wires[Math.floor(Math.random() * wires.length)]);
  pulse.setAttribute('class', 'pulse');
  $('#traces').append(pulse);
  const length = pulse.getTotalLength();
  pulse.style.strokeDasharray = `46 ${length}`;
  pulse.animate({ strokeDashoffset: [46, -length] }, { duration: 600 + length * 1.5, easing: 'cubic-bezier(.4, 0, .5, 1)' }).finished.finally(() => pulse.remove());
}, 2400);

/* ---------- Hero: the cursor switches the connector on wherever it goes ---------- */

(() => {
  const hero = $('#top'), img = $('#hero-day'), canvas = $('#reveal'), button = $('#power');
  if (!hero) return;
  const nightSource = () => img.currentSrc.replace('hero-day', 'hero-night');
  let on = false, timer;
  // The page behind the canvas changes colour while the canvas covers it, so nobody sees the switch.
  const setTheme = () => { hero.dataset.theme = on ? 'night' : 'day'; document.body.classList.add('snap'); updateTheme(); requestAnimationFrame(() => document.body.classList.remove('snap')); };
  let toggled = () => { img.src = on ? nightSource() : img.dataset.day; setTheme(); }; // without WebGL the button swaps the picture
  button.addEventListener('click', () => {
    on = !on;
    button.textContent = on ? 'Power it off' : 'Power it on';
    toggled();
  });

  const VERTEX = 'attribute vec2 p; varying vec2 uv; void main() { uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }';
  // The trail: a small picture of where the cursor has been, fading a little every frame.
  const TRAIL = `precision highp float; varying vec2 uv; uniform sampler2D last; uniform vec2 from, to; uniform float aspect, fade, size;
    void main() {
      vec2 k = vec2(aspect, 1.), a = from * k, b = to * k, q = uv * k, ab = b - a;
      float d = distance(q, a + ab * clamp(dot(q - a, ab) / max(dot(ab, ab), 1e-6), 0., 1.));
      gl_FragColor = vec4(max(texture2D(last, uv).r - fade, size * smoothstep(.3, .0, d)));
    }`;
  const SCENE = `precision highp float; varying vec2 uv; uniform sampler2D trail, day, night, words; uniform vec4 box; uniform float aspect, time, power;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    vec4 pick(sampler2D t, vec2 q) { vec2 s = step(0., q) * step(q, vec2(1.)); return texture2D(t, q) * s.x * s.y; }
    void main() {
      vec2 q = uv * vec2(aspect, 1.);
      float n = noise(q * 3.2 + time * .35) * .65 + noise(q * 7. - time * .5) * .35;
      float grow = power * (aspect + 1.2) - distance(q, vec2(aspect * .64, .5)) + (n - .5) * .25;
      float m = max(texture2D(trail, uv + (n - .5) * .1).r + (n - .5) * .42 * step(.004, texture2D(trail, uv).r), smoothstep(0., .3, grow) * step(.001, power));
      float lit = smoothstep(.25, .262, m), rim = smoothstep(.225, .235, m) - lit;
      vec2 at = (uv - box.xy) / box.zw;
      vec4 a = pick(day, at), b = pick(night, at);
      vec3 dark = mix(vec3(.043, .051, .059), vec3(.93, .945, .94), texture2D(words, uv).a);
      vec4 powered = vec4(b.rgb + dark * (1. - b.a), 1.);
      gl_FragColor = mix(mix(a, powered, lit), vec4(1., .294, .039, 1.), rim);
    }`;

  function start(day, night) {
    const gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'low-power' });
    if (!gl) return;
    const program = source => {
      const it = gl.createProgram();
      [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, source]].forEach(([type, code]) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, code); gl.compileShader(shader); gl.attachShader(it, shader);
      });
      gl.linkProgram(it);
      if (!gl.getProgramParameter(it, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(it));
      const cache = {};
      return { it, at: name => cache[name] ??= gl.getUniformLocation(it, name) };
    };
    const texture = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    };
    const load = (t, source) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); };
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const trail = program(TRAIL), scene = program(SCENE);
    const pictures = { day: texture(), night: texture(), words: texture() };
    load(pictures.day, day); load(pictures.night, night); // throws when the page is opened as a file, which keeps the plain picture
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    for (const p of [trail, scene]) { gl.bindAttribLocation(p.it, 0, 'p'); gl.linkProgram(p.it); }
    let trails, box, w, h, power = 0, running = false, until = 0, before = 0;
    let to = [-1, -1], from = to, demo = 0, lean = [0, 0];

    function size() {
      const r = hero.getBoundingClientRect(), i = img.getBoundingClientRect(), dpr = Math.min(devicePixelRatio, 1.5);
      w = canvas.width = Math.round(r.width * dpr); h = canvas.height = Math.round(r.height * dpr);
      box = [(i.left - r.left) / r.width, 1 - (i.bottom - r.top) / r.height, i.width / r.width, i.height / r.height];
      trails = [0, 1].map(() => {
        const t = texture(), f = gl.createFramebuffer();
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 160, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        return { t, f };
      });
      // The name again, in white, so it shows through where the lights are out.
      const words = new OffscreenCanvas(w, h), c = words.getContext('2d');
      c.scale(dpr, dpr);
      c.fillStyle = '#fff';
      for (const span of document.querySelectorAll('#name span')) {
        const s = getComputedStyle(span), b = span.getBoundingClientRect(), text = span.textContent.toUpperCase();
        c.font = `${s.fontSize} "Special Gothic Expanded One"`;
        c.letterSpacing = s.letterSpacing;
        const m = c.measureText(text);
        c.fillText(text, b.left - r.left, b.top - r.top + b.height / 2 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
      }
      load(pictures.words, words);
      wake(60);
    }

    function draw(now) {
      const step = Math.min(50, now - before || 16);
      before = now;
      if (demo) { // one pass along the connector on load shows what the cursor does
        const t = (now - demo) / 1500;
        if (t >= 1) demo = 0;
        else if (t >= 0) { const e = t * t * (3 - 2 * t); move(box[0] + box[2] * lerp(.4, .97, e), box[1] + box[3] * (.56 - .12 * e + .07 * Math.sin(t * 7))); }
      }
      power = clamp(power + (on ? 1 : -1) * step / (still ? 1 : 900));
      const [a, b] = trails;
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.f);
      gl.viewport(0, 0, 256, 160);
      gl.useProgram(trail.it);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a.t);
      gl.uniform1i(trail.at('last'), 0);
      gl.uniform2fv(trail.at('from'), from); gl.uniform2fv(trail.at('to'), to);
      gl.uniform1f(trail.at('aspect'), w / h);
      gl.uniform1f(trail.at('fade'), step / 1500);
      gl.uniform1f(trail.at('size'), to[0] < 0 || now - moved > 90 ? 0 : 1);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      from = to;
      trails.reverse();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      gl.useProgram(scene.it);
      [['trail', b.t], ['day', pictures.day], ['night', pictures.night], ['words', pictures.words]].forEach(([name, t], i) => {
        gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(scene.at(name), i);
      });
      // The connector drifts a little toward the cursor, so it sits in front of the name.
      // Never so far that the cut end of the cable shows at the left edge.
      if (to[0] >= 0 && !still) lean = lean.map((v, i) => lerp(v, on ? 0 : (to[i] - .5) * [.022, .03][i], 1 - Math.exp(-step / 180)));
      gl.uniform4fv(scene.at('box'), [Math.min(Math.max(0, box[0]), box[0] + lean[0]), box[1] + lean[1], box[2], box[3]]);
      gl.uniform1f(scene.at('aspect'), w / h);
      gl.uniform1f(scene.at('time'), now / 1000 % 1000);
      gl.uniform1f(scene.at('power'), power * power * (3 - 2 * power));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      running = now < until;
      if (running) requestAnimationFrame(draw);
    }
    // Frames run only while something is changing.
    function wake(ms) {
      until = performance.now() + ms;
      if (!running) { running = true; before = 0; requestAnimationFrame(draw); }
    }
    let moved = 0;
    function move(x, y) {
      if (performance.now() - moved > 200) from = [x, y];
      to = [x, y];
      moved = performance.now();
      until = Math.max(until, moved + 1800);
    }
    hero.addEventListener('pointermove', e => {
      if (on || still) return;
      const r = hero.getBoundingClientRect();
      demo = 0;
      move((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height);
      wake(1800);
    }, { passive: true });
    toggled = () => { wake(1100); clearTimeout(timer); if (on && !still) timer = setTimeout(setTheme, 950); else setTheme(); };
    size();
    addEventListener('resize', size);
    draw(performance.now());
    img.style.opacity = 0; // the canvas draws it from here on
    if (!still) { demo = performance.now() + 150; wake(4000); }
  }

  if (!still) img.classList.add('wait');
  Promise.all([img.decode(), document.fonts.load('100px "Special Gothic Expanded One"').catch(() => {})]).then(async () => {
    img.dataset.day = img.currentSrc;
    if (!still) img.classList.replace('wait', 'enter');
    const night = new Image();
    night.src = nightSource();
    // The canvas copies where everything sits, so it waits until the entrance has finished.
    await Promise.all([night.decode(), ...hero.getAnimations({ subtree: true }).map(a => a.finished.catch(() => {}))]);
    img.classList.remove('enter');
    if (on) button.click();
    start(img, night);
  }).catch(() => { canvas.hidden = true; img.classList.remove('wait'); });
})();

/* ---------- The plug-in sequence: 48 rendered frames, picked by scroll position ---------- */

const plug = (() => {
  const COUNT = 48, section = $('#compete'), canvas = $('#plug'), ctx = canvas?.getContext('2d');
  if (!section) return;
  const steps = [...section.querySelectorAll('.step')];
  const RANGES = [[-1, .26], [.35, .62], [.74, 2]]; // when each caption shows
  const frames = [];
  let want = still ? COUNT - 1 : 0, shown = -1;

  function load() {
    // Every eighth frame first, then the gaps, so a fast scroll always has something close to show.
    // Phones have less memory, so they get half the frames.
    const order = [...Array(COUNT).keys()].filter(i => innerWidth > 760 || i % 2 === 0 || i === COUNT - 1).sort((a, b) => (a % 8 ? a % 4 ? a % 2 ? 3 : 2 : 1 : 0) - (b % 8 ? b % 4 ? b % 2 ? 3 : 2 : 1 : 0));
    if (still) order.splice(0, Infinity, COUNT - 1);
    const next = () => {
      const i = order.shift();
      if (i === undefined) return;
      const image = new Image();
      image.onload = () => { frames[i] = image; draw(); next(); };
      image.onerror = next;
      image.src = `images/render/plug/${String(i).padStart(2, '0')}.webp`;
    };
    for (let n = 0; n < 4; n++) next(); // four at a time, so the rest of the page can still load
  }
  function draw(force) {
    let best = -1;
    frames.forEach((f, i) => { if (best < 0 || Math.abs(i - want) < Math.abs(best - want)) best = i; });
    if (best < 0 || (best === shown && !force)) return;
    shown = best;
    const f = frames[best], scale = Math.max(canvas.width / f.width, canvas.height / f.height);
    const w = f.width * scale, h = f.height * scale;
    // On narrow screens the crop follows the plug, which moves from 43% to 64% of the way across.
    const plugX = lerp(.43, .64, clamp(best / 40)), x = clamp(canvas.width / 2 - plugX * w, canvas.width - w, 0);
    ctx.drawImage(f, x, (canvas.height - h) / 2, w, h);
  }
  new IntersectionObserver(([entry], observer) => {
    if (entry.isIntersecting) { load(); observer.disconnect(); }
  }, { rootMargin: '150% 0px' }).observe(section);
  return {
    resize() {
      canvas.width = Math.min(1600, canvas.clientWidth * Math.min(devicePixelRatio, 1.25));
      canvas.height = canvas.width * canvas.clientHeight / canvas.clientWidth;
      draw(true);
    },
    update() {
      if (still) return;
      const p = (scrollY - section.offsetTop) / (section.offsetHeight - innerHeight);
      if (p < -.4 || p > 1.4) return;
      want = Math.round(clamp(p / .92) * (COUNT - 1));
      draw();
      steps.forEach((s, i) => s.style.setProperty('--o', clamp(1 + Math.min(p - RANGES[i][0], RANGES[i][1] - p) / .035)));
    },
  };
})();

/* ---------- Wins: each connector rolls as it passes, or follows the cursor ---------- */

const spins = (() => {
  const all = still ? [] : [...document.querySelectorAll('.spin')].map(node => ({ node, card: node.parentElement, held: false, view: 5 }));
  const show = (s, view) => { if (view !== s.view) { s.view = view; s.node.style.setProperty('--view', view); } };
  for (const s of all) {
    const sheet = `images/render/spin-${s.node.dataset.finish}.webp`;
    new IntersectionObserver(([entry], observer) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const picture = new Image();
      picture.onload = () => { s.node.style.setProperty('--sheet', `url("${sheet}")`); s.node.classList.add('ready'); };
      picture.src = sheet;
    }, { rootMargin: '60% 0px' }).observe(s.node);
    s.card.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const box = s.card.getBoundingClientRect();
      s.held = true;
      show(s, Math.round(clamp((e.clientX - box.left) / box.width) * 10));
    });
    s.card.addEventListener('pointerleave', () => { s.held = false; });
  }
  return {
    update() {
      for (const s of all) {
        if (s.held) continue;
        const box = s.node.getBoundingClientRect();
        if (box.bottom > 0 && box.top < innerHeight) show(s, Math.round(clamp(1 - (box.top + box.height / 2) / innerHeight) * 10));
      }
    },
  };
})();

/* ---------- Photos: Steven's own replace the 3D stand-ins as soon as the files exist ---------- */

for (const img of document.querySelectorAll('[data-photo]')) {
  const photo = new Image(), caption = img.parentElement.querySelector('figcaption');
  const note = el('code', { textContent: `Stand-in for images/${img.dataset.photo}` });
  photo.onload = () => { note.remove(); img.src = photo.src; img.alt = caption.textContent; };
  photo.src = `images/${img.dataset.photo}`;
  caption.append(note);
}

const reel = (() => {
  const section = $('#photos'), track = $('#reel'), stage = section?.firstElementChild;
  if (!section) return;
  let run = 0;
  if (swipe) { stage.tabIndex = 0; stage.setAttribute('role', 'group'); stage.ariaLabel = 'Photos, scroll sideways'; }
  return {
    resize() {
      if (swipe) return;
      run = Math.max(0, track.scrollWidth - innerWidth);
      section.style.height = `${run + stage.offsetHeight}px`;
    },
    update() { if (!swipe) track.style.transform = `translate3d(${-clamp((scrollY - section.offsetTop) / run) * run}px, 0, 0)`; },
  };
})();

/* ---------- Caesar cipher that decrypts as you scroll ---------- */

const cipher = (() => {
  const box = $('#cipher'), key = $('#cipher-key');
  if (still || !box) return;
  const text = box.textContent;
  const words = text.split(' ').map(word => el('i', { textContent: word }));
  const visual = el('span', { ariaHidden: 'true' });
  words.forEach((w, i) => visual.append(w, i < words.length - 1 ? ' ' : ''));
  box.replaceChildren(el('span', { className: 'sr', textContent: text }), visual);
  const plain = words.map(w => w.textContent);
  let shift = 0;

  const show = s => {
    shift = s;
    words.forEach((w, i) => { w.style.transform = ''; w.textContent = caesar(plain[i], s); });
    // Encrypted words can be wider than the real ones, so squeeze them to fit.
    const squeeze = words.map(w => Math.min(1, w.offsetWidth / w.scrollWidth));
    words.forEach((w, i) => { if (squeeze[i] < 1) w.style.transform = `scaleX(${squeeze[i]})`; });
    key.textContent = s ? `Caesar cipher, shift ${s}. Keep scrolling to decrypt it.` : 'Decrypted.';
  };
  return {
    // Lock each word to its decrypted width so lines never rewrap mid-scroll.
    measure() {
      const now = shift;
      words.forEach(w => { w.style.width = ''; });
      show(0);
      const size = parseFloat(getComputedStyle(box).fontSize);
      const widths = words.map(w => w.getBoundingClientRect().width / size);
      words.forEach((w, i) => { w.style.width = `${widths[i]}em`; });
      show(now);
    },
    update() {
      const r = box.getBoundingClientRect();
      const middle = r.top + r.height / 2;
      const s = Math.round(13 * clamp((middle - innerHeight * .5) / (innerHeight * .45)));
      if (s !== shift) show(s);
    },
  };
})();

/* ---------- The page takes the colours of the section in the middle of the screen ---------- */

function updateTheme() {
  const middle = scrollY + innerHeight / 2;
  const { theme } = (sections.findLast(s => s.offsetTop <= middle && s.offsetHeight) ?? sections[0]).dataset;
  if (theme === document.body.dataset.theme) return;
  document.body.dataset.theme = theme;
  $('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue(`--${theme}`);
}

/* ---------- Hops: every page is a stop on the traceroute menu ---------- */

const here = pageAt(location.pathname);
// When this visit began, and how long it took to reach each page. Only this browser tab keeps it.
const visit = (() => {
  let saved;
  try { saved = JSON.parse(sessionStorage.getItem('visit')); } catch { /* storage is blocked, so count this page only */ }
  const now = saved?.hops ? saved : { start: performance.timeOrigin, hops: {} };
  if (here >= 0) now.hops[PAGES[here].id] ??= Math.max(1, Math.round(Date.now() - now.start));
  try { sessionStorage.setItem('visit', JSON.stringify(now)); } catch { /* same */ }
  return now;
})();
const reached = page => visit.hops[page.id];

const dialogHead = (id, text) => el('div', { className: 'dialog-head' },
  el('h2', { id, textContent: text }),
  el('form', { method: 'dialog' }, el('button', { className: 'btn', textContent: 'Close' })));

const trace = el('dialog', { id: 'trace', className: 'trace' },
  dialogHead('trace-title', 'Tracing the route to Steven'),
  el('ol', {}, ...PAGES.map((page, i) => {
    const link = el('a', { href: `${page.id}.html` },
      el('span', { textContent: i + 1 }),
      el('b', { textContent: page.name }),
      el('span', { textContent: reached(page) ? `${reached(page).toLocaleString('en-US')} ms` : '* * *' }));
    if (i === here) link.setAttribute('aria-current', 'page');
    return el('li', {}, link);
  })),
  el('p', { textContent: 'Times are how long you took to reach each page. Stars mean no reply yet.' }));
trace.setAttribute('aria-labelledby', 'trace-title');
document.body.append(trace);
$('#open-trace').addEventListener('click', () => trace.showModal());

const consoleOut = el('div', { id: 'console-out', className: 'console-out', role: 'log', tabIndex: 0, ariaLabel: 'Console output' });
const consoleIn = el('input', { id: 'console-in', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, enterKeyHint: 'send' });
const consoleForm = el('form', { className: 'console-form' }, el('label', { htmlFor: 'console-in', textContent: 'steven#' }), consoleIn);
const consoleDialog = el('dialog', { id: 'console', className: 'console' }, dialogHead('console-title', 'Console'), consoleOut, consoleForm);
consoleDialog.setAttribute('aria-labelledby', 'console-title');
document.body.append(consoleDialog);

for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', e => { // clicks on the dimmed page close it, clicks on the dialog's own margin don't
    const box = dialog.getBoundingClientRect();
    const outside = e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom;
    if (e.target === dialog && outside) dialog.close();
  });
}

/* ---------- Family: the lights come on when you arrive ---------- */

(() => {
  const home = $('#family'), button = $('#lights');
  if (!home) return;
  const set = on => { home.classList.toggle('unlit', !on); button.textContent = on ? 'Turn the lights off' : 'Turn the lights on'; };
  button.addEventListener('click', () => set(home.classList.contains('unlit')));
  if (still) return;
  set(false);
  Promise.allSettled([...home.querySelectorAll('img')].map(img => img.decode())).then(() => setTimeout(set, 900, true));
})();

/* ---------- Piano ---------- */

(() => {
  if (!$('#piano')) return;
  let audio;
  const names = ['C', 'C sharp', 'D', 'D sharp', 'E', 'F', 'F sharp', 'G', 'G sharp', 'A', 'A sharp', 'B'];
  function play(step, key) {
    audio ??= new AudioContext();
    audio.resume();
    const now = audio.currentTime, gain = audio.createGain();
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(.3, now + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, now + 1.4);
    gain.connect(audio.destination);
    [[1, 'triangle', 1], [2, 'sine', .35]].forEach(([multiple, type, level]) => {
      const tone = audio.createOscillator(), mix = audio.createGain();
      tone.type = type;
      tone.frequency.value = 261.63 * 2 ** (step / 12) * multiple;
      mix.gain.value = level;
      tone.connect(mix).connect(gain);
      tone.start(now);
      tone.stop(now + 1.5);
    });
    key.classList.add('on');
    setTimeout(() => key.classList.remove('on'), 180);
  }
  let whites = 0;
  for (let step = 0; step <= 24; step++) {
    const name = names[step % 12], black = name.includes('sharp');
    const key = el('button', { type: 'button', className: black ? 'black' : 'white', ariaLabel: step === 24 ? 'Top C' : `${name}${step > 11 ? ', high' : ''}` });
    if (step > 12) key.classList.add('far'); // the second octave, hidden on phones
    if (black) key.style.left = `calc(${whites} * 100% / var(--keys))`; else whites++;
    key.addEventListener('pointerdown', () => play(step, key));
    key.addEventListener('pointerenter', e => { if (e.buttons === 1) play(step, key); }); // drag to run along the keys
    key.addEventListener('click', e => { if (e.detail === 0) play(step, key); }); // keyboard and screen readers
    $('#piano').append(key);
  }
})();

/* ---------- Cisco-style console ---------- */

(() => {
  const dialog = consoleDialog, out = consoleOut, input = consoleIn;
  const history = [];
  let recall = 0;
  const print = (text, tag = 'span') => {
    out.append(el(tag, { textContent: `${text}\n` }));
    out.scrollTop = out.scrollHeight;
  };
  const table = rows => rows.map(([a, b]) => a.padEnd(21) + b).join('\n');

  const run = {
    'show version': () => `Steven Liang, high school junior, Troy High School, California
Role: Cisco specialist on Runtime Terror, NJROTC Cyber Commander
Certified: CCNA
Next upgrade: CCNP`,
    'show running-config': () => `hostname steven
!
interface CyberPatriot
 description Cisco specialist, Runtime Terror
!
interface SpaceSettlement
 description Networks and satellites for Ad Astra
!
interface SpaceApps
 description Radar for The Breathing Ground
!
interface Cyber4Youth
 description In progress
!
interface Piano
!
interface Tennis
!
interface Family
 description Home network
!
end`,
    'show inventory': () => table([
      ['CyberPatriot 17', 'Cisco national champions, Open Division'],
      ['CyberPatriot 18', 'Cisco national champions, All Service Division'],
      ['CyberPatriot 18', 'National runners-up, All Service Division'],
      ['NSS', 'First place, tied, 10th grade large group'],
      ['Cisco', 'CCNA'],
      ['CyberPatriot 15, 16', 'Top 20, Middle School Division'],
    ]),
    'show ip route': () => `${PAGES.map(p => `C    ${p.name.toLowerCase().padEnd(10)}is directly connected`).join('\n')}\n\nType ssh and a name to go there, like: ssh space`,
    ping: ([host = 'steven']) => `Sending 5 echos to ${host}:\n!!!!!\nSuccess rate is 100 percent (5/5)`,
    traceroute: () => PAGES.map((p, i) => `${String(i + 1).padStart(2)}  ${p.name.toLowerCase().padEnd(10)}${reached(p) ? `${reached(p)} ms` : '* * *'}`).join('\n'),
    ssh: ([to = '']) => {
      const page = PAGES.find(p => p.name.toLowerCase() === to.toLowerCase());
      if (!page) return `% Unknown host${to ? ` "${to}"` : ''}. Try show ip route for the list.`;
      location.href = `${page.id}.html`;
      return `Connecting to ${to}...`;
    },
    clear: () => { out.replaceChildren(); },
    exit: () => { dialog.close(); },
  };

  consoleForm.addEventListener('submit', e => {
    e.preventDefault();
    const line = input.value;
    input.value = '';
    if (line.trim()) recall = history.push(line);
    print(`steven#${line}`, 'b');
    const result = parseCommand(line);
    if (result.help) print(result.help.join('\n') || '% Unrecognized command');
    else if (result.error === 'ambiguous') print(`% Ambiguous command:  "${line.trim()}"`);
    else if (result.error === 'incomplete') print('% Incomplete command. Add ? to see what comes next.');
    else if (result.error) print('% Invalid input. Type ? to see the commands.');
    else if (result.command) {
      const text = run[result.command](result.args);
      if (text) print(text);
    }
  });
  input.addEventListener('keydown', e => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    recall = clamp(recall + (e.key === 'ArrowUp' ? -1 : 1), 0, history.length);
    input.value = history[recall] ?? '';
  });
  print('This works like a Cisco device. Type ? for the commands.\nShort forms work too: try sh ver, or sh inv.');
  for (const button of document.querySelectorAll('#open-console, #open-console-2')) {
    button.addEventListener('click', () => { dialog.showModal(); input.focus(); });
  }
})();

/* ---------- Skills: slide along the row of devices ---------- */

const route = (() => {
  const section = $('#route'), picture = $('#route-picture');
  if (!section) return;
  const steps = [...section.querySelectorAll('.step')];
  const RANGES = [[-1, .13], [.18, .33], [.42, .53], [.61, .72], [.8, 2]]; // when each caption shows
  const STOPS = [[0, .122], [.33, .122], [.42, .379], [.53, .379], [.61, .625], [.72, .625], [.8, .872], [1, .872]]; // scroll position, then the part of the picture to centre
  let room = 0, wide = 0;
  return {
    resize() { wide = picture.offsetWidth; room = innerWidth - wide; },
    update() {
      if (still) return;
      const p = clamp((scrollY - section.offsetTop) / (section.offsetHeight - innerHeight));
      const i = Math.max(1, STOPS.findIndex(([at]) => at >= p)), [from, a] = STOPS[i - 1], [to, b] = STOPS[i];
      const t = (p - from) / (to - from), centre = lerp(a, b, t * t * (3 - 2 * t));
      const x = clamp(innerWidth * (innerWidth > innerHeight ? .64 : .5) - centre * wide, room, 0); // never shows the picture's own edge
      picture.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
      steps.forEach((s, n) => s.style.setProperty('--o', clamp(1 + Math.min(p - RANGES[n][0], RANGES[n][1] - p) / .035)));
    },
  };
})();

/* ---------- Tennis: a ping pong table beside a full court, both drawn from their real sizes in metres ---------- */

const court = (() => {
  const section = $('#court'), canvas = $('#court-view'), ctx = canvas?.getContext('2d');
  if (!section) return;
  const steps = [...section.querySelectorAll('.step')];
  const RANGES = [[-1, .2], [.38, .64], [.78, 2]]; // when each caption shows
  const NIGHT = '#0b0d0f', LINE = '#fff', TABLE = { x: -3, y: 8.6, z: .76, a: 1.37, b: .7625 };
  // Camera: scroll position, what it looks at, then its distance, compass angle and height angle.
  const WIDE = [[0, [-3, 8.6, .6], 5.2, 62, 24], [.16, [-3, 8.6, .6], 5.6, 56, 25], [.5, [.6, 1.2, 0], 34, 66, 37], [1, [0, .2, 0], 32, 98, 44]];
  const TALL = [[0, [-3, 8.6, .4], 7, 60, 26], [.16, [-3, 8.6, .4], 7.4, 54, 27], [.5, [-.6, 1.4, 0], 40, 22, 42], [1, [0, .6, 0], 41, 8, 50]];
  let W = 1, H = 1, eye, right, up, ahead, focal, midX, midY, shown = -1;

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function aim([x, y, z], far, around, height) {
    const a = around * Math.PI / 180, e = height * Math.PI / 180;
    ahead = [-Math.cos(e) * Math.cos(a), -Math.cos(e) * Math.sin(a), -Math.sin(e)];
    eye = [x - ahead[0] * far, y - ahead[1] * far, z - ahead[2] * far];
    right = [-Math.sin(a), Math.cos(a), 0];
    up = [-Math.sin(e) * Math.cos(a), -Math.sin(e) * Math.sin(a), Math.cos(e)];
  }
  // Fills a flat shape given by points in the world, cutting off whatever is behind the camera.
  function shape(points, fill, stroke) {
    const NEAR = .15, seen = [];
    const view = points.map(p => { const v = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]]; return [dot(v, right), dot(v, up), dot(v, ahead)]; });
    view.forEach((b, i) => {
      const a = view.at(i - 1), t = (NEAR - a[2]) / (b[2] - a[2]);
      if (a[2] > NEAR !== b[2] > NEAR) seen.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), NEAR]);
      if (b[2] > NEAR) seen.push(b);
    });
    if (seen.length < 2) return;
    ctx.beginPath();
    for (const [x, y, z] of seen) ctx.lineTo(midX + focal * x / z, midY - focal * y / z);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  const flat = (x0, y0, x1, y1, z, fill) => shape([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], fill);
  const wall = (x, y0, z0, y1, z1, fill, stroke) => shape([[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]], fill, stroke);
  function ball([x, y, z], size, fill, ground) {
    const v = [x - eye[0], y - eye[1], z - eye[2]], far = dot(v, ahead);
    if (far < .15) return;
    const shade = size * 1.1;
    shape([...Array(10).keys()].map(i => [x + Math.cos(i * .628) * shade, y + Math.sin(i * .628) * shade, ground]), '#0b0d0f59');
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(midX + focal * dot(v, right) / far, midY - focal * dot(v, up) / far, focal * size / far, 0, 7);
    ctx.fill();
  }

  // Footprints: a few beside the table, then all over my half of the court.
  const smooth = (points, gap) => {
    const out = [];
    let left = 0, last;
    for (let i = 0; i < points.length - 1; i++) {
      const [a, b, c, d] = [points[i - 1] ?? points[i], points[i], points[i + 1], points[i + 2] ?? points[i + 1]];
      for (let t = 0; t < 1; t += .01) {
        const at = k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
        const p = [at(0), at(1)];
        if (last) {
          left -= Math.hypot(p[0] - last[0], p[1] - last[1]);
          if (left <= 0) { out.push([...p, Math.atan2(p[1] - last[1], p[0] - last[0])]); left += gap; }
        }
        last = p;
      }
    }
    return out;
  };
  const few = smooth([[-4.75, 8.3], [-4.85, 9.1], [-4.7, 8.2], [-4.9, 8.9]], .42);
  const many = smooth([[-4.9, 7.6], [-8, 5.6], [-12.1, 1], [-12.5, -3.4], [-12, 3.6], [-9, 2.2], [-3.2, -2.6], [-2, -3.6], [-6, -1.4], [-12.4, -2.4], [-12.6, 3.8], [-11.6, -4], [-7, -3], [-1.8, 2.8], [-5, 3.2], [-12.2, .4]], .62);
  const print = ([x, y, a], i) => {
    const s = Math.sin(a), c = Math.cos(a), side = i % 2 ? .13 : -.13;
    const at = (u, v) => [x + c * u - s * (v + side), y + s * u + c * (v + side), 0];
    shape([at(-.15, -.035), at(-.1, -.05), at(.1, -.06), at(.16, 0), at(.1, .06), at(-.1, .05), at(-.15, .035)], '#7d1d00cc');
  };

  const bounce = (t, high) => t < .78 ? high * 4 * (t / .78 + .22) * (1 - t / .78) / 1.5 : high * .55 * Math.sin((t - .78) / .22 * Math.PI / 2);
  function drawTable() {
    const { x, y, z, a, b } = TABLE, x0 = x - a, x1 = x + a, y0 = y - b, y1 = y + b, w = .02;
    flat(x0 + .1, y0 - .12, x1 + .1, y1 - .12, 0, '#0b0d0f40');
    for (const [u, v] of [[x0 + .25, y0 + .15], [x1 - .3, y0 + .15], [x0 + .25, y1 - .2], [x1 - .3, y1 - .2]]) {
      shape([[u, v, 0], [u + .05, v, 0], [u + .05, v, z], [u, v, z]], '#2a2f32');
      shape([[u, v, 0], [u, v + .05, 0], [u, v + .05, z], [u, v, z]], '#1b1f22');
    }
    shape([[x0, y1, z], [x1, y1, z], [x1, y1, z - .05], [x0, y1, z - .05]], '#2a2f32');
    shape([[x1, y0, z], [x1, y1, z], [x1, y1, z - .05], [x1, y0, z - .05]], '#1b1f22');
    shape([[x0, y0, z], [x0, y1, z], [x0, y1, z - .05], [x0, y0, z - .05]], '#1b1f22');
    flat(x0, y0, x1, y1, z, NIGHT);
    flat(x0, y0, x1, y0 + w, z, LINE); flat(x0, y1 - w, x1, y1, z, LINE);
    flat(x0, y0, x0 + w, y1, z, LINE); flat(x1 - w, y0, x1, y1, z, LINE);
    flat(x0, y - .004, x1, y + .004, z, LINE);
    wall(x, y0 - .15, z, y1 + .15, z + .1525, '#ffffff2e');
    wall(x, y0 - .15, z + .137, y1 + .15, z + .1525, LINE);
  }
  function drawNet() {
    ctx.lineWidth = Math.max(.5, W / 2600);
    const top = y => .914 + (Math.abs(y) / 6.4) ** 2 * .156;
    for (let y = -6.4; y < 6.39; y += .4) shape([[0, y, 0], [0, y + .4, 0], [0, y + .4, top(y + .4)], [0, y, top(y)]], '#0b0d0f4d', '#0b0d0f73');
    for (let y = -6.4; y < 6.39; y += .4) shape([[0, y, top(y) - .07], [0, y + .4, top(y + .4) - .07], [0, y + .4, top(y + .4)], [0, y, top(y)]], LINE);
    for (const y of [-6.45, 6.4]) wall(0, y, 0, y + .07, 1.12, NIGHT);
  }
  function drawCourt(p) {
    flat(-18.3, -9.15, 18.3, 10.6, 0, '#f24305');
    // The lines are painted on while the camera pulls back.
    const grow = clamp((p - .18) / .26), e = 1 - (1 - grow) ** 3, w = .09;
    if (!e) return;
    const long = (y, x0, x1) => flat(x0, y - w / 2, lerp(x0, x1, e), y + w / 2, 0, LINE);
    const wide = (x, y0, y1, t = w) => flat(x - t / 2, y1, x + t / 2, lerp(y1, y0, e), 0, LINE);
    for (const y of [-5.485, -4.115, 4.115, 5.485]) long(y, -11.885, 11.885);
    wide(-11.885, -5.485, 5.485, .16); wide(11.885, -5.485, 5.485, .16);
    wide(-6.4, -4.115, 4.115); wide(6.4, -4.115, 4.115);
    long(0, -6.4, 6.4);
  }

  function draw(p) {
    const keys = W > H ? WIDE : TALL, i = Math.max(1, keys.findIndex(k => k[0] >= p)), a = keys[i - 1], b = keys[i];
    const raw = clamp((p - a[0]) / (b[0] - a[0])), t = i === 3 ? 1 - (1 - raw) ** 2 : raw * raw * (3 - 2 * raw);
    aim(a[1].map((v, k) => lerp(v, b[1][k], t)), Math.exp(lerp(Math.log(a[2]), Math.log(b[2]), t)), lerp(a[3], b[3], t), lerp(a[4], b[4], t));
    ctx.fillStyle = '#ff4b0a';
    ctx.fillRect(0, 0, W, H);
    drawCourt(p);
    few.slice(0, Math.ceil(clamp(p / .16) * few.length)).forEach(print);
    many.slice(0, Math.floor(clamp((p - .3) / .62) * many.length)).forEach(print);
    const onTable = clamp((.24 - p) / .03), rally = p * 26, s = Math.floor(rally), u = rally - s, way = s % 2 ? 1 : -1;
    drawNet();
    const spot = n => Math.sin(n * 2.4) * .45;
    drawTable();
    if (onTable) ball([TABLE.x + way * lerp(-1.3, 1.3, u), TABLE.y + lerp(spot(s), spot(s + 1), u), TABLE.z + .03 + bounce(u, .22)], .032 * onTable, '#fff', TABLE.z);
    const play = clamp((p - .42) / .05), r2 = p * 13, s2 = Math.floor(r2), u2 = r2 - s2, way2 = s2 % 2 ? 1 : -1;
    if (play) ball([way2 * lerp(-11, 11, u2), lerp(spot(s2), spot(s2 + 1), u2) * 7, .1 + bounce(u2, 2.4)], .17 * play, '#e6ff3f', 0);
  }
  const place = () => still ? .97 : clamp((scrollY - section.offsetTop) / (section.offsetHeight - innerHeight));
  return {
    resize() {
      const k = Math.min(devicePixelRatio, 1.5);
      W = canvas.width = Math.round(canvas.clientWidth * k); H = canvas.height = Math.round(canvas.clientHeight * k);
      focal = W > H ? Math.min(W * .74, H * 1.35) : W * 1.35; midX = W * (W > H ? .64 : .5); midY = H * (W > H ? .45 : .34);
      shown = -1;
    },
    update() {
      const p = place();
      if (p !== shown) draw(shown = p);
      if (!still) steps.forEach((s, n) => s.style.setProperty('--o', clamp(1 + Math.min(p - RANGES[n][0], RANGES[n][1] - p) / .035)));
    },
  };
})();

/* ---------- Tennis: hover over a player and the portrait flows apart into a looping clip ---------- */

// Scrolling can slide a player under a resting mouse, and browsers report that as a hover. Only a mouse that moves by itself counts.
/* The match video comes from YouTube only after a press. Opening the link in a new tab still works. */
$('#play-match')?.addEventListener('click', e => {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  const video = document.createElement('iframe');
  video.src = 'https://www.youtube-nocookie.com/embed/2WZ7nM-sgF4?start=17&autoplay=1';
  video.title = 'Davis Cup Final 2026, deciding doubles, highlights';
  video.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
  video.referrerPolicy = 'strict-origin-when-cross-origin';
  e.target.closest('.board').replaceChildren(video);
  video.focus();
});

const mouse = { x: NaN, y: NaN, moved: false, scrolled: -1e4 };
addEventListener('scroll', () => { mouse.scrolled = performance.now(); }, { passive: true });
addEventListener('pointermove', e => {
  mouse.moved = Math.abs(e.screenX - mouse.x) + Math.abs(e.screenY - mouse.y) > 0 && performance.now() - mouse.scrolled > 150;
  mouse.x = e.screenX; mouse.y = e.screenY;
}, { capture: true, passive: true });

for (const button of document.querySelectorAll('.watch')) {
  const player = button.closest('li'), photo = button.querySelector('img'), { from = 0, until } = button.dataset;
  let clip, canvas, ctx, cells, on = false, p = 0, last = 0, timer;

  // Cut the portrait, as cropped on the page, into small squares. Each one gets a moment to leave and a current to follow.
  function cut() {
    const dpr = Math.min(devicePixelRatio, 1.5), w = photo.clientWidth, h = photo.clientHeight, pad = Math.round(w * .3);
    const size = Math.max(4, Math.round(w * dpr / 46)), W = Math.round(w * dpr), H = Math.round(h * dpr), scale = Math.max(W / photo.naturalWidth, H / photo.naturalHeight);
    const flat = el('canvas', { width: W, height: H }), pen = flat.getContext('2d');
    pen.beginPath(); // the frame's cut corner
    pen.moveTo(0, 0); pen.lineTo(W, 0); pen.lineTo(W, H - 32 * dpr); pen.lineTo(W - 32 * dpr, H); pen.lineTo(0, H); pen.clip();
    pen.drawImage(photo, (W - photo.naturalWidth * scale) / 2, 0, photo.naturalWidth * scale, photo.naturalHeight * scale);
    canvas = el('canvas', { width: W + 2 * pad * dpr, height: H + 2 * pad * dpr });
    canvas.style.cssText = `left:${-pad}px;top:${-pad}px;width:${w + 2 * pad}px;height:${h + 2 * pad}px`;
    ctx = canvas.getContext('2d');
    cells = { flat, size, off: pad * dpr, far: W * .5, list: [] };
    for (let y = 0; y < H; y += size) for (let x = 0; x < W; x += size) {
      const u = x / W, v = y / H, swirl = Math.sin(u * 5.1 + v * 3.7) + Math.sin(v * 7.3 - u * 2.9);
      cells.list.push({ x, y, wait: clamp(.42 * u + .42 * (1 - v) + .08 * swirl + .1 * Math.random(), 0, 1) * .62, turn: -.75 + swirl * .75 + Math.random() * .3 });
    }
    button.append(canvas);
  }
  function draw() {
    const { flat, size, off, far, list } = cells;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const { x, y, wait, turn } of list) {
      const t = clamp((p - wait) / .38);
      if (t === 1) continue;
      const go = t * t * far, bend = turn + t * 1.6, s = size * (1 - t * t);
      ctx.drawImage(flat, x, y, size, size, off + x + Math.cos(bend) * go + (size - s) / 2, off + y + Math.sin(bend) * go + (size - s) / 2, s, s);
    }
  }
  function step(now) {
    p = clamp(p + (on ? 1 : -1.6) * Math.min(now - last, 50) / 1300);
    last = now;
    if (p === 0 && !on) return reset();
    draw();
    if (p < 1 || !on) requestAnimationFrame(step); else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  function reset() {
    canvas?.remove(); canvas = null;
    player.classList.remove('flowing');
    clip.pause();
  }
  // Runs once the clip has a picture to show, so the portrait never flows away into nothing.
  function flow() {
    if (!on || player.classList.contains('flowing')) return;
    if (still) p = 1; else { cut(); p = 0; draw(); last = performance.now(); requestAnimationFrame(step); }
    player.classList.add('flowing');
  }
  function start() {
    if (on) return;
    on = true;
    button.ariaPressed = 'true';
    if (!clip) {
      clip = el('video', { src: `https://media.giphy.com/media/${button.dataset.clip}/giphy.mp4`, muted: true, loop: true, playsInline: true });
      clip.addEventListener('playing', flow);
      if (until) clip.addEventListener('timeupdate', () => { if (clip.currentTime > until) clip.currentTime = from; });
      photo.after(clip);
    }
    if (canvas) return; // came back while the portrait was still flowing home, so step() turns it around
    clip.currentTime = from;
    clip.play().catch(e => { if (e.name !== 'AbortError') on = false; }); // no network: the portrait stays
  }
  function stop() {
    clearTimeout(timer);
    if (!on) return;
    on = false;
    button.ariaPressed = 'false';
    if (!player.classList.contains('flowing')) clip.pause();
    else if (still) { p = 0; reset(); }
    else if (p === 1) { last = performance.now(); requestAnimationFrame(step); }
  }

  if (!still) player.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || on || !mouse.moved) return;
    clearTimeout(timer);
    timer = setTimeout(start, 90);
  });
  player.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') stop(); });
  addEventListener('scroll', () => clearTimeout(timer), { passive: true });
  button.ariaPressed = 'false';
  button.addEventListener('click', e => { if (e.pointerType !== 'mouse' || still) on ? stop() : start(); }); // taps and the keyboard
  new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) stop(); }).observe(player);
}

/* ---------- Places: the map flies from city to city as their photos scroll past ---------- */

const map = (() => {
  const section = $('#places'), stage = $('#map-stage'), canvas = $('#map'), ctx = canvas?.getContext('2d');
  if (!section) return;
  const land = new Path2D(LAND), stops = [...section.querySelectorAll('.stop')];
  const spots = stops.map(stop => mapXY(...stop.dataset.at.split(' ').map(Number)));
  const pins = stops.map(stop => {
    const pin = el('a', { className: 'pin', href: `#${stop.id}`, tabIndex: -1 }, el('b', { textContent: stop.querySelector('h2').textContent }));
    pin.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 30 40"><path d="M15 39C9 29 2 23 2 14.5a13 13 0 0 1 26 0C28 23 21 29 15 39Z"/><circle cx="15" cy="14.5" r="5"/></svg>');
    pin.dataset.city = stop.id;
    stage.append(pin);
    return pin;
  });
  let W = 1, H = 1, dpr = 1, views = [];

  const bend = ([x0, y0], [x1, y1]) => [(x0 + x1) / 2 + (y1 - y0) * .16, (y0 + y1) / 2 - Math.abs(x1 - x0) * .16 - 2];
  function draw({ x, y, k, step, cx, cy }) {
    const at = ([u, v]) => [cx + (u - x) * k, cy + (v - y) * k];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k * dpr / 10, 0, 0, k * dpr / 10, (cx - x * k) * dpr, (cy - y * k) * dpr);
    ctx.fillStyle = '#1b2024';
    ctx.fill(land);
    ctx.lineWidth = 10 / k;
    ctx.strokeStyle = '#ffffff45';
    ctx.stroke(land);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    const line = (until, width, color) => {
      ctx.beginPath();
      ctx.moveTo(...at(spots[0]));
      spots.slice(1).forEach((b, i) => {
        const a = spots[i], c = bend(a, b), t = clamp(until - i - 1);
        if (!t) return;
        // The part of the curve that has been laid so far.
        const c1 = [lerp(a[0], c[0], t), lerp(a[1], c[1], t)], d = [lerp(c[0], b[0], t), lerp(c[1], b[1], t)];
        ctx.quadraticCurveTo(...at(c1), ...at([lerp(c1[0], d[0], t), lerp(c1[1], d[1], t)]));
      });
      ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke();
    };
    line(9, 1.5, '#ffffff3d');
    if (step > 1) { line(step, 6, '#bd3803'); line(step, 3, '#ff6a33'); }
    pins.forEach((pin, i) => {
      const [u, v] = at(spots[i]);
      pin.style.transform = `translate(${u.toFixed(1)}px, ${v.toFixed(1)}px)`;
      pin.classList.toggle('on', k > 2 && Math.abs(step - i - 1) < .5);
    });
    stage.classList.toggle('far', k < 4);
  }
  return {
    resize() {
      W = stage.clientWidth; H = stage.clientHeight; dpr = Math.min(devicePixelRatio, 2);
      canvas.width = W * dpr; canvas.height = H * dpr;
      const small = W <= 760, top = section.getBoundingClientRect().top + scrollY;
      const world = { x: 512, y: small ? 372 : 405, k: small ? W / 790 : Math.min(W / 850, H / 470), cx: W / 2, cy: H * (small ? .6 : .46) };
      const close = { k: small ? 7.5 : Math.max(9, W / 125), cx: W * (small ? .5 : .25), cy: H * (small ? .66 : .54) };
      const line = innerHeight * (small ? .8 : .55); // a stop is current while it crosses this height
      views = [{ at: 0, step: 0, ...world }];
      stops.forEach((stop, i) => {
        const box = stop.getBoundingClientRect(), from = box.top + scrollY - top - line, hold = { step: i + 1, x: spots[i][0], y: spots[i][1], ...close };
        views.push({ at: from, ...hold }, { at: from + box.height - innerHeight * .12, ...hold });
      });
      views.push({ at: views.at(-1).at + innerHeight * .5, step: spots.length, ...world });
      views[0].at = Math.max(0, views[1].at - innerHeight * .75);
    },
    update() {
      const at = still ? Infinity : scrollY - (section.getBoundingClientRect().top + scrollY), i = views.findIndex(v => v.at >= at);
      if (i < 1) return draw(views.at(i)); // before the first stop, or after the last
      const a = views[i - 1], b = views[i], t = clamp((at - a.at) / (b.at - a.at || 1)), e = t * t * (3 - 2 * t);
      const mix = key => lerp(a[key], b[key], e);
      // Rise far enough on the way to see both ends of the trip.
      const far = Math.hypot(b.x - a.x, b.y - a.y), k = Math.exp(lerp(Math.log(a.k), Math.log(b.k), e));
      const dip = far ? Math.max(0, Math.log(Math.min(a.k, b.k) * far / (W * .6))) : 0;
      draw({ x: mix('x'), y: mix('y'), k: a.step && b.step !== a.step ? k * Math.exp(-dip * Math.sin(Math.PI * e)) : k, cx: mix('cx'), cy: mix('cy'), step: mix('step') });
    },
  };
})();

/* ---------- One frame per scroll, none while idle ---------- */

const duration = ms => {
  const s = Math.round(ms / 1000), m = Math.floor(s / 60);
  return (m ? `${m} min ${s % 60} s` : `${s} s`).replaceAll(' ', '\u00a0'); // never split a time across lines
};
const space = $('#space'), years = $('#years');
years?.classList.add('timed');
let rising = still ? [] : [...document.querySelectorAll('main :is(h1, h2)')].filter(h => !h.closest('.hero, .plug, .brief, .reel-note, .win'));
for (const h of rising) h.classList.add('rise');
let queued = false;
function frame() {
  queued = false;
  updateTheme();
  cipher?.update();
  plug?.update();
  route?.update();
  court?.update();
  map?.update();
  spins.update();
  reel?.update();
  rising = rising.filter(h => {
    const r = h.getBoundingClientRect(), seen = r.top - r.height < innerHeight * .9; // it waits one height lower than its place
    if (seen) h.classList.add('in');
    return !seen;
  });
  if (years) {
    // The cable grows down the timeline to the middle of the screen, and each year lights up as it gets there.
    const box = years.getBoundingClientRect(), reached = innerHeight * .62 - box.top;
    years.style.setProperty('--p', still ? 1 : clamp(reached / box.height));
    for (const li of years.children) li.classList.toggle('on', still || li.offsetTop + 60 < reached);
  }
  if (!still && space) space.style.setProperty('--p', clamp((scrollY - space.offsetTop + innerHeight) / space.offsetHeight));
}
if ($('#arrival')) {
  const count = Object.values(visit.hops).filter(ms => ms <= reached(PAGES[here])).length;
  $('#arrival').textContent = `You reached me in ${count} ${count === 1 ? 'hop' : 'hops'} and ${duration(reached(PAGES[here]))}.`;
}
function queue() {
  if (!queued) { queued = true; requestAnimationFrame(frame); }
}
let width = 0;
function relayout() {
  if (innerWidth !== width) { width = innerWidth; drawTraces(); } // a phone's address bar changes only the height
  plug?.resize();
  route?.resize();
  court?.resize();
  map?.resize();
  reel?.resize();
  queue();
}
addEventListener('scroll', queue, { passive: true });
addEventListener('resize', relayout);
const start = () => { cipher?.measure(); relayout(); frame(); };
document.fonts.ready.then(start);
setTimeout(start, 1200); // headings wait for start, so slow fonts must not keep them hidden
