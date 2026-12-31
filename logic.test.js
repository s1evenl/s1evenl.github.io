// Run with: node logic.test.js
const assert = require('node:assert');
const fs = require('node:fs');
const { PAGES, pageAt, mapXY, caesar, parseCommand } = require('./logic.js');

assert.equal(caesar('Xyz, ok.', 3), 'Abc, rn.');
assert.equal(caesar(caesar('Hello', 13), 13), 'Hello');
assert.equal(caesar('Hello', 0), 'Hello');

assert.deepEqual(parseCommand('sh run'), { command: 'show running-config', args: [] });
assert.deepEqual(parseCommand('SHOW ip ro'), { command: 'show ip route', args: [] });
assert.deepEqual(parseCommand('ping 10.0.0.50'), { command: 'ping', args: ['10.0.0.50'] });
assert.deepEqual(parseCommand('s'), { error: 'ambiguous' });
assert.deepEqual(parseCommand('show i'), { error: 'ambiguous' });
assert.deepEqual(parseCommand('show'), { error: 'incomplete' });
assert.deepEqual(parseCommand('show cats'), { error: 'invalid', at: 1 });
assert.deepEqual(parseCommand('constructor'), { error: 'invalid', at: 0 });
assert.deepEqual(parseCommand(''), { command: '' });
assert.deepEqual(parseCommand('s?'), { help: ['show', 'ssh'] });
assert.deepEqual(parseCommand('show ip ?'), { help: ['route'] });
assert.ok(parseCommand('?').help.includes('traceroute'));

assert.equal(pageAt('/'), 0);
assert.equal(pageAt('/wins.html'), pageAt('/wins'));
assert.equal(PAGES[pageAt('/Users/me/site/family.html')].id, 'family');
assert.equal(pageAt('/unknown'), -1);

assert.deepEqual(mapXY(0, 0).map(Math.round), [500, 500]);
assert.ok(mapXY(121.47, 31.23)[0] > mapXY(-73.98, 40.75)[0] && mapXY(0, 50)[1] < mapXY(0, 10)[1]); // east is right, north is up

// Every page exists, and everything it links to or loads exists too, down to the #section.
const read = file => fs.readFileSync(`${__dirname}/${file}`, 'utf8');
const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.html'));
assert.deepEqual(files.sort(), ['404.html', ...PAGES.map(p => `${p.id}.html`)].sort());
for (const file of files) {
  const html = read(file);
  assert.equal(html.match(/<h1/g)?.length, 1, `${file} needs exactly one h1`);
  for (const [, link] of html.replace(/<!--[^]*?-->/g, '').matchAll(/\b(?:href|src|srcset)="(?!https?:|data:|mailto:)([^"]+)"/g)) {
    const [path, hash] = link.split('#');
    assert.ok(!path || fs.existsSync(`${__dirname}/${path}`), `${file} points to ${path}, which does not exist`);
    if (hash) assert.ok(read(path || file).includes(`id="${hash}"`), `${file} points to ${link}, which does not exist`);
  }
}

// The big link at the foot of each page goes to the next page in the menu.
PAGES.slice(1, -1).forEach((page, i) => {
  const next = PAGES[i + 2];
  assert.ok(read(`${page.id}.html`).includes(`<a class="next" href="${next.id}.html"><span>Next hop</span> <b>${next.name}</b></a>`), `${page.id}.html should lead to ${next.name}`);
});

console.log('logic ok');
