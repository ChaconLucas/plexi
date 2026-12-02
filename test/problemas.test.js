const { test } = require('node:test');
const assert = require('node:assert/strict');
const { analisarProblemas } = require('../src/renderer/problemas');

test('tsc nos dois formatos', () => {
  const p = analisarProblemas('src/a.ts(12,5): error TS2322: Tipo errado\nsrc/b.ts:3:9 - error TS2304: Cannot find name x.', '/proj');
  assert.equal(p.length, 2);
  assert.deepEqual(p.map((x) => [x.arquivo, x.linha, x.coluna]), [['/proj/src/a.ts', 12, 5], ['/proj/src/b.ts', 3, 9]]);
});

test('eslint (arquivo e linhas embaixo)', () => {
  const p = analisarProblemas('/proj/src/a.js\n  4:10  error  x is not defined  no-undef\n  7:1  warning  Unexpected console  no-console\n', '/proj');
  assert.equal(p.length, 2);
  assert.equal(p[1].nivel, 'warning');
});

test('ignora a linha do prompt e o que vem de node_modules', () => {
  const p = analisarProblemas('lucas@mac proj % echo "src/a.ts:1:1 - error TS1: x"\n    at f (node_modules/x/y.js:3:4) Error', '/proj');
  assert.equal(p.length, 0);
});

test('só pega arquivo:linha quando há sinal de erro por perto', () => {
  assert.equal(analisarProblemas('compilou src/ok.ts:10 sem problemas', '/p').length, 0);
  assert.equal(analisarProblemas('Error: falhou em src/x.js:22:3', '/p').length, 1);
});
