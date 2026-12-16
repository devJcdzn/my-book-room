import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const asset = path => fileURLToPath(new URL('../' + path, import.meta.url));
import sharp from 'sharp';
import config from '../config.js';

const template = readFileSync(asset('open-app.html'), 'utf8');
const { supabaseUrl: url } = config;
const apikey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const headers = { apikey, ...(apikey?.startsWith('eyJ') ? { Authorization: 'Bearer ' + apikey } : {}) };
const origin = 'https://www.nooklyapp.site';
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

// Mirror the profile editions and the garden surfaces used in the app.
const editions = {
  default: ['#F6EFE5', '#32251F', '#536149'],
  night: ['#161F2C', '#FFF2DA', '#EAC584'],
  bound: ['#411E28', '#FFF2DA', '#F0CB91'],
  notebook: ['#F9F1E2', '#31281E', '#465B3E'],
  gold: ['#F5F5F4', '#29251F', '#79510E'],
  goldDark: ['#191A1C', '#FFF9EF', '#F1CC80'],
};
const garden = {
  day: ['#303E29', '#FFF8E8', '#DFEEC1'],
  sunset: ['#413222', '#FFF8E8', '#FFDB9B'],
  night: ['#192D37', '#FFF8E8', '#C9E7DF'],
};

function catalogUrl(value) {
  if (!value) return;
  const cover = new URL(value);
  if (cover.origin === 'https://covers.openlibrary.org' &&
      /^\/b\/(id\/\d{1,12}|isbn\/[\dXx]{10,13}|olid\/OL\d+M)-[SML]\.jpg$/.test(cover.pathname)) {
    return cover.origin + cover.pathname + '?default=false';
  }
  const id = cover.searchParams.get('id');
  if (['https://books.google.com', 'https://books.googleusercontent.com'].includes(cover.origin) &&
      cover.pathname === '/books/content' && /^[\w-]{1,64}$/.test(id ?? '')) {
    return 'https://books.google.com/books/content?id=' + id + '&printsec=frontcover&img=1&zoom=1';
  }
}

async function artwork(person, room) {
  const path = room ? person.snapshot : person.book?.scan;
  const bucket = room ? 'room-previews' : 'book-textures';
  for (const stored of [true, false]) {
    try {
      if (stored && !/^[a-f0-9-]{36}\/[\w-]+\.jpg$/.test(path)) continue;
      const source = stored ? url + '/storage/v1/object/authenticated/' + bucket + '/' + path
        : catalogUrl(person.book?.cover);
      if (!source) continue;
      const response = await fetch(source, {
        headers: stored ? headers : {}, redirect: 'error', signal: AbortSignal.timeout(2500),
      });
      if (!response.ok || Number(response.headers.get('content-length')) > 6000000) continue;
      const data = await response.arrayBuffer();
      if (data.byteLength > 6000000) continue;
      const image = sharp(data, { limitInputPixels: 16000000 });
      const { width, height, format } = await image.metadata();
      if (width < 30 || height < 30 || !['jpeg','webp','png'].includes(format)) continue;
      return await image.rotate().resize(900, 900, { fit: 'inside', withoutEnlargement: true }).png().toBuffer();
    } catch {
      // A missing scan can still have a catalog cover.
    }
  }
}

async function label(value, size, color, top, width = 540, height = 90, center) {
  const text = '<span foreground="' + color + '">' + escape(value) + '</span>';
  const { data: input, info } = await sharp({ text: {
    text, font: (size === 76 || size === 42 ? 'Playfair Display, serif ' : 'sans ') + size, fontfile: asset('assets/playfair-display.ttf'),
    rgba: true, align: center ? 'centre' : 'left',
  } }).resize({ width, height, fit: 'inside', withoutEnlargement: true }).png().toBuffer({ resolveWithObject: true });
  return { input, left: center ? Math.round(center - info.width / 2) : 68, top };
}

function twoLines(value, limit) {
  const clean = value.trim().replace(/\s+/g, ' ');
  const split = clean.length > limit ? clean.indexOf(' ', Math.floor(clean.length / 2) - 3) : -1;
  return split > 0 ? clean.slice(0, split) + '\n' + clean.slice(split + 1) : clean;
}

