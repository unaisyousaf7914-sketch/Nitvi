// Nitvi - main process
const { app, BrowserWindow, ipcMain, dialog, protocol, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { Readable } = require('stream');
const ff = require('./ffmpeg');
const assets = require('./assets');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true, bypassCSP: true }
  }
]);

const MIME = {
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/mp4', '.webm': 'video/webm', '.mkv': 'video/webm',
  '.ogv': 'video/ogg', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
  '.aac': 'audio/aac', '.flac': 'audio/flac', '.opus': 'audio/ogg', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp'
};

// Serve local media files with HTTP range support so <video> can seek and WebGL can read frames (CORS).
function registerMediaProtocol() {
  protocol.handle('media', async (request) => {
    try {
      const url = new URL(request.url);
      const filePath = decodeURIComponent(url.pathname.slice(1));
      const stat = fs.statSync(filePath);
      const size = stat.size;
      const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
      const headers = {
        'Content-Type': type,
        'Accept-Ranges': 'bytes',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-cache'
      };
      const range = request.headers.get('range');
      if (range) {
        const m = range.match(/bytes=(\d*)-(\d*)/);
        let start = m && m[1] ? parseInt(m[1], 10) : 0;
        let end = m && m[2] ? parseInt(m[2], 10) : size - 1;
        if (end >= size) end = size - 1;
        if (start > end) start = 0;
        const stream = fs.createReadStream(filePath, { start, end });
        return new Response(Readable.toWeb(stream), {
          status: 206,
          headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) }
        });
      }
      const stream = fs.createReadStream(filePath);
      return new Response(Readable.toWeb(stream), { status: 200, headers: { ...headers, 'Content-Length': String(size) } });
    } catch (e) {
      return new Response('Not found', { status: 404 });
    }
  });
}

let win;
let exportJob = null;

function send(channel, ...args) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, ...args);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1600,
    height: 950,
    minWidth: 1100,
    minHeight: 680,
    backgroundColor: '#16171b',
    title: 'Nitvi',
    icon: path.join(__dirname, 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false
    }
  });
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  // allow the camera (Picture Lab / Media Pool "Take a photo"); nothing else
  win.webContents.session.setPermissionRequestHandler((_wc, perm, cb, details) => cb(perm === 'media' && !(details.mediaTypes || []).includes('audio')));
  win.webContents.session.setPermissionCheckHandler((_wc, perm) => perm === 'media');
  if (process.env.NITVI_SELFTEST) selfTest(win);
  win.on('close', (e) => {
    if (win.__forceClose) return;
    e.preventDefault();
    send('app:request-close');
  });
  buildMenu();
}

