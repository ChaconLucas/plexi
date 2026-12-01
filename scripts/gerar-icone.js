// Gera build/icon.png (1024px) desenhando o ícone num BrowserWindow escondido. Rodar: npx electron scripts/gerar-icone.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26282D"/><stop offset="1" stop-color="#111214"/></linearGradient>
    <linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7FA8F5"/><stop offset="1" stop-color="#4A7BE0"/></linearGradient>
  </defs>
  <rect x="100" y="100" width="824" height="824" rx="185" fill="url(#f)"/>
  <rect x="100.5" y="100.5" width="823" height="823" rx="185" fill="none" stroke="#ffffff" stroke-opacity=".09" stroke-width="3"/>
  <rect x="206" y="226" width="330" height="572" rx="46" fill="#0E0F11" stroke="url(#a)" stroke-width="18"/>
  <rect x="582" y="226" width="236" height="264" rx="40" fill="#0E0F11" stroke="#ffffff" stroke-opacity=".28" stroke-width="14"/>
  <rect x="582" y="534" width="236" height="264" rx="40" fill="#0E0F11" stroke="#ffffff" stroke-opacity=".28" stroke-width="14"/>
  <path d="M268 420 l78 62 -78 62" fill="none" stroke="url(#a)" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M372 560 h96" stroke="url(#a)" stroke-width="30" stroke-linecap="round"/>
  <path d="M628 330 h110 M628 380 h70" stroke="#ffffff" stroke-opacity=".35" stroke-width="18" stroke-linecap="round"/>
  <path d="M628 640 h120 M628 690 h80" stroke="#ffffff" stroke-opacity=".35" stroke-width="18" stroke-linecap="round"/>
</svg>`;
app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: 1024, height: 1024, show: false, transparent: true, frame: false, webPreferences: { offscreen: true } });
  await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`));
  await new Promise((r) => setTimeout(r, 400));
  const img = await w.webContents.capturePage({ x: 0, y: 0, width: 1024, height: 1024 });
  fs.writeFileSync(path.join(__dirname, '..', 'build', 'icon.png'), img.resize({ width: 1024, height: 1024 }).toPNG());
  app.quit();
});
