// Firebase'in tarayıcı (compat) dosyalarını www/vendor içine kopyalar; uygulama internetten SDK indirmez.
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', 'node_modules', 'firebase');
const dst = path.join(__dirname, '..', 'www', 'vendor');
fs.mkdirSync(dst, { recursive: true });
for (const f of ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js', 'firebase-database-compat.js', 'firebase-app-check-compat.js']) {
  fs.copyFileSync(path.join(src, f), path.join(dst, f));
  console.log('vendor:', f);
}
