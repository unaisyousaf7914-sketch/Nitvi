// Renders build/icon.svg to build/icon.png (1024x1024, transparent) using Electron.
// Run: npx electron build/make-icon.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.whenReady().then(async () => {
  const svg = fs.readFileSync(path.join(__dirname, 'icon.svg'), 'utf8')
    .replace('width="1024" height="1024"', 'width="1024" height="1024" style="display:block"');
  const win = new BrowserWindow({
    width: 1024, height: 1024, show: false, frame: false, transparent: true, useContentSize: true,
    backgroundColor: '#00000000', webPreferences: { offscreen: true }
  });
  let last = null;
  win.webContents.on('paint', (_e, _dirty, image) => { if (image.getSize().width >= 1024) last = image; });
  win.webContents.setFrameRate(5);
  const html = `<html><head><style>html,body{margin:0;background:transparent;overflow:hidden}</style></head><body>${svg}</body></html>`;
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  win.webContents.invalidate();
  setTimeout(() => {
    if (last) fs.writeFileSync(path.join(__dirname, 'icon.png'), last.resize({ width: 1024, height: 1024 }).toPNG());
    app.quit();
  }, 2000);
});
