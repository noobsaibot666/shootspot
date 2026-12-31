#!/usr/bin/env node
/**
 * Builds packages/shared/src/gear/cameras.json from three open datasets, pinned by commit.
 *
 *   node tools/gear-import.mjs            download and write
 *
 * Priority: OpenSpecs.Video (CC BY 4.0) → Camera-Sensor-Database (MIT) → CameraSensorDatabase
 * (MIT). A later source only fills what an earlier one lacks. Impossible sizes are dropped, and
 * disagreements are written to state/reports/gear-conflicts.md for a person to look at.
 * Only facts used for framing are kept: names and recorded sensor areas in millimetres.
 */
import { writeFile } from 'node:fs/promises';

const RAW = 'https://raw.githubusercontent.com';
const SOURCES = {
  openspecs: `${RAW}/samuelgursky/openspecs-dot-video/581580e0915da1d0d05b986fb651b97b6a66733f/cameras.json`,
  ember: `${RAW}/EmberLightVFX/Camera-Sensor-Database/63977ccf2723a915468b674cadd727e4cb0fc5cb/data/sensors.json`,
  holmes: `${RAW}/perholmes/CameraSensorDatabase/42263f00f7f2a14b18f606e5bdf5ad6b202e98f8/camerasensors.csv`,
};
const OUT = new URL('../packages/shared/src/gear/cameras.json', import.meta.url);
const REPORT = new URL('../state/reports/gear-conflicts.md', import.meta.url);

const BRAND = { 'Blackmagic Design': 'Blackmagic' };
/** Same camera, different spelling. Left: brand + key() of the other sources; right: OpenSpecs. */
const ALIAS = {
  'arri alexa': 'arri alexaclassic',
  'arri alexaplus': 'arri alexaclassic',
  'blackmagic ursacine12k': 'blackmagic ursacine12klf',
  'blackmagic pocketcinemacamera6k(pro/g2)': 'blackmagic pocketcinemacamera6k',
  'red epic': 'red epicmysteriumx',
  'red epicmysteriumx5ks35': 'red epicmysteriumx',
  'red epicw8k': 'red epicwhelium8k',
  'red komodo6kog': 'red komodo6k',
  'red komodox6k': 'red komodox',
  'red raven45k': 'red raven',
  'red scarletmx': 'red scarletx',
  'red scarletw5k': 'red scarletw',
  'red weapondragon6k': 'red weapon6k',
  'red weapondragon6ks35': 'red weapon6k',
  'red weaponhelium8k': 'red helium8ks35',
  'red weaponhelium8ks35': 'red helium8ks35',
  'red weaponmonstro8k': 'red monstro8kvv',
  'red weaponmonstro8kw': 'red monstro8kvv',
  'sony venice2': 'sony venice28k',
};
const key = (brand, model) => {
  const k = `${brand.toLowerCase()} ${model
    .toLowerCase()
    .replace(brand === 'RED' ? /^red / : /^$/, '')
    .replace(/\((dc|au|carbon|2\.5)[^)]*\)/g, '')
    .replace(/\b(eos|pxw|pmw|dsmc2|lumix)\b-?/g, '')
    .replace(/\balpha\b/g, 'a')
    .replace(/\+/g, 'plus')
    .replace(/[^a-z0-9()/[\]]/g, '')}`;
  return ALIAS[k] ?? k;
};

/** Names that mean "the whole sensor". */
const PLAIN = /^(all|standard|native\/3:2)$/i;
const num = (v) => (v === '' || v == null ? NaN : Number(v));
const round = (n) => Math.round(n * 100) / 100;
const plausible = (w, h) => w >= 2 && w <= 75 && h >= 1.5 && h <= 60 && w / h > 0.85 && w / h < 3.2;

const dropped = [];
const conflicts = [];
/** key → { b: brand, m: model, s: source, f: [{ n, w, h, a? }] }; a: assumed full sensor. */
const cameras = new Map();

function addFormat(cam, name, w, h, assumed = false) {
  if (!plausible(w, h)) {
    dropped.push(`${cam.b} ${cam.m} · ${name}: ${w} × ${h} mm`);
    return;
  }
  const same = cam.f.find((f) => Math.abs(f.w - w) < 0.06 && Math.abs(f.h - h) < 0.06);
  if (same) return;
  const film = cam.b === 'Film';
  if (film && name === 'Full sensor') name = 'Full frame';
  if (cam.f.some((f) => f.n === name)) name += ` (${round(w)} × ${round(h)} mm)`;
  cam.f.push({ n: name, w: round(w), h: round(h), ...(assumed && !film && { a: 1 }) });
}

async function load(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.text();
}
const [openspecs, ember, holmes] = await Promise.all(Object.values(SOURCES).map(load));

