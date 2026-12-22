// Compares the gateway configs with each other and with the services' controllers
// (plan 91, 1.8-87): production once had 32 locations against dev's 56, and nobody saw it
// because only nginx.dev.conf is mounted on a working machine.
//
// Fails when:
//   1. a config routes differently from nginx.dev.conf — a location missing or extra, another
//      service, another order of regex locations, another read timeout or body size;
//   2. a config routes anything under /api/v1/internal — those are service-to-service
//      (1.8-188: the event archive, reset links included, was open to the internet);
//   3. a public route of a controller does not reach its own service through nginx.dev.conf
//      (together with 1: through any of them).
//
// Usage (Node 22.6+): node --experimental-strip-types infrastructure/scripts/check-gateway-routes.mts
// Reads files only. Exit code 1 on any difference.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const REFERENCE = 'nginx.dev.conf';
const COMPARED = ['nginx.prod.conf', 'nginx.conf'];

/** Public controllers no client calls through the gateway, on purpose. */
const NOT_ROUTED = [
  '/api/v1/probes', // a learner's own probe (plan 63): only services make probes so far
];

/** `:entityType/:entityId/tags` and `/shares`: the values of content-service's url-slug-to-entity-type. */
const ENTITY_SLUGS = ['containers', 'lessons', 'vocabulary-lists', 'grammar-rules', 'exercises'];

interface Location {
  modifier: string;
  path: string;
  service: string | null;
  readTimeout: string | null;
  bodySize: string | null;
}

const problems: string[] = [];

