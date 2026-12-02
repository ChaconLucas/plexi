// Confere se saiu um APK novo na Release do GitHub.
import Constants from 'expo-constants';

const maior = (a, b) => {
  const pa = String(a).replace(/^v/, '').split('.').map(Number);
  const pb = String(b).replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
};

export async function versaoNova() {
  try {
    const r = await fetch('https://api.github.com/repos/ChaconLucas/plexi/releases/latest', { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) return null;
    const rel = await r.json();
    if (!/^v?\d+\.\d+\.\d+$/.test(rel.tag_name || '') || !maior(rel.tag_name, Constants.expoConfig?.version || '0.0.0')) return null;
    const apk = (rel.assets || []).find((a) => /\.apk$/.test(a.name) && /^https:\/\/github\.com\/ChaconLucas\/plexi\//.test(a.browser_download_url));
    return { versao: rel.tag_name.replace(/^v/, ''), url: apk?.browser_download_url || rel.html_url };
  } catch { return null; }
}
