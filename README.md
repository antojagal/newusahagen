# Usaha GEN Z — Enterprise Finance (Standalone PWA)

Aplikasi Web App mandiri (*offline-first*) untuk manajemen pinjaman mikro, perhitungan otomatis jasa 15% (Pengelola 10%, Sedekah 3%, Dana Darurat 2%), kuitansi PNG resolusi tinggi, dan asisten AI finansial tanpa ketergantungan Google Spreadsheet maupun Google Apps Script.

## Fitur Utama
- **100% Penyimpanan Lokal (`IndexedDB` + `localStorage` fallback)**: Data transaksi, periode bulan, pengaturan brand, logo, tanda tangan digital, dan log keamanan tersimpan langsung di perangkat.
- **Backup & Restore `.json`**: Ekspor seluruh data ke file `.json` dan pulihkan kembali di perangkat lain.
- **PIN 6-Digit + Maskot Kucing Interaktif**: PIN default `200299` (dapat diubah di menu Admin).
- **Kuitansi PNG HD (2200×2640 px)**: Mendukung unduh langsung di browser, bridge native Median.co/GoNative, serta Web Share API ke WhatsApp/Galeri Android.
- **Penjadwal Pengingat & Reset Harian**: Deteksi pergantian hari otomatis (*midnight rollover*) untuk pembaruan status jatuh tempo 30 hari, serta pengingat interval menit sisi klien.

## Cara Menjalankan Lokal
Karena PWA menggunakan Service Worker, jalankan melalui server HTTP statis:
```bash
npx serve .
# atau
python -m http.server 8080
```
Lalu buka `http://localhost:8080`.

## Deployment & Pembungkusan Android
- **GitHub Pages**: Unggah isi folder `usaha-gen-z/` ke repositori dan aktifkan GitHub Pages pada branch utama.
- **PWABuilder**: Masukkan URL GitHub Pages Anda ke [PWABuilder](https://www.pwabuilder.com/) untuk menghasilkan Android `.apk` / `.aab` (TWA) berbasis `manifest.json` dan `sw.js`.
- **Median.co**: Masukkan URL GitHub Pages Anda; aplikasi sudah mendukung `window.median.share.downloadFile` untuk pengunduhan kuitansi PNG dan backup `.json`.
- **Android Studio WebView**: Gunakan `WebViewAssetLoader` (skema `https://appassets.androidplatform.net/assets/...`), aktifkan `domStorageEnabled = true` dan `databaseEnabled = true` pada `WebSettings`.