for (const c of JSON.parse(openspecs).cameras) {
  const brand = BRAND[c.manufacturer] ?? c.manufacturer;
  const model = c.model.replace(/ \((DC|Carbon)[^)]*\)/g, '').replace(/^RED /, '');
  const cam = { b: brand, m: model, s: 'openspecs', f: [] };
  const { widthMm: sw, heightMm: sh, photosites } = c.sensor;
  for (const m of c.modes ?? []) {
    if (m.offSpeed) continue;
    if (m.areaMm?.[0] && m.areaMm?.[1]) {
      const label = m.mode.replace(/ (XAVC|ProRes|Apple|REDCODE|H\.26).*$/, '');
      addFormat(cam, label, m.areaMm[0], m.areaMm[1]);
    } else if (brand === 'RED' && m.codec === 'REDCODE RAW' && sw && photosites?.[0]) {
      // R3D is recorded pixel for pixel, so the recorded area is its share of the photosites.
      const [w, h] = [(m.width / photosites[0]) * sw, (m.height / photosites[1]) * sh];
      if (w <= sw * 1.01 && h <= sh * 1.01) addFormat(cam, m.mode, w, h);
    }
  }
  if (sw && sh) addFormat(cam, 'Full sensor', sw, sh, cam.f.length === 0);
  cameras.set(key(brand, model), cam);
}

function merge(source, brand, model, formats) {
  const k = key(brand, model);
  const known = cameras.get(k);
  const good = formats.filter(([, w]) => Number.isFinite(w));
  if (!good.length) return;
  if (!known) {
    const cam = { b: brand, m: model, s: source, f: [] };
    const only = good.length === 1;
    for (const [n, w, h] of good) {
      const plain = PLAIN.test(n);
      addFormat(cam, plain ? 'Full sensor' : n, w, h, only && plain);
    }
    if (cam.f.length) cameras.set(k, cam);
    return;
  }
  const widest = Math.max(...known.f.map((f) => f.w), 0);
  const theirs = Math.max(...good.filter(([, w, h]) => plausible(w, h)).map(([, w]) => w), 0);
  if (widest && theirs && Math.abs(theirs - widest) / widest > 0.02)
    conflicts.push([`${known.b} ${known.m}`, known.s, widest, source, theirs]);
  // Fill named recording formats when the better source only knows the sensor size.
  const bare = known.f.every((f) => f.a) || !known.f.length;
  if (!bare) return;
  for (const [n, w, h] of good) {
    if (known.f.length && w > widest * 1.02) continue;
    const plain = PLAIN.test(n);
    if (plain && known.f.length) continue;
    addFormat(known, plain ? 'Full sensor' : n, w, h, plain);
  }
}

for (const [brand, models] of Object.entries(JSON.parse(ember)))
  for (const [model, c] of Object.entries(models))
    merge(
      'ember',
      brand,
      model,
      Object.entries(c['sensor dimensions']).map(([n, d]) => [
        n,
        num(d.mm.width),
        num(d.mm.height),
      ]),
    );

const byCamera = new Map();
for (const line of holmes.trim().split(/\r?\n/).slice(1)) {
  const [brand, model, format, w, h] = line.split(',');
  if (brand === 'CMOS' || brand === 'Still') continue; // generic sizes live in generic.ts
  const id = `${brand},${model}`;
  if (!byCamera.has(id)) byCamera.set(id, []);
  byCamera.get(id).push([format, num(w), num(h)]);
}
for (const [id, formats] of byCamera) merge('holmes', ...id.split(','), formats);

const list = [...cameras.values()]
  .filter((c) => c.f.length)
  .map((c) => ({ ...c, f: c.f.sort((x, y) => y.w - x.w || y.h - x.h) }))
  .sort((x, y) => x.b.localeCompare(y.b, 'en') || x.m.localeCompare(y.m, 'en', { numeric: true }));
const missing = [...cameras.values()].filter((c) => !c.f.length).map((c) => `${c.b} ${c.m}`);

await writeFile(OUT, `[\n${list.map((c) => JSON.stringify(c)).join(',\n')}\n]\n`);
await writeFile(
  REPORT,
  `# Camera data: conflicts between sources

Written by \`tools/gear-import.mjs\`. The first source wins; check a row against the manufacturer
before changing anything. Many differences are the full sensor versus the recorded area.

| Camera | Used | Width (mm) | Other source | Width (mm) |
| --- | --- | --- | --- | --- |
${conflicts.map((c) => `| ${c.join(' | ')} |`).join('\n')}

## Dropped: impossible size

${dropped.map((d) => `- ${d}`).join('\n') || 'None.'}

## Left out: no sensor size in any source

${missing.map((d) => `- ${d}`).join('\n') || 'None.'}
`,
);
console.log(
  `${list.length} cameras, ${list.reduce((n, c) => n + c.f.length, 0)} formats, ` +
    `${conflicts.length} conflicts, ${dropped.length} dropped, ${missing.length} without a size`,
);