function buildMenu() {
  const isMac = process.platform === 'darwin';
  const cmd = (c) => () => send('menu', c);
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    {
      label: 'File',
      submenu: [
        { label: 'Home (Projects)', accelerator: 'CmdOrCtrl+Shift+H', click: cmd('home') },
        { label: 'New Project', accelerator: 'CmdOrCtrl+N', click: cmd('new') },
        { label: 'Open Project...', accelerator: 'CmdOrCtrl+O', click: cmd('open') },
        { label: 'Save Project', accelerator: 'CmdOrCtrl+S', click: cmd('save') },
        { label: 'Save Project As...', accelerator: 'CmdOrCtrl+Shift+S', click: cmd('saveAs') },
        { type: 'separator' },
        { label: 'Import Media...', accelerator: 'CmdOrCtrl+I', click: cmd('import') },
        { label: 'Import Folder...', accelerator: 'CmdOrCtrl+Shift+I', click: cmd('importFolder') },
        { label: 'Project Settings...', click: cmd('settings') },
        { type: 'separator' },
        { label: 'Export / Deliver...', accelerator: 'CmdOrCtrl+E', click: cmd('deliver') },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { label: 'Undo', accelerator: 'CmdOrCtrl+Z', click: cmd('undo') },
        { label: 'Redo', accelerator: 'CmdOrCtrl+Shift+Z', click: cmd('redo') },
        { type: 'separator' },
        { label: 'Cut', accelerator: 'CmdOrCtrl+X', click: cmd('cut') },
        { label: 'Copy', accelerator: 'CmdOrCtrl+C', click: cmd('copy') },
        { label: 'Paste', accelerator: 'CmdOrCtrl+V', click: cmd('paste') },
        { label: 'Select All', accelerator: 'CmdOrCtrl+A', click: cmd('selectAll') }
      ]
    },
    {
      label: 'Timeline',
      submenu: [
        { label: 'Split at Playhead', accelerator: 'CmdOrCtrl+B', click: cmd('split') },
        { label: 'Ripple Delete', accelerator: 'Shift+Delete', click: cmd('rippleDelete') },
        { label: 'Link / Unlink Clips', accelerator: 'CmdOrCtrl+L', click: cmd('toggleLink') },
        { label: 'Add Video Track', click: cmd('addVideoTrack') },
        { label: 'Add Audio Track', click: cmd('addAudioTrack') },
        { label: 'Add Title', accelerator: 'CmdOrCtrl+T', click: cmd('addTitle') },
        { label: 'Add Solid Color', click: cmd('addSolid') },
        { type: 'separator' },
        { label: 'Add Subtitle at Playhead', click: cmd('addSubtitle') },
        { label: 'Import Subtitles (.srt/.vtt)...', click: cmd('importSubs') },
        { label: 'Export Subtitles (.srt)...', click: cmd('exportSubs') },
        { type: 'separator' },
        { label: 'Add Marker', click: cmd('marker') }
      ]
    },
    {
      label: 'View',
      submenu: [
        { label: 'Media Page', click: cmd('page:media') },
        { label: 'Edit Page', click: cmd('page:edit') },
        { label: 'Fusion Page', click: cmd('page:fusion') },
        { label: '3D Page', click: cmd('page:3d') },
        { type: 'separator' },
        { label: 'Picture Lab', accelerator: 'CmdOrCtrl+Shift+P', click: cmd('pictureLab') },
        { label: 'Design Lab', click: cmd('designLab') },
        { label: 'Animation Lab', click: cmd('animLab') },
        { label: 'Cartoon Lab', click: cmd('cartoonLab') },
        { label: 'Project Maker', click: cmd('projectMaker') },
        { label: '3D Modeling Lab', click: cmd('lab3d') },
        { label: 'Color Page', click: cmd('page:color') },
        { label: 'Audio Page', click: cmd('page:audio') },
        { label: 'Deliver Page', click: cmd('page:deliver') },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        { role: 'toggleDevTools' }
      ]
    },
    {
      label: 'Help',
      submenu: [
        { label: 'Nitvi Guide (F1)', click: cmd('guide') },
        { label: 'Keyboard Shortcuts', click: cmd('shortcuts') },
        { label: 'Nitvi on GitHub', click: () => shell.openExternal('https://github.com/unaisyousaf7914-sketch/Nitvi') }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// Developer self-test: NITVI_SELFTEST=<script.js> runs a script in the page and can save screenshots.
function selfTest(w) {
  w.webContents.on('console-message', (_e, level, message) => console.log(`[page:${level}] ${message}`));
  w.webContents.once('did-finish-load', async () => {
    ipcMain.handle('test:shot', async (_e, file) => {
      const img = await w.webContents.capturePage();
      fs.writeFileSync(file, img.toPNG());
      return file;
    });
    ipcMain.handle('test:quit', () => { w.__forceClose = true; app.quit(); });
    const script = fs.readFileSync(process.env.NITVI_SELFTEST, 'utf8');
    setTimeout(() => w.webContents.executeJavaScript(script).catch((e) => console.log('[selftest error]', e.message)), 1500);
  });
}

// ---------- Default folders ----------
// Windows: C:\Nitvi\media   macOS: ~/Nitvi/media  (created automatically)
let mediaDir = null;
function defaultDir() {
  if (mediaDir) return mediaDir;
  const candidates = process.platform === 'win32'
    ? ['C:\\Nitvi\\media', path.join(app.getPath('documents'), 'Nitvi', 'media')]
    : [path.join(app.getPath('home'), 'Nitvi', 'media')];
  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.accessSync(dir, fs.constants.W_OK);
      mediaDir = dir;
      return dir;
    } catch (e) { /* try next */ }
  }
  mediaDir = app.getPath('documents');
  return mediaDir;
}
const inDefault = (name) => path.join(defaultDir(), name);

// ---------- IPC ----------
const proxyDir = () => path.join(defaultDir(), 'Optimized Media');

ipcMain.handle('app:defaultDir', () => defaultDir());

ipcMain.handle('export:defaultPath', (_e, name, ext) => {
  const base = String(name || 'Nitvi Export').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'Nitvi Export';
  let p = inDefault(`${base}.${ext}`);
  for (let i = 2; fs.existsSync(p); i++) p = inDefault(`${base} ${i}.${ext}`);
  return p;
});

// Profile picture: copy the chosen image into the app's data folder
ipcMain.handle('profile:chooseAvatar', async (_e, userId) => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Choose profile picture', properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'] }]
  });
  if (r.canceled) return null;
  const dir = path.join(app.getPath('userData'), 'profiles');
  fs.mkdirSync(dir, { recursive: true });
  const safeId = String(userId).replace(/[^a-z0-9_-]/gi, '');
  const out = path.join(dir, `${safeId}${path.extname(r.filePaths[0]).toLowerCase()}`);
  for (const f of fs.readdirSync(dir)) if (f.startsWith(safeId + '.')) fs.unlinkSync(path.join(dir, f));
  fs.copyFileSync(r.filePaths[0], out);
  return out;
});

