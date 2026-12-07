// Tek yerden sürüm yönetimi: package.json → "appVersion" (ör. "1.0.1").
// Android versionName, iOS MARKETING_VERSION ve oyun içindeki sürüm yazısı buna eşitlenir.
// Derleme numaraları (versionCode / CFBundleVersion) Codemagic'te otomatik artar.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const v = require(path.join(root, 'package.json')).appVersion;
if (!/^\d+\.\d+(\.\d+)?$/.test(v || '')) { console.error('Geçersiz appVersion:', v); process.exit(1); }
const edit = (rel, re, rep) => {
  const f = path.join(root, rel), s = fs.readFileSync(f, 'utf8'), n = s.replace(re, rep);
  if (n === s && !s.match(re)) { console.error('Bulunamadı:', rel); process.exit(1); }
  fs.writeFileSync(f, n); console.log('sürüm', v, '→', rel);
};
edit('android/app/build.gradle', /versionName "[^"]*"/, `versionName "${v}"`);
edit('ios/App/App.xcodeproj/project.pbxproj', /MARKETING_VERSION = [^;]*;/g, `MARKETING_VERSION = ${v};`);
edit('www/index.html', /version:'[^']*'\}/, `version:'${v}'}`);
