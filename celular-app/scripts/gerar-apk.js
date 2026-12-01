// Gera o APK do Plexi assinado com a chave de ~/.config/plexi-build (nunca vai para o git).
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const raiz = path.join(__dirname, '..');
const chaves = path.join(os.homedir(), '.config', 'plexi-build');
const keystore = path.join(chaves, 'plexi-android.keystore');
const arqSenha = path.join(chaves, 'senha-keystore');
const javaHome = process.env.JAVA_HOME || '/opt/homebrew/opt/openjdk@17';
if (!fs.existsSync(keystore)) {
  // Primeira vez: cria a SUA chave de assinatura (guarde uma cópia; sem ela o Android não aceita atualizações).
  fs.mkdirSync(chaves, { recursive: true, mode: 0o700 });
  const nova = require('crypto').randomBytes(24).toString('hex');
  fs.writeFileSync(arqSenha, nova, { mode: 0o600 });
  execFileSync(path.join(javaHome, 'bin', 'keytool'), ['-genkeypair', '-storetype', 'PKCS12', '-keystore', keystore, '-alias', 'plexi', '-keyalg', 'RSA', '-keysize', '4096',
    '-validity', '10000', '-storepass', nova, '-keypass', nova, '-dname', 'CN=Plexi'], { stdio: 'ignore' });
  fs.chmodSync(keystore, 0o600);
  console.log(`Chave de assinatura criada em ${chaves} (guarde uma cópia).`);
}
const senha = fs.readFileSync(arqSenha, 'utf8').trim();
const versao = require('../app.json').expo.version;
const env = {
  ...process.env,
  JAVA_HOME: javaHome,
  ANDROID_HOME: process.env.ANDROID_HOME || path.join(os.homedir(), 'Library', 'Android', 'sdk'),
  NODE_ENV: 'production',
};
const rodar = (cmd, args, cwd = raiz) => execFileSync(cmd, args, { cwd, env, stdio: 'inherit' });

rodar('npx', ['expo', 'prebuild', '--platform', 'android', '--clean', '--no-install']);
rodar('./gradlew', [
  'assembleRelease', '--no-daemon', '-PreactNativeArchitectures=arm64-v8a,armeabi-v7a',
  `-Pandroid.injected.signing.store.file=${keystore}`, `-Pandroid.injected.signing.store.password=${senha}`,
  '-Pandroid.injected.signing.key.alias=plexi', `-Pandroid.injected.signing.key.password=${senha}`,
], path.join(raiz, 'android'));
const saida = path.join(raiz, 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
const destino = path.join(raiz, '..', 'dist', `Plexi-${versao}.apk`);
fs.mkdirSync(path.dirname(destino), { recursive: true });
fs.copyFileSync(saida, destino);
console.log(`APK pronto: ${destino} (${(fs.statSync(destino).size / 1048576).toFixed(1)} MB)`);
