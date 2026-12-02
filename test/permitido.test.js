const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { criarPermitido } = require('../src/extras-main');

const casa = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'plexi-casa-')));
fs.mkdirSync(path.join(casa, '.ssh'));
fs.writeFileSync(path.join(casa, '.ssh', 'id_ed25519'), 'segredo');
fs.mkdirSync(path.join(casa, 'proj'));
fs.writeFileSync(path.join(casa, 'proj', 'a.js'), '');
fs.symlinkSync(path.join(casa, '.ssh'), path.join(casa, 'proj', 'atalho'));
const permitido = criarPermitido(casa);

test('dentro da pasta pessoal pode', () => assert.ok(permitido(path.join(casa, 'proj', 'a.js'))));
test('pasta de chaves não pode', () => assert.equal(permitido(path.join(casa, '.ssh', 'id_ed25519')), null));
test('atalho (symlink) para pasta de chaves não pode', () => assert.equal(permitido(path.join(casa, 'proj', 'atalho', 'id_ed25519')), null));
test('fora da pasta pessoal e caminho relativo não podem', () => {
  assert.equal(permitido('/etc/hosts'), null);
  assert.equal(permitido('proj/a.js'), null);
  assert.equal(permitido(path.join(casa, '..', 'outro')), null);
});
