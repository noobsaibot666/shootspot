import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { aspectText, focalText, shotFacts } from './describe';
import { shotPhoto, type Shot, type ShotList } from './shots';

/** Exports only what the member asks for, through the phone's own share sheet. */

const fileName = (s: string) => s.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'shot';

export async function shareShot(shot: Shot, number: number) {
  // Loaded here so the app does not start Skia until something is exported.
  const { captionedImage } = require('./skia') as typeof import('./skia');
  const uri = await captionedImage(
    shotPhoto(shot.id).uri,
    shot,
    [
      `${number}  ${shot.title || focalText(shot)}`,
      [shot.camera, shot.format, aspectText(shot)].join('  ·  '),
      [shot.lens, focalText(shot), `${shot.hDeg.toFixed(1)}° × ${shot.vDeg.toFixed(1)}°`].join(
        '  ·  ',
      ),
    ],
    `${fileName(shot.title || `Shot ${number}`)}.jpg`,
  );
  await Sharing.shareAsync(uri, { mimeType: 'image/jpeg', UTI: 'public.jpeg' });
}

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`).replace(/\n/g, '<br>');

async function printImage(shot: Shot): Promise<string> {
  const image = await ImageManipulator.manipulate(shotPhoto(shot.id).uri)
    .resize({ width: 1000 })
    .renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.75, base64: true });
  return `data:image/jpeg;base64,${saved.base64}`;
}

/** 14 mm in points, the same as in the page style below. */
const MARGIN = 40;

/** A4 shot list: one row per shot, never split across pages. */
export async function shareShotList(list: ShotList, shots: Shot[]) {
  const rows: string[] = [];
  // One at a time: a long list would otherwise hold every decoded photo in memory at once.
  for (const [i, shot] of shots.entries()) {
    const src = await printImage(shot);
    const facts = shotFacts(shot)
      .map(([k, v]) => `<tr><th>${escape(k)}</th><td>${escape(v)}</td></tr>`)
      .join('');
    rows.push(`<section>
      <div class="frame" style="width:${shot.aspect < 1 ? 32 : 55}%;aspect-ratio:${shot.aspect.toFixed(4)}">
        <img src="${src}" style="width:${shot.cover.x * 100}%;height:${shot.cover.y * 100}%">
      </div>
      <div class="text">
        <h2><b>${i + 1}</b> ${escape(shot.title || focalText(shot))}</h2>
        ${shot.note ? `<p>${escape(shot.note)}</p>` : ''}
        <table>${facts}</table>
      </div>
    </section>`);
  }
  const date = new Date().toLocaleDateString(undefined, { dateStyle: 'long' });
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font: 10pt -apple-system, Roboto, Helvetica, sans-serif; color: #111; margin: 0; }
    header { display: flex; justify-content: space-between; align-items: baseline;
      border-bottom: 1.5pt solid #111; padding-bottom: 6pt; }
    h1 { font-size: 18pt; margin: 0; }
    header span, th { color: #666; }
    section { display: flex; gap: 12pt; padding: 10pt 0; border-bottom: .5pt solid #ccc;
      page-break-inside: avoid; break-inside: avoid; }
    .frame { background: #000; display: flex; align-items: center;
      justify-content: center; align-self: flex-start; }
    .text { flex: 1; min-width: 0; }
    h2 { font-size: 11.5pt; margin: 0 0 4pt; }
    h2 b { color: #666; margin-right: 4pt; }
    p { margin: 0 0 6pt; }
    table { border-collapse: collapse; font-size: 8.5pt; }
    th { text-align: left; font-weight: normal; padding: 1pt 8pt 1pt 0; vertical-align: top;
      white-space: nowrap; }
    td { padding: 1pt 0; }
  </style></head><body>
    <header><h1>${escape(list.name)}</h1><span>${escape(date)} · ${shots.length === 1 ? '1 shot' : `${shots.length} shots`}</span></header>
    ${rows.join('\n')}
  </body></html>`;
  const printed = await Print.printToFileAsync({
    html,
    // A4 in points. iOS takes the margins from here; Android reads them from @page above.
    width: 595,
    height: 842,
    margins: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: MARGIN },
  });
  const pdf = new File(Paths.cache, `${fileName(list.name)}.pdf`);
  await new File(printed.uri).move(pdf, { overwrite: true });
  await Sharing.shareAsync(new File(Paths.cache, `${fileName(list.name)}.pdf`).uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: list.name,
  });
}
