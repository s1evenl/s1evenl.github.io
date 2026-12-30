// Pure logic with no page access, so `node logic.test.js` can check it.

function caesar(text, shift) {
  return text.replace(/[a-z]/gi, ch => {
    const base = ch <= 'Z' ? 65 : 97;
    return String.fromCharCode((ch.charCodeAt(0) - base + shift + 26) % 26 + base);
  });
}

// Cisco-style command tree. `true` marks a complete command; anything typed after it is an argument.
const COMMANDS = {
  show: {
    version: true,
    'running-config': true,
    inventory: true,
    ip: { route: true },
  },
  ping: true,
  ssh: true,
  traceroute: true,
  clear: true,
  exit: true,
};

// Accepts any unambiguous abbreviation, the way a real Cisco device does.
function parseCommand(line, tree = COMMANDS) {
  const wantsHelp = line.trim().endsWith('?');
  const words = line.replace(/\?\s*$/, '').trim().split(/\s+/).filter(Boolean);
  let node = tree;
  const path = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i].toLowerCase();
    const matches = Object.keys(node).filter(key => key.startsWith(word));
    if (wantsHelp && i === words.length - 1 && !/\s\?\s*$/.test(line)) return { help: matches };
    const match = matches.includes(word) ? word : matches[0];
    if (!match) return { error: 'invalid', at: i };
    if (matches.length > 1 && match !== word) return { error: 'ambiguous' };
    path.push(match);
    node = node[match];
    if (node === true) return wantsHelp ? { help: ['<cr>'] } : { command: path.join(' '), args: words.slice(i + 1) };
  }
  if (wantsHelp) return { help: Object.keys(node) };
  return path.length ? { error: 'incomplete' } : { command: '' };
}

// The broken network. A line with `fix` is a fault; every other line explains why it is fine.
const DEVICES = [
  {
    id: 'laptop', name: 'Laptop',
    lines: [
      { text: 'IP address       192.168.10.25', note: 'That address is fine. It belongs to the student network, 192.168.10.x.' },
      { text: 'Subnet mask      255.255.255.0', note: 'The mask is fine. It matches the router.' },
      { text: 'Default gateway  192.168.1.1', fix: 'Default gateway  192.168.10.1', note: 'Fixed. The gateway has to be the router\'s address on the laptop\'s own network, which is 192.168.10.1.' },
    ],
  },
  {
    id: 'switch', name: 'Switch',
    lines: [
      { text: 'interface Gi0/1', note: 'That line only names the port the laptop uses.' },
      { text: ' description Student laptop, VLAN 10', note: 'That\'s a label, and it\'s a clue about where the laptop belongs.' },
      { text: ' switchport access vlan 20', fix: ' switchport access vlan 10', note: 'Fixed. The port was on VLAN 20, so the switch kept the laptop apart from the rest of VLAN 10.' },
      { text: 'interface Gi0/24', note: 'That line only names the port that goes to the router.' },
      { text: ' switchport mode trunk', note: 'A trunk is right here. It carries every VLAN up to the router.' },
    ],
  },
  {
    id: 'router', name: 'Router',
    lines: [
      { text: 'interface Gi0/0.10', note: 'That line only names the student side of the router.' },
      { text: ' encapsulation dot1Q 10', note: 'Correct. This side of the router listens on VLAN 10.' },
      { text: ' ip address 192.168.10.1 255.255.255.0', note: 'Correct. This is the address the laptop should use as its gateway.' },
      { text: 'interface Gi0/1', note: 'That line only names the port that goes to the server.' },
      { text: ' ip address 10.0.0.1 255.255.255.0', note: 'Correct. It\'s on the same network as the server.' },
      { text: ' shutdown', fix: ' no shutdown', note: 'Fixed. The port to the server was turned off.' },
    ],
  },
  {
    id: 'server', name: 'Server',
    lines: [
      { text: 'IP address       10.0.0.50', note: 'The server\'s address is fine.' },
      { text: 'Subnet mask      255.255.255.0', note: 'The mask is fine. It matches the router.' },
      { text: 'Default gateway  10.0.0.1', note: 'Correct. That\'s the router\'s address on the server\'s side.' },
    ],
  },
];

// Connections for the "Your turn on defense" game. Addresses are from the ranges reserved for examples.
const CONNECTIONS = [
  {
    from: '203.0.113.40, outside the school', wants: 'The website', does: 'Opens the home page.',
    allow: true, why: 'This is an ordinary visitor, and the website is open to everyone.',
  },
  {
    from: '198.51.100.7, outside the school', wants: 'Remote Desktop', does: 'Has tried 412 passwords in the last minute.',
    allow: false, why: 'Someone is guessing passwords, and only the admin should be using Remote Desktop.',
  },
  {
    from: '192.168.99.5, inside the school', wants: 'Remote Desktop', does: 'Signs in on the first try.',
    allow: true, why: 'That\'s the admin\'s address, doing the admin\'s job.',
  },
  {
    from: '203.0.113.99, outside the school', wants: 'The website', does: 'Asks for the page /../../windows/system32',
    allow: false, why: 'It asked for the website, but that path tries to climb out of the website folder and into Windows.',
  },
  {
    from: '192.168.10.77, inside the school', wants: 'Remote Desktop', does: 'Signs in with a staff member\'s password.',
    allow: false, why: 'Being inside the network doesn\'t make it safe. Only 192.168.99.5 controls this server.',
  },
  {
    from: '203.0.113.12, outside the school', wants: 'The website', does: 'Reads every page, one every few seconds.',
    allow: true, why: 'That\'s how a search engine reads a site. Unusual isn\'t the same as hostile.',
  },
  {
    from: 'The server itself', wants: 'A connection out to 198.51.100.7', does: 'Calls every 60 seconds.',
    allow: false, why: 'That\'s the address that was guessing passwords. A server that keeps calling an attacker has probably been broken into.',
  },
];

// `choices` is true for each connection the player allowed, in order.
function scoreGate(choices, connections = CONNECTIONS) {
  const wrong = connections.filter((c, i) => c.allow !== choices[i]);
  return { right: connections.length - wrong.length, letIn: wrong.filter(c => !c.allow).length, lockedOut: wrong.filter(c => c.allow).length };
}

// Index of the first device that drops the packet, or -1 when the path is clear.
function pingStopsAt(fixed, devices = DEVICES) {
  return devices.findIndex(d => d.lines.some(line => line.fix) && !fixed.has(d.id));
}

if (typeof module !== 'undefined') module.exports = { caesar, parseCommand, DEVICES, pingStopsAt, CONNECTIONS, scoreGate };