// Projects saved in the default folder (for the home screen)
ipcMain.handle('projects:list', async () => {
  const dir = defaultDir();
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    if (!name.toLowerCase().endsWith('.nitvi')) continue;
    const p = path.join(dir, name);
    try {
      const st = fs.statSync(p);
      const json = JSON.parse(fs.readFileSync(p, 'utf8'));
      out.push({
        path: p, name: json.name || name.replace(/\.nitvi$/i, ''), modified: st.mtimeMs,
        width: json.settings && json.settings.width, height: json.settings && json.settings.height, fps: json.settings && json.settings.fps,
        clips: (json.clips || []).length, thumb: json.thumb || null, owner: json.owner || null
      });
    } catch (e) { /* skip broken files */ }
  }
  return out;
});

ipcMain.handle('project:openPath', async (_e, p) => {
  try { return { path: p, json: fs.readFileSync(p, 'utf8') }; } catch (e) { return null; }
});

ipcMain.handle('project:statPath', async (_e, p) => {
  try { return fs.statSync(p).mtimeMs; } catch (e) { return null; }
});

ipcMain.handle('project:uniquePath', async (_e, name) => {
  const base = (name || 'Untitled Project').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'Untitled Project';
  let p = inDefault(base + '.nitvi');
  for (let i = 2; fs.existsSync(p); i++) p = inDefault(`${base} ${i}.nitvi`);
  return p;
});

ipcMain.handle('project:delete', async (_e, p) => {
  try { await shell.trashItem(p); return true; } catch (e) { return false; }
});

ipcMain.handle('dialog:importMedia', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Import Media', defaultPath: defaultDir(),
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Media', extensions: ['mp4', 'mov', 'm4v', 'mkv', 'webm', 'avi', 'mxf', 'mts', 'm2ts', 'wmv', 'flv', 'mpg', 'mpeg', '3gp', 'ts',
        'mp3', 'wav', 'aac', 'm4a', 'flac', 'ogg', 'opus', 'aif', 'aiff', 'wma',
        'png', 'jpg', 'jpeg', 'bmp', 'gif', 'webp', 'tif', 'tiff'] },
      { name: 'All Files', extensions: ['*'] }
    ]
  });
  return r.canceled ? [] : r.filePaths;
});

