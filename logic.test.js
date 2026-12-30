// Run with: node logic.test.js
const assert = require('node:assert');
const fs = require('node:fs');
const { PAGES, pageAt, caesar, parseCommand } = require('./logic.js');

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

console.log('logic ok');
