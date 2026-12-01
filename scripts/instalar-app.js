// Depois do build: assina localmente (ad-hoc) e copia o Plexi.app para /Applications.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const origem = path.join(__dirname, '..', 'dist', 'mac-arm64', 'Plexi.app');
const destino = '/Applications/Plexi.app';
execFileSync('codesign', ['--force', '--deep', '--sign', '-', origem], { stdio: 'inherit' });
fs.rmSync(destino, { recursive: true, force: true });
execFileSync('ditto', [origem, destino], { stdio: 'inherit' });
console.log(`Instalado em ${destino}`);