const MEDIA_EXT = new Set(['.mp4', '.mov', '.m4v', '.mkv', '.webm', '.avi', '.mxf', '.mts', '.m2ts', '.wmv', '.flv', '.mpg', '.mpeg', '.3gp', '.ts',
  '.mp3', '.wav', '.aac', '.m4a', '.flac', '.ogg', '.opus', '.aif', '.aiff', '.wma', '.png', '.jpg', '.jpeg', '.bmp', '.gif', '.webp', '.tif', '.tiff']);

ipcMain.handle('dialog:importFolder', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Import Folder', defaultPath: defaultDir(), properties: ['openDirectory'] });
  if (r.canceled) return [];
  const out = [];
  const walk = (dir, depth) => {
    if (depth > 6 || out.length > 2000) return;
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const e of entries) {
      if (e.name.startsWith('.')) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== 'Optimized Media') walk(p, depth + 1); }
      else if (MEDIA_EXT.has(path.extname(e.name).toLowerCase())) out.push(p);
    }
  };
  walk(r.filePaths[0], 0);
  return out.sort();
});

ipcMain.handle('media:probe', async (_e, file) => {
  const info = await ff.probe(file);
  info.needsProxy = ff.needsProxy(info);
  return info;
});

ipcMain.handle('media:proxy', async (_e, info, id) => {
  return ff.makeProxy(info, proxyDir(), (p) => send('media:proxy-progress', id, p));
});

ipcMain.handle('media:stabilize', async (_e, info, smoothing, id) => {
  return ff.stabilize(info, path.join(defaultDir(), 'Stabilized Media'), smoothing, (p) => send('media:proxy-progress', id, p));
});
ipcMain.handle('media:cancelStabilize', () => ff.cancelStabilize());
ipcMain.handle('media:editProxy', async (_e, info, width, id) => {
  return ff.makeEditProxy(info, path.join(defaultDir(), 'Proxy Media'), width, (p) => send('media:proxy-progress', id, p));
});

ipcMain.handle('media:exists', async (_e, file) => fs.existsSync(file));

ipcMain.handle('dialog:openLut', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Load 3D LUT', defaultPath: defaultDir(), filters: [{ name: 'Cube LUT', extensions: ['cube'] }], properties: ['openFile'] });
  if (r.canceled) return null;
  return { path: r.filePaths[0], name: path.basename(r.filePaths[0]), text: fs.readFileSync(r.filePaths[0], 'utf8') };
});

ipcMain.handle('file:readText', async (_e, file) => {
  try { return fs.readFileSync(file, 'utf8'); } catch (e) { return null; }
});

ipcMain.handle('project:save', async (_e, json, filePath) => {
  let target = filePath;
  if (!target) {
    const r = await dialog.showSaveDialog(win, { title: 'Save Project', defaultPath: inDefault('Untitled.nitvi'), filters: [{ name: 'Nitvi Project', extensions: ['nitvi'] }] });
    if (r.canceled) return null;
    target = r.filePath;
  }
  fs.writeFileSync(target, json, 'utf8');
  return target;
});

ipcMain.handle('project:open', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Open Project', defaultPath: defaultDir(), filters: [{ name: 'Nitvi Project', extensions: ['nitvi', 'json'] }], properties: ['openFile'] });
  if (r.canceled) return null;
  return { path: r.filePaths[0], json: fs.readFileSync(r.filePaths[0], 'utf8') };
});

