# Lantunin

Aplikasi karaoke yang berjalan di browser: https://lantunin.hdt-bersama.web.id/

- Putar video karaoke YouTube lewat pemutar resminya, dengan antrean lagu
- Transpose −6 sampai +6, atur tempo, dan hapus vokal untuk file lagu dari PC
- Lirik berjalan dari file `.lrc`
- Mikrofon dengan gema

File lagu diproses di komputer pengguna dan tidak diunggah ke mana pun.

## Pencarian YouTube

Butuh kunci YouTube Data API v3. Panduannya muncul di aplikasi saat pertama kali mencari, dan kuncinya hanya disimpan di browser. Tanpa kunci, tempel link video di kotak pencarian.

## Aplikasi Android

Unduh APK dari https://lantunin.hdt-bersama.web.id/pasang.html. Kodenya ada di folder `android/`, dibangun dengan `android/build.sh`. Kunci tanda tangan tidak disimpan di repository.

## Merilis versi baru

1. Naikkan `version` dan isi `notes` di `version.json`, lalu samakan `VERSI` di `app.js` dan `NAME` di `sw.js`.
2. Kalau APK ikut berubah: naikkan versi di `android/AndroidManifest.xml` dan `LantuninApp/...` di `MainActivity.java`, bangun ulang APK, perbarui kode SHA-256 di `pasang.html`, lalu isi bagian `apk` di `version.json`. Beri nama file sesuai versinya (`unduh/Lantunin-1.2.apk`), supaya pengguna tidak mendapat file lama dari cache.

Pengguna mendapat popup setelah perubahan itu online.

## Menjalankan di PC

Unduh repository ini, lalu klik dua kali `JALANKAN.bat` (Windows).

Situs dibangun otomatis oleh GitHub Pages dari branch `main`.
