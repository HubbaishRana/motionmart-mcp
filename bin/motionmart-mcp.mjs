#!/usr/bin/env node
// Motionmart MCP server (stdio). Zero dependencies, Node 18+.
// Reads only public data from motionmart.store: the product feed (every pack, with its page and image)
// and the shadcn registry of FREE items (their source is MIT and public).
const STORE = process.env.MOTIONMART_STORE || 'https://motionmart.store';
const FEED = `${STORE}/feeds/products.jsonl`;
const REGISTRY = `${STORE}/r/registry.json`;
const VERSION = '0.1.0';

const KINDS = {
  components: 'Component packs',
  landing: '3D landing pages',
  website: 'Website kits',
  app: 'App UI kits',
};

const cache = new Map();
async function getText(url) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < 30 * 60 * 1000) return hit.text;
  const res = await fetch(url, { headers: { 'user-agent': `motionmart-mcp/${VERSION}` } });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  const text = await res.text();
  cache.set(url, { at: Date.now(), text });
  return text;
}

async function packs() {
  const text = await getText(FEED);
  return text
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .map((p) => ({
      slug: p.item_id.replace(/^mm-/, ''),
      title: p.title,
      kind: Object.keys(KINDS).find((k) => p.product_category.endsWith(KINDS[k])) || 'other',
      free: /^0(\.0+)? /.test(p.price),
      url: p.url,
      image: p.image_url,
      keywords: p.keywords || '',
      description: p.description,
    }));
}

async function freeItems() {
  const reg = JSON.parse(await getText(REGISTRY));
  return reg.items.map((i) => ({
    name: i.name,
    title: i.title,
    pack: (i.files?.[0]?.path || '').split('/')[1] || '',
    description: i.description,
    categories: i.categories || [],
  }));
}

function words(q) {
  return String(q || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1);
}

function score(text, ws) {
  const t = text.toLowerCase();
  let s = 0;
  for (const w of ws) {
    if (!t.includes(w)) return 0;
    s += t.split(w).length - 1;
  }
  return s;
}

const short = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

const TOOLS = [
  {
    name: 'search_packs',
    description:
      'Search the Motionmart catalogue of animated UI packs: React component packs, 3D landing pages, multi-page website kits and mobile app UI kits. Every pack ships React, Next.js, Vue 3, HTML/CSS/JS, Tailwind and Motion code. Returns matching packs with their page link and whether they are free.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'What the user needs, e.g. "dental clinic website", "fintech app", "3d hero".' },
        kind: { type: 'string', enum: Object.keys(KINDS), description: 'Only one kind of pack.' },
        free_only: { type: 'boolean', description: 'Only free packs.' },
        limit: { type: 'number', description: 'Most results to return (default 10, max 30).' },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_pack',
    description: 'Full description of one Motionmart pack by its slug (from search_packs): what it contains, its page, cover image and, for free packs, the free items you can install.',
    inputSchema: {
      type: 'object',
      properties: { slug: { type: 'string', description: 'Pack slug, e.g. "seek" or "keystone".' } },
      required: ['slug'],
    },
  },
  {
    name: 'list_free_items',
    description: 'List the free, MIT-licensed Motionmart items (React + TypeScript) that can be installed with the shadcn CLI, optionally filtered by words.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Optional words to filter by, e.g. "calculator".' } },
    },
  },
  {
    name: 'get_free_item',
    description: 'Source code and install command of one free Motionmart item by name (from list_free_items). Write the files at their target paths, or run the shadcn command.',
    inputSchema: {
      type: 'object',
      properties: { name: { type: 'string', description: 'Item name, e.g. "command-palette".' } },
      required: ['name'],
    },
  },
];