function readLocations(file: string): Location[] {
  const text = fs
    .readFileSync(path.join(root, 'infrastructure/nginx', file), 'utf8')
    .replace(/(^|\s)#.*$/gm, '$1');
  const upstreams = new Map(
    [...text.matchAll(/upstream\s+(\w+)\s*\{\s*server\s+([\w-]+)/g)].map((m) => [m[1], m[2]]),
  );
  const locations: Location[] = [];
  // Location bodies hold no nested blocks here; one that does would break the count below.
  for (const [, modifier = '', where, body] of text.matchAll(
    /location\s+(?:(=|~\*?|\^~)\s+)?(\S+)\s*\{([^{}]*)\}/g,
  )) {
    const direct = /proxy_pass\s+http:\/\/([\w-]+)/.exec(body)?.[1];
    const viaVariable = /set\s+\$svc\s+http:\/\/([\w-]+)/.exec(body)?.[1];
    const target = viaVariable ?? direct ?? null;
    locations.push({
      modifier,
      path: where,
      service: target && (upstreams.get(target) ?? target),
      readTimeout: /proxy_read_timeout\s+(\S+);/.exec(body)?.[1] ?? null,
      bodySize: /client_max_body_size\s+(\S+);/.exec(body)?.[1] ?? null,
    });
  }
  const declared = [...text.matchAll(/\blocation\s/g)].length;
  if (declared !== locations.length) {
    throw new Error(`${file}: ${declared} locations declared, ${locations.length} understood`);
  }
  return locations;
}

const nameOf = (l: Location) => `${l.modifier} ${l.path}`.trim();
// Swagger pages are a local convenience, not a route of the platform.
const compared = (all: Location[]) => all.filter((l) => !l.path.startsWith('/api/docs'));

function compare(file: string, reference: Location[], actual: Location[]): void {
  const byName = new Map(actual.map((l) => [nameOf(l), l]));
  for (const expected of reference) {
    const found = byName.get(nameOf(expected));
    byName.delete(nameOf(expected));
    if (!found) {
      problems.push(`${file}: no location ${nameOf(expected)} (${expected.service})`);
      continue;
    }
    for (const key of ['service', 'readTimeout', 'bodySize'] as const) {
      if (found[key] !== expected[key]) {
        problems.push(
          `${file}: ${nameOf(expected)} has ${key} ${found[key]}, ${REFERENCE} has ${expected[key]}`,
        );
      }
    }
  }
  for (const extra of byName.keys()) {
    problems.push(`${file}: location ${extra} is not in ${REFERENCE}`);
  }
  // The first regex that matches wins, so their order is part of the routing.
  const regexes = (all: Location[]) => all.filter((l) => l.modifier.startsWith('~')).map(nameOf);
  const known = new Set(regexes(reference));
  const order = regexes(actual).filter((name) => known.has(name));
  if (order.join('\n') !== regexes(reference).filter((n) => order.includes(n)).join('\n')) {
    problems.push(`${file}: regex locations are in another order than in ${REFERENCE}`);
  }
}

/** nginx's own choice: exact, then the longest prefix unless a regex matches. */
function route(url: string, locations: Location[]): Location | undefined {
  const exact = locations.find((l) => l.modifier === '=' && l.path === url);
  if (exact) return exact;
  const prefix = locations
    .filter((l) => (l.modifier === '' || l.modifier === '^~') && url.startsWith(l.path))
    .sort((a, b) => b.path.length - a.path.length)[0];
  if (prefix?.modifier === '^~') return prefix;
  const regex = locations.find(
    (l) =>
      l.modifier.startsWith('~') &&
      new RegExp(l.path, l.modifier === '~*' ? 'i' : '').test(url),
  );
  return regex ?? prefix;
}

function* sourceFiles(dir: string, suffix: string): Generator<string> {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'dist', 'bin', 'obj', 'generated'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* sourceFiles(full, suffix);
    else if (entry.name.endsWith(suffix)) yield full;
  }
}

/** `()` → [''], `('a')` → ['a'], `(['a', 'b'])` → both; anything else is not a literal. */
function literalPaths(argument: string): string[] | null {
  const text = argument.trim();
  if (text === '') return [''];
  if (!/^\[?\s*(['"`][^'"`$]*['"`]\s*,?\s*)+\]?$/.test(text)) return null;
  return [...text.matchAll(/['"`]([^'"`]*)['"`]/g)].map((m) => m[1]);
}

function controllerRoutes(service: string): Array<{ url: string; file: string }> {
  const routes: Array<{ url: string; file: string }> = [];
  const src = path.join(root, 'services', service, 'src');
  for (const file of sourceFiles(src, '.ts')) {
    if (/\.(spec|test)\.ts$/.test(file)) continue;
    const text = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
    const marks = [
      ...text.matchAll(/^\s*@(Controller|Get|Post|Put|Patch|Delete|All|Sse)\(([^)]*)\)/gm),
    ];
    let bases: string[] = [];
    for (const [, decorator, argument] of marks) {
      const paths = literalPaths(argument);
      if (!paths) {
        problems.push(`${path.relative(root, file)}: cannot read @${decorator}(${argument})`);
      } else if (decorator === 'Controller') {
        bases = paths;
      } else {
        for (const base of bases) {
          for (const own of paths) {
            const joined = [base, own].flatMap((p) => p.split('/')).filter(Boolean);
            const rest = joined.slice(1).map((p) => (p.startsWith(':') ? 'some-id' : p));
            const firsts = joined[0] === ':entityType' ? ENTITY_SLUGS : joined.slice(0, 1);
            for (const first of firsts) {
              const url = ['/api/v1', first, ...rest].join('/');
              routes.push({ url, file: path.relative(root, file) });
            }
          }
        }
      }
    }
  }
  return routes;
}

const reference = compared(readLocations(REFERENCE));
for (const file of COMPARED) compare(file, reference, compared(readLocations(file)));

for (const file of [REFERENCE, ...COMPARED]) {
  for (const location of readLocations(file)) {
    if (location.path.includes('/internal')) {
      problems.push(`${file}: ${nameOf(location)} exposes an internal route`);
    }
  }
}

let checked = 0;
for (const service of fs.readdirSync(path.join(root, 'services'))) {
  if (!fs.existsSync(path.join(root, 'services', service, 'src/main.ts'))) continue; // auth is C#
  for (const { url, file } of controllerRoutes(service)) {
    const isInternal = url.startsWith('/api/v1/internal');
    if (!isInternal && /\/health(\/|$)/.test(url)) continue;
    if (NOT_ROUTED.some((prefix) => url === prefix || url.startsWith(`${prefix}/`))) continue;
    checked += 1;
    const target = route(url, reference)?.service ?? null;
    if (isInternal ? target !== null : target !== service) {
      problems.push(`${url} (${file}) goes to ${target ?? 'nowhere'} through the gateway`);
    }
  }
}

if (problems.length > 0) {
  console.error([...new Set(problems)].join('\n'));
  console.error(`\n${new Set(problems).size} problem(s)`);
  process.exit(1);
}
console.log(
  `ok: ${reference.length} locations the same in ${[REFERENCE, ...COMPARED].join(', ')}; ` +
    `${checked} controller routes reach their service`,
);
