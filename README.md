# 🍈 Eksplorasi 3D Melon Flow Farm 

Aplikasi web 3D interaktif berbasis **Three.js / WebGL** yang dirancang sebagai media promosi digital dan sarana edukasi varietas melon bagi mitra UMKM agribisnis **Flow Farm** di Kabupaten Tulungagung, Jawa Timur.

---

## Tautan Penting (Luaran Proyek)
* **Live Demo Aplikasi:** [Link](https://yummyhimmy.github.io/fp-grafkom/)
* **Video Demo (60–90 Detik):** [Link](https://drive.google.com/drive/folders/1VJer9EJTSndE61TTm0d613X1tsVc8eLz?usp=sharing)

---

## Profil Mitra & Permasalahan

### Mitra: Flow Farm (Tulungagung, Jawa Timur)
**Flow Farm** adalah UMKM agribisnis yang membudidayakan beragam varietas melon unggulan (*The Blues*, *Dalmatian*, *Honey Globe*, dan *Inthanon*) dengan kualitas panen terjaga. Pemilihan Flow Farm sebagai mitra didasari oleh komunikasi langsung dengan pengelola kebun serta potensi pengembangan pemasaran digital yang tinggi.

### Masalah yang Dihadapi Mitra
1. **Keterbatasan Media Promosi Visual:** Pemasaran produk masih bergantung pada foto 2D standar yang belum mampu merepresentasikan tekstur jaring kulit (*netting*), bentuk fisik, ketebalan daging buah, maupun perbedaan antarvarietas secara mendalam.
2. **Minimnya Edukasi Karakteristik & Nutrisi:** Calon pembeli sering kali belum memahami perbedaan rasa, tingkat kemanisan, tekstur daging, dan nilai gizi tiap varietas melon sehingga memerlukan penjelasan berulang dari pengelola kebun.
3. **Keterbatasan Jangkauan Kunjungan Fisik:** Calon pelanggan dari luar daerah belum dapat merasakan pengalaman melihat langsung suasana kebun dan kualitas buah tanpa datang ke lokasi fisik di Tulungagung.

---

## Solusi yang Ditawarkan

Kami mengembangkan aplikasi web **Eksplorasi 3D Melon Flow Farm** yang memungkinkan calon pembeli maupun masyarakat umum menjelajahi kebun melon secara virtual langsung melalui *browser* tanpa perlu instalasi tambahan:

* **Eksplorasi Kebun Virtual 3D (*First-Person Walkthrough*):** Pengguna dapat berjalan mengelilingi lingkungan *greenhouse* virtual menggunakan kontrol `W/A/S/D` dan *mouse* untuk melihat tanaman melon yang menggantung pada masing-masing zona bedengan.
* **Inspeksi Detail Model Buah 3D (360°):** Pengguna dapat memilih salah satu dari 4 varietas melon untuk mengamati detail bentuk dan tekstur kulit buah secara dekat melalui kontrol rotasi dan *zoom*.
* **Simulasi Pembelahan Buah (*Virtual Slicing*):** Fitur interaktif menggunakan pisau virtual untuk membelah model 3D melon sehingga menampilkan struktur anatomi bagian dalam buah (warna daging buah, ketebalan kulit, dan rongga biji), serta menyatukannya kembali.
* **Panel Informasi Edukatif Terintegrasi:** Menyajikan profil karakteristik rasa, kandungan nilai gizi (*nutrition facts*), dan fakta menarik (*fun facts*) untuk setiap varietas yang dipilih.
* **Simulasi Pencahayaan Dinamis (Pagi – Siang – Sore):** Pengaturan waktu yang mengubah arah matahari, warna langit, intensitas pencahayaan, dan kabut atmosfer di dalam kebun.

---

## Kontrol & Cara Penggunaan

| Fitur / Aksi | Kontrol / Cara Akses |
| :--- | :--- |
| **Mulai & Navigasi Kebun** | Klik layar untuk mengunci kursor, gunakan `W/A/S/D` untuk berjalan, gerakkan `Mouse` untuk melihat sekeliling, dan tekan `Esc` untuk melepas kursor. |
| **Sorotan Buah (*Hover*)** | Arahkan *crosshair* di tengah layar ke arah buah melon yang menggantung untuk melihat pratinjau nama varietas. |
| **Buka Mode Detail** | Klik buah melon yang sedang disorot untuk masuk ke mode inspeksi dan membuka papan informasi varietas. |
| **Putar & Perbesar Buah** | `Drag Mouse` untuk memutar model 3D melon 360°, gunakan `Scroll` untuk *zoom in/out*. |
| **Potong & Satukan Melon** | Klik tombol **Potong** untuk menjalankan animasi pisau membelah buah, dan tombol **Satukan** untuk mengembalikannya menjadi utuh. |
| **Ubah Waktu Pencahayaan** | Geser *slider* pada panel **Pencahayaan** untuk mengubah suasana kebun dari pagi, siang, hingga sore hari. |
| **Kembali ke Kebun** | Klik tombol **Kembali** atau tekan `Esc` untuk keluar dari mode detail. |

---

## Teknologi & Konsep Grafika Komputer

* **Tech Stack:** HTML5, CSS3, JavaScript (ES6 Modules), **Three.js (WebGL)**
* **Implementasi Grafika:**
  * *Procedural 3D Environment Modeling* (`environment.js`, `models.js`) & *Dynamic Canvas 2D Textures* (`textures.js`)
  * *GLTF/GLB 3D Asset Loading* (model utuh & terbelah `Half_A` / `Half_B` untuk 4 varietas melon)
  * *Raycasting & Object Picking* untuk deteksi *hover* dan klik objek 3D
  * *Camera Matrix Transformation* (*First-Person Controls* & *Orbit Inspection*)
  * *Keyframe / Procedural Animation* untuk gerak pisau virtual, pemisahan belahan buah, dan pergerakan awan
  * *Dynamic Lighting & Atmospheric Fog* (*DirectionalLight*, *HemisphereLight*, dan interpolasi warna langit)

---

## Struktur Direktori Proyek

```text
grafkom-fp/
├── index.html                  # Halaman utama & antarmuka HUD/UI overlay
├── README.md                   # Dokumentasi & halaman portofolio proyek
├── assets/
│   └── models/                 # Aset 3D format .glb (melon utuh & terbelah 4 varietas)
└── src/
    ├── main.js                 # Inisialisasi scene, rendering loop, raycasting & kontrol
    ├── environment.js          # Pemodelan greenhouse, bedengan, langit, matahari & awan
    ├── models.js               # Pemodelan prosedural pisau, talenan & tanaman rambat
    ├── textures.js             # Pembuatan tekstur prosedural & papan nama kanvas
    ├── data.js                 # Data karakteristik varietas, nutrition facts & fun facts
    └── style.css               # Styling antarmuka pengguna (UI)
```

---

## Tim Pengembang & Peran Anggota

| No | Nama Lengkap | NRP | Kontribusi Utama |
| :--- | :--- | :--- | :--- |
| **1** | *Yasmina Fitri Azizah* | *5025241039* | *Merancang *overlay* UI 2D (karakteristik varietas, *nutrition facts*), serta penyusunan laporan dan materi presentasi.* |
| **2** | *Salwa Nadia Maharani* | *5025241041* | *Mengembangkan logika *Raycasting* (klik buah), navigasi kamera (*Orbit / First-Person*), dan kontrol pisau virtual (gerakan memotong).* |
| **3** | *Naura Rossa Azalia* | *5025241042* | *Melakukan *setup* Three.js/WebGL, pencahayaan kebun, pencahayaan *outdoor*, animasi kamera (*fly-to / close-up*), dan *render loop*.* |
| **4** | *Kinanti Ayu Caesandria* | *5025241047* | *Mengelola model 3D (kebun, varietas melon, pisau), *texture mapping* (daging & kulit buah), serta visual animasi pembelahan melon.* |

---

## Cara Menjalankan Secara Lokal

1. Clone repositori ini:
   ```bash
   git clone https://github.com/kinannac/grafkom-fp.git
   cd grafkom-fp
   ```
2. Jalankan menggunakan *local development server* (karena proyek menggunakan ES Modules & pemuatan aset `.glb`), misalnya dengan **VS Code Live Server**, **Python**, atau **Node.js**:
   ```bash
   # Menggunakan Python 
   python -m http.server 8000

   # Atau menggunakan npx serve
   npx serve .
   ```
3. Buka browser dan akses `http://localhost:8000`.
