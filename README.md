# Uwang — PWA Pencatatan Keuangan Pribadi

Aplikasi pencatatan keuangan pribadi bertema **buku tulis hand-drawn** dengan maskot **Tuan Krabs**, penyimpanan **IndexedDB offline-first**, sinkronisasi otomatis ke **Google Drive (`Data_Uwang_App`)**, kunci **PIN 5 digit**, serta **12 animasi micro-interaction ala anime**.

## Cara Deploy ke GitHub Pages (3 Langkah)

1. **Upload Seluruh Isi Folder Ini ke Repositori GitHub**
   - Buat repositori baru (misalnya `uwang-app`) dan unggah seluruh file (`index.html`, `manifest.json`, `service-worker.js`, folder `css/`, `js/`, `icons/`).
   - Aktifkan **Settings → Pages → Source: Deploy from a branch (`main` / root)**.
   - Aplikasi langsung aktif di `https://<username>.github.io/uwang-app/`.

2. **Siapkan Google OAuth Client ID (Untuk Sync Google Drive)**
   - Buka [Google Cloud Console](https://console.cloud.google.com/) → buat/pilih project → aktifkan **Google Drive API**.
   - Masuk ke **APIs & Services → Credentials → Create Credentials → OAuth client ID (Web application)**.
   - Tambahkan URL GitHub Pages Anda (mis. `https://<username>.github.io`) pada bagian **Authorized JavaScript origins**.
   - Salin **Client ID**, lalu buka menu **Pengaturan** di dalam aplikasi **Uwang** dan tempelkan pada kolom **Google OAuth Client ID** (atau isi langsung konstanta `DEFAULT_CLIENT_ID` di `js/drive-sync.js`).

3. **Install di HP / Tablet / PC (Tanpa File .APK)**
   - **Android & PC (Chrome/Edge):** Buka URL GitHub Pages, lalu klik tombol **"Install Aplikasi Uwang"** pada banner ajakan di bagian atas.
   - **iPhone / iPad (Safari):** Ketuk ikon **Bagikan (Share)** lalu pilih **"Tambah ke Layar Utama"**.

## PIN Bawaan
- **PIN Default:** `12345` (dapat diubah kapan saja di menu **Pengaturan**).
