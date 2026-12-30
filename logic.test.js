// Run with: node logic.test.js
const assert = require('node:assert');
const { caesar, parseCommand, DEVICES, pingStopsAt, CONNECTIONS, scoreGate } = require('./logic.js');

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

assert.equal(DEVICES.flatMap(d => d.lines).filter(l => l.fix).length, 3);
assert.equal(pingStopsAt(new Set()), 0);
assert.equal(pingStopsAt(new Set(['laptop'])), 1);
assert.equal(pingStopsAt(new Set(['laptop', 'router'])), 1);
assert.equal(pingStopsAt(new Set(['laptop', 'switch'])), 2);
assert.equal(pingStopsAt(new Set(['laptop', 'switch', 'router'])), -1);

const perfect = CONNECTIONS.map(c => c.allow);
assert.deepEqual(scoreGate(perfect), { right: 7, letIn: 0, lockedOut: 0 });
assert.deepEqual(scoreGate(perfect.map(() => true)), { right: 3, letIn: 4, lockedOut: 0 });
assert.deepEqual(scoreGate(perfect.map(() => false)), { right: 4, letIn: 0, lockedOut: 3 });
// The rule the player is given: Remote Desktop is only for 192.168.99.5.
for (const c of CONNECTIONS.filter(c => c.wants === 'Remote Desktop')) assert.equal(c.allow, c.from.startsWith('192.168.99.5,'));

console.log('logic ok');
