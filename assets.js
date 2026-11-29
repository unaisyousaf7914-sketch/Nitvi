// Free online assets (main process): photos from Openverse, CC0 3D models from Poly Haven.
// Everything is downloaded into <media folder>/Assets so it works offline afterwards.
const fs = require('fs');
const path = require('path');

const UA = { 'User-Agent': 'Nitvi-Editor/0.1 (desktop app)' };
const get = async (url, type = 'json') => {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`HTTP ${r.status} from ${new URL(url).host}`);
  return type === 'json' ? r.json() : type === 'text' ? r.text() : Buffer.from(await r.arrayBuffer());
};
const safe = (s) => String(s || 'asset').replace(/[<>:"/\\|?*\x00-\x1f]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 60) || 'asset';
async function dataUrl(url) {
  try {
    const r = await fetch(url, { headers: UA });
    if (!r.ok) return null;
    const type = r.headers.get('content-type') || 'image/jpeg';
    return `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
  } catch (e) { return null; }
}
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}

async function searchImages(q, page = 1, cc0) {
  const u = new URL('https://api.openverse.org/v1/images/');
  u.searchParams.set('q', q || 'nature');
  u.searchParams.set('page', String(page));
  u.searchParams.set('page_size', '24');
  if (cc0) u.searchParams.set('license', 'cc0,pdm'); else u.searchParams.set('license_type', 'commercial');
  const j = await get(u.toString());
  const items = (j.results || []).map((r) => ({ id: r.id, title: r.title || 'Untitled', creator: r.creator || 'Unknown', license: (r.license || '').toUpperCase() + (r.license_version ? ' ' + r.license_version : ''), licenseUrl: r.license_url, landing: r.foreign_landing_url, url: r.url, w: r.width, h: r.height }));
  await pool(items, 8, async (it) => { it.thumb = await dataUrl(`https://api.openverse.org/v1/images/${it.id}/thumb/`); });
  return { items: items.filter((i) => i.thumb), pages: j.page_count || 1 };
}

let modelList = null;
async function searchModels(q) {
  if (!modelList) {
    const j = await get('https://api.polyhaven.com/assets?t=models');
    modelList = Object.entries(j).map(([id, a]) => ({ id, title: a.name, tags: [...(a.tags || []), ...(a.categories || [])].join(' ').toLowerCase(), date: a.date_published || 0, polycount: a.polycount }));
    modelList.sort((a, b) => b.date - a.date);
  }
  const s = String(q || '').toLowerCase().trim();
  const hits = modelList.filter((m) => !s || m.title.toLowerCase().includes(s) || m.tags.includes(s)).slice(0, 36).map((m) => ({ ...m, license: 'CC0', creator: 'Poly Haven' }));
  await pool(hits, 8, async (it) => { it.thumb = await dataUrl(`https://cdn.polyhaven.com/asset_img/thumbs/${it.id}.png?width=220&height=220`); });
  return { items: hits };
}

async function downloadImage(root, it) {
  const dir = path.join(root, 'Assets', 'Images');
  fs.mkdirSync(dir, { recursive: true });
  const buf = await get(it.url, 'buffer');
  let ext = (path.extname(new URL(it.url).pathname) || '.jpg').toLowerCase();
  if (!['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp'].includes(ext)) ext = '.jpg';
  const file = path.join(dir, `${safe(it.title)} (${String(it.id).slice(0, 8)})${ext}`);
  fs.writeFileSync(file, buf);
  // keep the credit next to the picture (needed for CC BY / BY-SA)
  fs.writeFileSync(file + '.credit.txt', `"${it.title}" by ${it.creator}\nLicense: ${it.license} ${it.licenseUrl || ''}\nSource: ${it.landing || it.url}\n`, 'utf8');
  return file;
}

async function downloadModel(root, id, onProgress) {
  const files = await get(`https://api.polyhaven.com/files/${encodeURIComponent(id)}`);
  const res = files.gltf && (files.gltf['1k'] || files.gltf['2k'] || Object.values(files.gltf)[0]);
  if (!res || !res.gltf) throw new Error('This model has no glTF download');
  const dir = path.join(root, 'Assets', 'Models', safe(id));
  fs.mkdirSync(dir, { recursive: true });
  const main = path.join(dir, safe(id) + '.gltf');
  const inc = Object.entries(res.gltf.include || {});
  let done = 0;
  fs.writeFileSync(main, await get(res.gltf.url, 'buffer'));
  await pool(inc, 4, async ([rel, f]) => {
    const target = path.join(dir, ...rel.split('/').filter((p) => p && p !== '..'));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, await get(f.url, 'buffer'));
    onProgress && onProgress(++done / inc.length);
  });
  fs.writeFileSync(path.join(dir, 'credit.txt'), `${id} from Poly Haven (https://polyhaven.com/a/${id})\nLicense: CC0 (public domain)\n`, 'utf8');
  return main;
}

module.exports = { searchImages, searchModels, downloadImage, downloadModel };