ipcMain.handle('dialog:exportPath', async (_e, defName, ext) => {
  const r = await dialog.showSaveDialog(win, { title: 'Export', defaultPath: inDefault(defName), filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
  return r.canceled ? null : r.filePath;
});

const picturesDir = () => { const d = path.join(defaultDir(), 'Pictures'); fs.mkdirSync(d, { recursive: true }); return d; };
ipcMain.handle('lab:openImages', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Add Photos', defaultPath: defaultDir(), properties: ['openFile', 'multiSelections'], filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'] }] });
  return r.canceled ? [] : r.filePaths;
});
ipcMain.handle('lab:export', async (_e, dataUrl, name, ext) => {
  const safe = String(name || 'Picture').replace(/[<>:"/\\|?*]+/g, '_').slice(0, 80) || 'Picture';
  let target = path.join(picturesDir(), safe + '.' + ext), i = 2;
  while (fs.existsSync(target)) target = path.join(picturesDir(), safe + ' (' + i++ + ').' + ext);
  fs.writeFileSync(target, Buffer.from(String(dataUrl).split(',')[1], 'base64'));
  return target;
});
ipcMain.handle('lab:saveDesign', async (_e, json, current, name) => {
  let target = current;
  if (!target) {
    const r = await dialog.showSaveDialog(win, { title: 'Save Design', defaultPath: path.join(picturesDir(), (name || 'Design') + '.nitvipic'), filters: [{ name: 'Nitvi design', extensions: ['nitvipic'] }] });
    if (r.canceled) return null;
    target = r.filePath;
  }
  fs.writeFileSync(target, json, 'utf8');
  return target;
});
ipcMain.handle('lab:openDesign', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Open Design', defaultPath: picturesDir(), properties: ['openFile'], filters: [{ name: 'Nitvi design', extensions: ['nitvipic'] }] });
  if (r.canceled) return null;
  return { path: r.filePaths[0], text: fs.readFileSync(r.filePaths[0], 'utf8') };
});

// Picture/Animation Lab: animation export through a PNG sequence
let animDir = null;
ipcMain.handle('anim:begin', () => {
  animDir = path.join(app.getPath('temp'), 'nitvi-anim-' + Date.now());
  fs.mkdirSync(animDir, { recursive: true });
  return true;
});
ipcMain.handle('anim:frame', (_e, i, dataUrl) => {
  fs.writeFileSync(path.join(animDir, String(i).padStart(6, '0') + '.png'), Buffer.from(String(dataUrl).split(',')[1], 'base64'));
  return true;
});
ipcMain.handle('anim:end', async (_e, name, fmt, fps) => {
  const outDir = path.join(defaultDir(), 'Animations');
  fs.mkdirSync(outDir, { recursive: true });
  const ext = fmt === 'webm' ? 'webm' : fmt === 'gif' ? 'gif' : 'mp4';
  const safe = String(name || 'Animation').replace(/[<>:"/\\|?*]+/g, '_').slice(0, 80) || 'Animation';
  let target = path.join(outDir, safe + '.' + ext), n = 2;
  while (fs.existsSync(target)) target = path.join(outDir, safe + ' (' + n++ + ').' + ext);
  const input = ['-y', '-framerate', String(fps || 30), '-i', path.join(animDir, '%06d.png')];
  const args = fmt === 'webm' ? [...input, '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '28', '-row-mt', '1', '-auto-alt-ref', '0', target]
    : fmt === 'gif' ? [...input, '-vf', 'fps=' + Math.min(fps || 30, 25) + ',scale=min(960\\,iw):-1:flags=lanczos,split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse', target]
    : [...input, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', '-preset', 'medium', '-movflags', '+faststart', target];
  await new Promise((resolve, reject) => {
    const p = require('child_process').spawn(ff.ffmpegPath, args, { windowsHide: true });
    let err = '';
    p.stderr.on('data', (d) => { err = (err + d).slice(-2000); });
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(err.split('\n').slice(-3).join(' ')))));
  }).finally(() => { try { fs.rmSync(animDir, { recursive: true, force: true }); } catch (e) {} });
  return target;
});

ipcMain.handle('assets:searchImages', (_e, q, page, cc0) => assets.searchImages(q, page, cc0));
ipcMain.handle('assets:searchModels', (_e, q) => assets.searchModels(q));
ipcMain.handle('assets:downloadImage', (_e, it) => assets.downloadImage(defaultDir(), it));
ipcMain.handle('assets:downloadModel', (_e, id) => assets.downloadModel(defaultDir(), id));

ipcMain.handle('model:open', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Import 3D Model', defaultPath: defaultDir(), filters: [{ name: '3D models (Blender export)', extensions: ['glb', 'gltf', 'obj'] }], properties: ['openFile'] });
  return r.canceled ? null : r.filePaths[0];
});

ipcMain.handle('subs:open', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Import Subtitles', defaultPath: defaultDir(), filters: [{ name: 'Subtitles', extensions: ['srt', 'vtt'] }], properties: ['openFile'] });
  if (r.canceled) return null;
  return { path: r.filePaths[0], text: fs.readFileSync(r.filePaths[0], 'utf8') };
});