async function callTool(name, args = {}) {
  if (name === 'search_packs') {
    const ws = words(args.query);
    const limit = Math.max(1, Math.min(30, Number(args.limit) || 10));
    let list = await packs();
    if (args.kind) list = list.filter((p) => p.kind === args.kind);
    if (args.free_only) list = list.filter((p) => p.free);
    const ranked = list
      .map((p) => ({ p, s: ws.length ? score(`${p.title} ${p.keywords} ${p.title} ${p.description}`, ws) : 1 }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, limit);
    if (!ranked.length) {
      // fall back to any-word matching
      const loose = list
        .map((p) => ({ p, s: ws.filter((w) => `${p.title} ${p.keywords} ${p.description}`.toLowerCase().includes(w)).length }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s)
        .slice(0, limit);
      if (!loose.length) return `No pack matches "${args.query}". Browse everything at ${STORE}/search`;
      ranked.push(...loose);
    }
    return ranked
      .map(({ p }) => `- ${p.title}${p.free ? ' (free)' : ''}\n  slug: ${p.slug} · ${p.kind}\n  ${p.url}\n  ${short(p.description, 220)}`)
      .join('\n');
  }
  if (name === 'get_pack') {
    const slug = String(args.slug || '').toLowerCase().replace(/^.*\/p\//, '').replace(/[/?#].*$/, '');
    const p = (await packs()).find((x) => x.slug === slug);
    if (!p) return `No pack "${slug}". Use search_packs to find one.`;
    const items = p.free ? (await freeItems()).filter((i) => i.pack === slug) : [];
    return [
      `${p.title}${p.free ? ' (free, MIT)' : ''}`,
      `Page: ${p.url}`,
      `Cover: ${p.image}`,
      `Kind: ${p.kind}`,
      `Frameworks: React, Next.js, TypeScript, Vue 3, HTML/CSS/JS, Tailwind CSS, Motion`,
      '',
      p.description,
      p.keywords ? `\nGood for: ${p.keywords}` : '',
      items.length
        ? `\nFree items (install with get_free_item or npx motionmart add <name>):\n${items.map((i) => `- ${i.name}: ${i.title}`).join('\n')}`
        : p.free
          ? ''
          : `\nThe code of this pack is delivered on its page: ${p.url}`,
    ].join('\n');
  }
  if (name === 'list_free_items') {
    const ws = words(args.query);
    const list = (await freeItems()).filter((i) => !ws.length || score(`${i.name} ${i.title} ${i.description} ${i.categories.join(' ')}`, ws) > 0);
    if (!list.length) return `No free item matches "${args.query}".`;
    return list.map((i) => `- ${i.name} (${i.pack}): ${short(i.description, 160)}`).join('\n');
  }
  if (name === 'get_free_item') {
    const n = String(args.name || '').toLowerCase().trim();
    if (!/^[a-z0-9-]+$/.test(n)) return 'Give an item name such as "command-palette" (see list_free_items).';
    const items = await freeItems();
    if (!items.some((i) => i.name === n)) return `No free item "${n}". Use list_free_items to see them.`;
    const item = JSON.parse(await getText(`${STORE}/r/${n}.json`));
    const files = (item.files || [])
      .map((f) => `### ${f.target || f.path}\n\`\`\`${(f.target || f.path).split('.').pop()}\n${f.content}\n\`\`\``)
      .join('\n\n');
    return [
      `${item.title} — MIT licence, from ${STORE}`,
      item.description,
      '',
      `Install: npx shadcn@latest add ${STORE}/r/${n}.json   (or: npx motionmart add ${n})`,
      item.dependencies?.length ? `npm dependencies: ${item.dependencies.join(', ')}` : 'No npm dependencies.',
      '',
      files,
    ].join('\n');
  }
  throw Object.assign(new Error(`Unknown tool: ${name}`), { code: -32602 });
}

// JSON-RPC over stdio, one message per line.
function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

async function handle(msg) {
  const { id, method, params } = msg;
  const reply = (result) => id !== undefined && send({ jsonrpc: '2.0', id, result });
  const fail = (code, message) => id !== undefined && send({ jsonrpc: '2.0', id, error: { code, message } });
  try {
    switch (method) {
      case 'initialize':
        return reply({
          protocolVersion: params?.protocolVersion || '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name: 'motionmart', title: 'Motionmart', version: VERSION },
          instructions:
            'Find animated UI packs (components, 3D landing pages, website kits, app UI kits) with search_packs, read one with get_pack, and install free items with get_free_item.',
        });
      case 'ping':
        return reply({});
      case 'tools/list':
        return reply({ tools: TOOLS });
      case 'tools/call':
        try {
          const text = await callTool(params?.name, params?.arguments || {});
          return reply({ content: [{ type: 'text', text }] });
        } catch (e) {
          if (e.code) return fail(e.code, e.message);
          return reply({ content: [{ type: 'text', text: `Error: ${e.message}` }], isError: true });
        }
      case 'resources/list':
        return reply({ resources: [] });
      case 'prompts/list':
        return reply({ prompts: [] });
      default:
        if (method?.startsWith('notifications/')) return;
        return fail(-32601, `Method not found: ${method}`);
    }
  } catch (e) {
    fail(-32603, e.message);
  }
}

let buf = '';
const pending = new Set();
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buf += chunk;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      continue;
    }
    for (const m of Array.isArray(msg) ? msg : [msg]) {
      const p = handle(m);
      pending.add(p);
      p.finally(() => pending.delete(p));
    }
  }
});
// Answer what is still pending, then leave.
process.stdin.on('end', () => Promise.allSettled([...pending]).then(() => process.exit(0)));
