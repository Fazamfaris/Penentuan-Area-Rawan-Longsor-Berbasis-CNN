# WebGIS Rawan Longsor Pacitan (Kelompok 1)

Peta interaktif statis (Leaflet 1.9.4). Tidak perlu server atau instalasi.

## Cara membuka
- Lokal: klik dua kali `index.html` (butuh internet hanya untuk peta dasar).
- GitHub Pages: unggah **isi** folder ini (index.html, css, js, data) ke root repositori,
  lalu Settings > Pages > Branch `main` / folder `/ (root)` > Save.

## Struktur
- `index.html`, `css/`, `js/` : tampilan dan logika peta
- `data/layers.js` : judul, keterangan, legenda, luas kelas (teks dapat diedit)
- `data/titik_longsor.js` : 743 titik longsor
- `data/img/` : gambar tiap lapisan (dimuat hanya saat dinyalakan)
- `data/logo.png` : opsional; letakkan logo di sini, otomatis tampil di judul panel

## Catatan
- Gambar lapisan berresolusi sekitar 21 m per piksel (data asli 10 m) agar peta ringan.
- Kode geologi dan penggunaan lahan ditampilkan sebagai "Kode N" sesuai data.
- Peta dasar Google Satelit memakai alamat tile tidak resmi; untuk dipublikasikan luas,
  pertimbangkan penyedia berlisensi. OpenStreetMap wajib mencantumkan atribusi (sudah ada).
