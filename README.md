# Pop Up Melon – Flow Farm (draft scene)

Scene web 3D (Three.js, tanpa build step) untuk kebun greenhouse dengan POV orang pertama.

## Cara menjalankan
Butuh koneksi internet (Three.js diambil dari CDN unpkg).

```
cd melon-greenhouse
python3 -m http.server 8000
```
Lalu buka http://localhost:8000

## Kontrol
- Klik layar: mulai jalan (pointer lock)
- W A S D: jalan
- Mouse: lihat sekitar
- Esc: lepas kursor
- Arahkan crosshair ke melon lalu klik: buka detail
- Di detail: drag untuk memutar, scroll untuk zoom, tombol "Potong" untuk memotong (pisau lalu belahan)
- Panel kanan bawah: atur waktu (pagi–sore) dan intensitas lighting

## Yang sudah ada (sesuai wireframe)
- Transformasi & kontrol kamera: PointerLockControls, OrbitControls di mode detail, perpindahan manual
- Pencahayaan & shading: HemisphereLight + DirectionalLight dengan shadow map, ACES tone mapping, sudut matahari dan intensitas bisa diatur
- Pemetaan tekstur: tekstur kulit melon dibuat procedural (canvas) per varietas, tekstur tanah, tekstur sign
- Interaktif: raycast klik melon, panel info dari data, potong dan satukan, kontrol lighting
- Collision: AABB sederhana pada bedengan. Pengguna tidak bisa menembus objek

## Struktur
```
index.html       markup, import map Three.js
src/style.css    tampilan UI
src/main.js      scene, kamera, lighting, collision, interaksi
src/data.js      data 4 varietas (nama, deskripsi, nutrition, fun facts)
```

## Placeholder yang perlu diganti nanti
- Model tanaman dan melon: sekarang sphere + cone. Ganti dengan GLTFLoader setelah aset siap
- Tekstur melon: generated procedural, ganti dengan PBR map
- `src/data.js`: deskripsi, traits, dan fun facts masih TODO. Nutrition masih perkiraan dari data USDA cantaloupe/honeydew dan perlu diverifikasi
- Varietas Dalmatian belum ada sumber terverifikasi
