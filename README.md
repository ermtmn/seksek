# Seksek

Azaleasan'ın dikey oynanan seksek oyunu. App Store adı: **Seksek Oyna** (Apple ID 6844020333); telefonda simgenin altında "Seksek" yazar. iOS ve Android için Capacitor ile paketlenir, online oyun ve sıralama Firebase ile çalışır.

- **Uygulama kimliği:** `com.azaleasan.seksek` (Android paket adı ve iOS bundle ID)
- **Site:** https://azaleasan.com/seksek/ · Gizlilik: https://azaleasan.com/seksek/privacy/ · Koşullar: https://azaleasan.com/seksek/terms/
- **Destek:** support@azaleasan.com

## Klasörler

| Yol | Ne var |
|---|---|
| `www/index.html` | Oyunun kendisi (tek dosya) |
| `www/bridge.js` | Oyunu Firebase'e bağlayan köprü (anonim giriş, odalar, sıralama) |
| `www/firebase-config.js` | Firebase web yapılandırması — **doldurulacak** |
| `www/fonts/` | Oyun yazı tipleri (uygulama internetsiz de açılır) |
| `firebase/` | Firestore ve Realtime Database güvenlik kuralları |
| `android/`, `ios/` | Capacitor yerel projeleri |
| `codemagic.yaml` | Bulut derleme (Android AAB → Google Play, iOS IPA → TestFlight) |

## Firebase kurulumu (bir kez)

1. **Authentication → Sign-in method → Anonymous**'u aç.
2. **Firestore Database** oluştur (europe-west1, production mode). **Kurallar** sekmesine `firebase/firestore.rules` içeriğini yapıştır → Yayınla.
3. **Realtime Database** oluştur (Belgium, locked mode). **Kurallar** sekmesine `firebase/database.rules.json` içeriğini yapıştır → Yayınla.
4. **Proje ayarları → Uygulamalarınız → Web** uygulaması ekle; `firebaseConfig` değerlerini `www/firebase-config.js` içine yaz. `databaseURL` alanı da dolu olmalı.

Veri düzeni:

- `scores/{uid}` (Firestore): `n` ad, `b` zorluk başına en iyi skor, `w` online galibiyet
- `reports/{uid}` (Firestore): oyuncunun bildirdiği kişiler — konsoldan incelenir
- `rooms/seksek-XXXX` (Realtime Database): `peers` odadakiler (bağlantı kopunca kendiliğinden silinir), `ev` olaylar, `st` oynayanın anlık durumu

## Bilgisayarda çalıştırma

Node.js 24 veya üstü gerekir.

```bash
npm ci
npm run vendor          # Firebase dosyalarını www/vendor içine kopyalar
npx cap sync            # web dosyalarını android/ ve ios/ içine aktarır
npx cap open android    # Android Studio'da açar (Windows'ta çalışır)
```

iOS derlemesi Mac gerektirir; bunun yerine Codemagic kullanılır.

## Codemagic

`v1.0.0` gibi bir etiket (tag) gönderildiğinde iki iş çalışır: `android-release` ve `ios-release`. Codemagic'te bir kez:

- **Android imza:** Team settings → Code signing identities → Android keystores → keystore yükle, referans adı `seksek_upload_key`.
- **Google Play:** Environment variables → grup `google_play` → `GCLOUD_SERVICE_ACCOUNT_CREDENTIALS` (Play Console servis hesabı JSON'u). İlk AAB'yi Play Console'a elle yüklemek gerekir; sonrakiler otomatik gider.
- **App Store Connect:** Team integrations → App Store Connect API anahtarı ekle, adı `Azaleasan ASC`. `codemagic.yaml` içindeki `APP_STORE_APPLE_ID` değerini uygulamanın Apple ID'siyle değiştir.

## Sürüm numarası

Tek yer: `package.json` içindeki `"appVersion"` (şu an `1.0`). Mağazaya yeni sürüm gönderirken bunu artır (1.0 → 1.0.1),
App Store Connect'te açtığın sürüm numarası da aynı olsun. Codemagic derlemede `npm run version:apply` ile Android
`versionName`, iOS `MARKETING_VERSION` ve oyun içindeki sürüm yazısını eşitler. Derleme numaraları otomatik artar.