ipcMain.handle('subs:save', async (_e, text, name, direct) => {
  let target = name;
  if (!direct) {
    const r = await dialog.showSaveDialog(win, { title: 'Export Subtitles', defaultPath: inDefault(path.basename(name)), filters: [{ name: 'SubRip', extensions: ['srt'] }] });
    if (r.canceled) return null;
    target = r.filePath;
  }
  fs.writeFileSync(target, '﻿' + text, 'utf8');
  return target;
});

ipcMain.handle('export:encoders', async () => ff.detectEncoders());

ipcMain.handle('export:start', async (_e, opts) => {
  if (exportJob) exportJob.cancel();
  if (opts.useGpu) {
    const encs = await ff.detectEncoders();
    opts.hw = encs[0] || null;
    // hardware encoders have size limits (H.264 ≈ 4096 wide, HEVC ≈ 8192): fall back to the CPU encoder above them
    const W = (opts.upscale && opts.upscale.w) || opts.width, H = (opts.upscale && opts.upscale.h) || opts.height;
    const hevc = opts.format === 'mp4-h265';
    if (opts.hw && (hevc ? W > 8192 || H > 8192 : W > 4096 || H > 4096)) opts.hw = null;
  }
  exportJob = new ff.ExportJob(opts);
  exportJob.start();
  return true;
});

ipcMain.handle('export:frame', async (_e, data) => {
  if (!exportJob) throw new Error('No export running');
  await exportJob.writeFrame(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
  return true;
});

ipcMain.handle('export:finish', async () => {
  const job = exportJob;
  exportJob = null;
  return job.finish();
});

ipcMain.handle('export:cancel', async () => {
  if (exportJob) exportJob.cancel();
  exportJob = null;
  return true;
});

ipcMain.handle('shell:showItem', async (_e, p) => shell.showItemInFolder(p));

ipcMain.handle('app:confirmClose', async (_e, dirty) => {
  if (dirty) {
    const r = await dialog.showMessageBox(win, {
      type: 'question', buttons: ['Quit without saving', 'Cancel'], defaultId: 1, cancelId: 1,
      message: 'You have unsaved changes.', detail: 'Do you want to quit Nitvi without saving?'
    });
    if (r.response !== 0) return false;
  }
  win.__forceClose = true;
  win.close();
  return true;
});

ipcMain.handle('dialog:confirm', async (_e, message, detail) => {
  const r = await dialog.showMessageBox(win, { type: 'question', buttons: ['OK', 'Cancel'], defaultId: 0, cancelId: 1, message, detail });
  return r.response === 0;
});

app.whenReady().then(() => {
  registerMediaProtocol();
  defaultDir();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => {
  if (exportJob) exportJob.cancel();
  app.quit();
});
