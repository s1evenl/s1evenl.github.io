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
}

/* ---------- Hero: the cursor switches the connector on wherever it goes ---------- */

const reveal = (() => {
  const hero = $('#top'), img = $('#hero-day'), canvas = $('#reveal'), button = $('#power');
  const nightSource = () => img.currentSrc.replace('hero-day', 'hero-night');
  let on = false, timer;
  // The page behind the canvas changes colour while the canvas covers it, so nobody sees the switch.
  const setTheme = () => { hero.dataset.theme = on ? 'night' : 'day'; document.body.classList.add('snap'); currentHop = -1; updateHop(); requestAnimationFrame(() => document.body.classList.remove('snap')); };
  let toggled = () => { img.src = on ? nightSource() : img.dataset.day; setTheme(); }; // without WebGL the button swaps the picture
  button.addEventListener('click', () => {
    on = !on;
    button.setAttribute('aria-pressed', on);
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
  const COUNT = 48, section = $('#compete'), canvas = $('#plug'), ctx = canvas.getContext('2d');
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
  const section = $('#photos'), track = $('#reel'), stage = section.firstElementChild;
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
  if (still) return { measure() {}, update() {} };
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

/* ---------- Hops: section tracking and the traceroute menu ---------- */

const hops = sections.map(section => ({ section, name: section.dataset.hop, id: section.id, ms: null }));
let currentHop = -1;

function updateHop() {
  const middle = scrollY + innerHeight / 2;
  let i = hops.findLastIndex(h => h.section.offsetTop <= middle);
  if (scrollY + innerHeight >= document.documentElement.scrollHeight - 4) i = hops.length - 1;
  i = Math.max(i, 0);
  if (i === currentHop) return;
  currentHop = i;
  hops[i].ms ??= Math.max(1, Math.round(performance.now()));
  const theme = hops[i].section.dataset.theme;
  document.body.dataset.theme = theme;
  $('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue(`--${theme}`);
}

const trace = $('#trace');
$('#open-trace').addEventListener('click', () => {
  $('#trace-list').replaceChildren(...hops.map((hop, i) => {
    const link = el('a', { href: `#${hop.id}` },
      el('span', { textContent: i + 1 }),
      el('b', { textContent: hop.name }),
      el('span', { textContent: hop.ms ? `${hop.ms.toLocaleString('en-US')} ms` : '* * *' }));
    if (i === currentHop) link.setAttribute('aria-current', 'true');
    link.addEventListener('click', () => trace.close());
    return el('li', {}, link);
  }));
  trace.showModal();
});
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', e => { // clicks on the dimmed page close it, clicks on the dialog's own margin don't
    const box = dialog.getBoundingClientRect();
    const outside = e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom;
    if (e.target === dialog && outside) dialog.close();
  });
}

/* ---------- Firewall game: allow or block each connection ---------- */

(() => {
  const middle = $('#gate-middle'), marks = $('#gate-marks'), verdict = $('#gate-verdict');
  const buttons = { block: $('#gate-block'), allow: $('#gate-allow') };
  let choices = [];

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const row = (term, text) => [el('dt', { textContent: term }), el('dd', { textContent: text })];

  function show() {
    const c = CONNECTIONS[choices.length];
    const over = !c;
    buttons.block.disabled = buttons.allow.disabled = over;
    marks.replaceChildren(...CONNECTIONS.map(({ allow }, i) => {
      const state = i >= choices.length ? '' : choices[i] === allow ? 'right' : 'wrong';
      return el('li', { className: state }, el('span', { className: 'sr', textContent: `Connection ${i + 1}: ${state || 'waiting'}` }));
    }));
    if (over) {
      const { right, letIn, lockedOut } = scoreGate(choices);
      const again = el('button', { type: 'button', className: 'btn btn-solid', textContent: 'Play again' });
      again.addEventListener('click', () => { choices = []; verdict.textContent = 'Choose Allow or Block for each connection.'; show(); buttons.block.focus(); });
      middle.replaceChildren(el('div', { className: 'gate-card gate-end' },
        el('h4', { textContent: `${right} of ${CONNECTIONS.length} right` }),
        el('p', { textContent: [
          letIn ? `${plural(letIn, 'attacker', 'attackers')} got in.` : 'No attackers got in.',
          lockedOut ? `${plural(lockedOut, 'person', 'people')} with a good reason got locked out.` : 'Nobody with a good reason got locked out.',
        ].join(' ') }), again));
      again.focus({ preventScroll: true });
      return;
    }
    middle.replaceChildren(el('div', { className: 'gate-card' },
      el('h4', { textContent: `Connection ${choices.length + 1} of ${CONNECTIONS.length}` }),
      el('dl', {}, ...row('From', c.from), ...row('Wants', c.wants), ...row('Activity', c.does))));
  }

  function decide(allowed) {
    const c = CONNECTIONS[choices.length];
    const leaving = middle.firstChild;
    choices.push(allowed);
    verdict.replaceChildren(el('b', { textContent: allowed === c.allow ? 'Good call. ' : `You ${allowed ? 'allowed' : 'blocked'} it, but shouldn't have. ` }), c.why);
    show();
    if (still) return;
    leaving.classList.add('leaving');
    leaving.ariaHidden = 'true';
    middle.append(leaving);
    leaving.animate(
      { translate: ['0 0', allowed ? '60% 0' : '-60% 0'], rotate: ['0deg', allowed ? '5deg' : '-9deg'], opacity: [1, 1, 0] },
      { duration: 380, easing: 'cubic-bezier(.5, 0, .9, .5)' },
    ).finished.finally(() => leaving.remove());
  }
  // `detail` counts rapid clicks, so a double-click answers one connection, not two.
  buttons.block.addEventListener('click', e => { if (e.detail < 2) decide(false); });
  buttons.allow.addEventListener('click', e => { if (e.detail < 2) decide(true); });
  verdict.textContent = 'Choose Allow or Block for each connection.';
  show();
})();

/* ---------- Broken network puzzle ---------- */

(() => {
  const ICONS = {
    laptop: '<path d="M7 9h26v18H7zM3 32h34"/>',
    switch: '<path d="M3 13h34v14H3zM8 23v-4h4v4M16 23v-4h4v4M24 23v-4h4v4M32 18v5"/>',
    router: '<ellipse cx="20" cy="14" rx="16" ry="7"/><path d="M4 14v12c0 9 32 9 32 0V14M14 14h12M20 10v8"/>',
    server: '<path d="M10 4h20v32H10zM10 14h20M10 24h20M14 9h6M14 19h6M14 29h6"/>',
  };
  const STOPS = [
    'The packet never left the laptop. Check how the laptop gets off its own network.',
    'The packet stopped at the switch. Check which VLAN the laptop\'s port is on.',
    'The packet reached the router and went no further. Check the port that goes to the server.',
  ];
  const fixed = new Set();
  let open = 0;
  const log = text => { $('#lab-log').textContent = text; };

  const packet = el('i', { className: 'packet' });
  const buttons = DEVICES.map((device, i) => {
    const button = el('button', { type: 'button', className: 'device' });
    button.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true">${ICONS[device.id]}</svg>${device.name}`;
    button.addEventListener('click', () => { open = i; render(); });
    return button;
  });
  $('#topo').append(...buttons, packet);

  function render() {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', i === open));
    const device = DEVICES[open];
    $('#config-title').textContent = device.name;
    $('#config').replaceChildren(...device.lines.map(line => {
      const done = line.fix && fixed.has(device.id);
      const button = el('button', { type: 'button', className: done ? 'fixed' : '', textContent: done ? line.fix : line.text });
      button.addEventListener('click', () => {
        if (!line.fix || done) return log(line.note);
        fixed.add(device.id);
        render();
        log(line.note);
        $('#config').children[device.lines.indexOf(line)].firstChild.focus();
        if (pingStopsAt(fixed) === -1) ping(`${line.note}\n\n`);
      });
      return el('li', {}, button);
    }));
    $('#lab-score').textContent = fixed.size === 3 ? 'Network fixed' : `${fixed.size} of 3 fixed`;
    $('#solve').textContent = fixed.size === 3 ? 'Break it again' : 'Show the answers';
  }

  function ping(before = '') {
    const stop = pingStopsAt(fixed);
    const last = stop === -1 ? 3 : stop;
    if (!still) packet.animate(
      [{ left: '12.5%', opacity: 1 }, { left: `${12.5 + 25 * last}%`, opacity: 1, offset: .85 }, { left: `${12.5 + 25 * last}%`, opacity: 0 }],
      { duration: 500 + last * 350 });
    log(before + (stop === -1
      ? '!!!!!\nSuccess rate is 100 percent (5/5). The laptop can reach the server.'
      : `.....\nSuccess rate is 0 percent (0/5). ${STOPS[stop]}`));
  }

  $('#ping').addEventListener('click', () => ping());
  $('#solve').addEventListener('click', () => {
    if (fixed.size === 3) {
      fixed.clear();
      log('Three settings are wrong again.');
    } else {
      DEVICES.forEach(d => d.lines.some(l => l.fix) && fixed.add(d.id));
      ping('The laptop had the wrong gateway, the switch had the wrong VLAN, and the router\'s server port was turned off.\n\n');
    }
    render();
  });
  render();
  log('Ping the server to see where the packet stops.');
})();

/* ---------- Piano ---------- */

(() => {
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
  const dialog = $('#console'), out = $('#console-out'), input = $('#console-in');
  const history = [];
  let recall = 0;
  const print = (text, tag = 'span') => {
    out.append(el(tag, { textContent: `${text}\n` }));
    out.scrollTop = out.scrollHeight;
  };
  const table = rows => rows.map(([a, b]) => a.padEnd(18) + b).join('\n');

  const run = {
    'show version': () => `Steven Liang, high school junior, Troy High School, California
Role: Team captain, Cisco specialist, NJROTC Cyber Commander
Certified: CCNA
Next upgrade: CCNP`,
    'show running-config': () => `hostname steven
!
interface CyberPatriot
 description Captain of Runtime Terror, Cisco specialist
!
interface SpaceSettlement
 description Networks and satellites for Ad Astra
!
interface Cyber4Youth
 description In progress
!
interface Piano
!
interface Tennis
!
end`,
    'show inventory': () => table([
      ['CyberPatriot 17', 'Cisco national champion, Open Division'],
      ['CyberPatriot 18', 'Cisco national champion, All Service Division'],
      ['CyberPatriot 18', 'National runner-up, All Service Division'],
      ['NSS', 'First place, tied, 10th grade large group'],
      ['Cisco', 'CCNA'],
    ]),
    'show ip route': () => `${hops.map(h => `C    ${h.id.padEnd(10)}is directly connected, ${h.name}`).join('\n')}\n\nType ssh and a name to go there, like: ssh space`,
    ping: ([host = 'steven']) => `Sending 5 echos to ${host}:\n!!!!!\nSuccess rate is 100 percent (5/5)`,
    traceroute: () => hops.map((h, i) => `${String(i + 1).padStart(2)}  ${h.id.padEnd(10)}${h.ms ? `${h.ms} ms` : '* * *'}`).join('\n'),
    ssh: ([to = '']) => {
      const hop = hops.find(h => h.id === to.toLowerCase() || h.name.toLowerCase() === to.toLowerCase());
      if (!hop) return `% Unknown host${to ? ` "${to}"` : ''}. Try show ip route for the list.`;
      dialog.close();
      hop.section.scrollIntoView();
      return `Connected to ${hop.id}.`;
    },
    clear: () => { out.replaceChildren(); },
    exit: () => { dialog.close(); },
  };

  $('#console-form').addEventListener('submit', e => {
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
  for (const id of ['#open-console', '#open-console-2']) {
    $(id).addEventListener('click', () => { dialog.showModal(); input.focus(); });
  }
})();

/* ---------- One frame per scroll, none while idle ---------- */

const duration = ms => {
  const s = Math.round(ms / 1000), m = Math.floor(s / 60);
  return (m ? `${m} min ${s % 60} s` : `${s} s`).replaceAll(' ', '\u00a0'); // never split a time across lines
};
const space = $('#space');
let rising = still ? [] : [...document.querySelectorAll('main h2')].filter(h => !h.closest('.plug, .brief'));
for (const h of rising) h.classList.add('rise');
let queued = false;
function frame() {
  queued = false;
  updateHop();
  cipher.update();
  plug.update();
  spins.update();
  reel.update();
  rising = rising.filter(h => {
    const r = h.getBoundingClientRect(), seen = r.top - r.height < innerHeight * .9; // it waits one height lower than its place
    if (seen) h.classList.add('in');
    return !seen;
  });
  if (!still) space.style.setProperty('--p', clamp((scrollY - space.offsetTop + innerHeight) / space.offsetHeight));
  if (document.documentElement.scrollHeight - scrollY - innerHeight < 24 && !$('#arrival').textContent) {
    $('#arrival').textContent = `You reached me in ${hops.filter(h => h.ms).length} hops and ${duration(performance.now())}.`;
  }
}
function queue() {
  if (!queued) { queued = true; requestAnimationFrame(frame); }
}
let width = 0;
function relayout() {
  if (innerWidth !== width) { width = innerWidth; drawTraces(); } // a phone's address bar changes only the height
  plug.resize();
  reel.resize();
  queue();
}
addEventListener('scroll', queue, { passive: true });
addEventListener('resize', relayout);
document.fonts.ready.then(() => { cipher.measure(); relayout(); frame(); });
