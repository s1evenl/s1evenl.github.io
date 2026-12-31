// Pure logic with no page access, so `node logic.test.js` can check it.

// Every page, in menu order. `id` is the file name without .html.
const PAGES = [
  { id: 'index', name: 'Home' },
  { id: 'team', name: 'Team' },
  { id: 'wins', name: 'Wins' },
  { id: 'space', name: 'Space' },
  { id: 'skills', name: 'Skills' },
  { id: 'life', name: 'Life' },
  { id: 'tennis', name: 'Tennis' },
  { id: 'places', name: 'Places' },
  { id: 'family', name: 'Family' },
  { id: 'contact', name: 'Contact' },
];

// The page a path points to. GitHub Pages serves /team and /team.html alike, and / is the home page.
function pageAt(path, pages = PAGES) {
  const id = path.split('/').pop().replace(/\.html$/, '') || 'index';
  return pages.findIndex(p => p.id === id); // -1 on the "not found" page
}

// Longitude and latitude to a spot on the Mercator map in land.js, which counts as 1000 units across.
function mapXY(lon, lat) {
  return [(lon + 180) / 360 * 1000, (1 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / Math.PI) * 500];
}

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

if (typeof module !== 'undefined') module.exports = { PAGES, pageAt, mapXY, caesar, parseCommand };