async function card(person, handle, room) {
  const palette = room ? garden[person.ambience] ?? garden.day : editions[person.theme] ?? editions.default;
  const [base, ink, accent] = palette;
  const art = await artwork(person, room);
  const name = twoLines(person.name.trim() || handle, 16);
  const layers = [];
  if (art) {
    const blur = await sharp(art).resize(1200, 630).modulate({ saturation: 1.4 }).blur(32).png().toBuffer();
    const wash = Buffer.from(`<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="fade"><stop stop-color="${base}"/><stop offset=".35" stop-color="${base}" stop-opacity=".96"/><stop offset=".81" stop-color="${base}" stop-opacity=".18"/></linearGradient>
        <linearGradient id="shade" x2="0" y2="1"><stop offset=".56" stop-opacity=".06"/><stop offset="1" stop-opacity=".86"/></linearGradient>
      </defs>
      <rect width="1200" height="630" fill="url(#shade)"/><rect width="1200" height="630" fill="url(#fade)"/>
    </svg>`);
    layers.push({ input: blur }, { input: wash });
    const size = room ? 550 : 370;
    const { data: input, info } = await sharp(art).resize(room ? size : 320, size, { fit: 'inside' })
      .png().toBuffer({ resolveWithObject: true });
    const radius = room ? 34 : 12;
    const mask = Buffer.from(`<svg width="${info.width}" height="${info.height}"><rect width="100%" height="100%" rx="${radius}" fill="white"/></svg>`);
    const rounded = await sharp(input).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
    layers.push({ input: rounded, left: 890 - Math.floor(info.width / 2), top: room ? 40 : 48 });
  } else {
    if (room) {
      const finish = ['botanic','atelier','library','observatory','teahouse'].includes(person.finish)
        ? person.finish : 'isometric';
      layers.push({ input: await sharp(asset('assets/wall-finishes/' + finish + '.webp')).resize(540, 630, { fit: 'fill' }).png().toBuffer(),
        left: 660, top: 0 });
    }
    const illustration = room ? 'assets/niko-room-cozy.webp' : 'assets/3d/book-stack.webp';
    const input = await sharp(asset(illustration)).resize(420, 380, { fit: 'contain', background: 'transparent' }).png().toBuffer();
    layers.push({ input, left: room ? 720 : 680, top: person.book ? 40 : 125 });
  }
  layers.push(
    await label('nookly', 44, accent, 55),
    await label(room ? 'Cantinho de' : 'Perfil de', 38, accent, 200),
    await label(name, 76, ink, 265, 525, 155),
    await label('@' + handle, 40, accent, name.includes('\n') ? 460 : 395),
  );
  if (person.book?.title) {
    const title = twoLines(person.book.title.slice(0, 76), 23);
    layers.push(await label(title, 42, art ? '#FFF8E8' : ink, 445, 520, 83, 890));
    if (person.book.author?.trim()) layers.push(await label(person.book.author.trim(), 30,
      art ? '#FFF8E8' : ink, title.includes('\n') ? 551 : 511, 510, 40, 890));
  }
  return sharp({ create: { width: 1200, height: 630, channels: 3, background: base } })
    .composite(layers).jpeg({ quality: 88 }).toBuffer();
}

export default async function preview(req, res) {
  const image = req.query.image === '1';
  const fallback = () => image
    ? res.setHeader('Content-Type', 'image/jpeg').end(readFileSync(asset('assets/nookly-share-card.jpg')))
    : res.setHeader('Content-Type', 'text/html; charset=utf-8').end(template);
  res.setHeader('Cache-Control', 'private, no-store');
  const match = /^@([a-z0-9._-]{2,32})(\/room)?\/?$/i.exec(req.query.path);
  if (!match || !apikey) return fallback();
  const handle = match[1].toLowerCase();
  const room = Boolean(match[2]);
  try {
    const response = await fetch(url + '/rest/v1/rpc/community_preview', {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle, room }), signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return fallback();
    const person = await response.json();
    if (!person?.name) return fallback();
    if (image) {
      const jpeg = await card(person, handle, room);
      return res.setHeader('Content-Type', 'image/jpeg').end(jpeg);
    }
    const path = '@' + handle + (room ? '/room' : '');
    const title = (room ? 'Cantinho de ' : 'Perfil de ') + escape(person.name) + ' (@' + handle + ') · Nookly';
    const description = person.book?.title
      ? 'Lendo ' + escape(person.book.title) + (person.book.author ? ', de ' + escape(person.book.author) : '') + '.'
      : (room ? 'Visite o cantinho de leitura de ' : 'Conheça o perfil de ') + escape(person.name) + ' no Nookly.';
    const html = template
      .replaceAll('Veja perfis, cantinhos de leitura e bibliotecas da comunidade direto no Nookly para iOS e Android.', () => description)
      .replaceAll('Abrir no Nookly · Comunidade de leitura', () => title)
      .replaceAll(origin + '/assets/nookly-share-card.jpg', origin + '/api/preview?image=1&amp;path=' + path)
      .replace('<meta property="og:type"', '<meta property="og:url" content="' + origin + '/app/' + path + '" />\n  <meta property="og:type"');
    return res.setHeader('Content-Type', 'text/html; charset=utf-8').end(html);
  } catch (error) {
    console.warn('Preview unavailable', error.name);
    return fallback();
  }
}
