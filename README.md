# Portofolio Zul Ilmi Ihsan

Halaman utama V2 (`index.html`) menampilkan monitor 22 inci, nametag lanyard, keyboard, dan mouse di atas meja polos. V1 (`v1.html`) mempertahankan ruang kerja dengan meja kayu dan dekorasi.
Versi siap pakai berjalan sebagai situs statis. Monitor memuat iLmi Portfolio Edition saat dibuka.

## Menjalankan

Gunakan server HTTP lokal agar browser dapat menjalankan Web Worker dan memuat modul 3D.

    cd portfolio-zulilmi
    rtk bun run serve
    # lalu buka http://localhost:8765

V2 memuat Three.js 0.170.0 beserta modul tambahannya, qrcode-generator 1.4.4, dan Plus Jakarta Sans dari `assets/vendor/`. Saat memindahkan situs, sertakan `index.html`, `styles.css`, `portfolio.js`, `studio.js`, `studio/`, `desk-canvas.js`, `assets/`, dan `ilmi/` pada origin yang sama. Modul tambahan Three.js memakai impor relatif agar bisa dimuat dari worker. V1 masih membutuhkan akses internet ke CDN.

## iLmi Portfolio Edition

- `ilmi/opening.mjs` membuat gambar pembuka `assets/start-*.webp` dari adegan 3D asli. Jalankan setelah `export.mjs` atau setelah mengubah kartu, meja, atau dock, lalu naikkan `?v=` di `openingAsset()`: `rtk bun ilmi/opening.mjs "D:\Projects\Project Mandiri\ilmi"`.
- `ilmi/portfolio.jsx` adalah kerangka OS, dan `ilmi/os/` berisi satu berkas per aplikasi atau tanggung jawab: `session.js` (konstanta dan bahasa), `data.js` (membaca halaman utama), `windows.js` (posisi jendela), `input.js` (roda, sentuhan, geser), `registry.jsx` (daftar aplikasi). Shell memakai jendela, pengelolaan posisi, deteksi perangkat, jam, dan gaya dock dari source iLmi. Dua belas aplikasi portfolio membaca proyek, kontak, dan desain dari halaman utama. Shell ini tidak memakai service worker, sesi jendela pribadi, atau koneksi cloud iLmi.
- Saat kamera masih dekat kartu, monitor memakai pratinjau sesuai bahasa dan tema. Saat kamera beralih ke monitor atau meja, iLmi dimuat di dalam layar 3D. Posisi layar mengikuti proyeksi kamera WebGL atau Canvas 2D. Jika iLmi gagal dimuat, pratinjau tetap tersedia. Animasi meja berhenti selama layar penuh aktif. Pilih Meja untuk kembali.
- Tema dan bahasa mengikuti pengaturan website. Jendela dan wallpaper hanya berlaku untuk sesi iLmi yang sedang terbuka. Terminal hanya menerima perintah portfolio.
- Jika source atau isi CV berubah, jalankan urutan berikut dari folder portfolio dengan server lokal tetap aktif. Ganti jalur sesuai lokasi checkout iLmi dan Chromium. Dependensi build diambil dari checkout iLmi yang sudah terpasang.

  `rtk bun ilmi/build.mjs "D:\Projects\Project Mandiri\ilmi"`

  `$env:CHROME_EXE = 'C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe'`

  `rtk bun ilmi/export.mjs "D:\Projects\Project Mandiri\ilmi"`

  `rtk bun ilmi/check.mjs "D:\Projects\Project Mandiri\ilmi"`

Ekspor membuat empat pratinjau desktop WebP, cuplikan Finder untuk setiap proyek dalam dua tema dan dua bahasa, serta dua PDF dari profil publik. Jalankan ulang ekspor setelah mengubah isi atau urutan proyek. Periksa kembali profil, foto, CV, dan izin aset sebelum menerbitkan.

### Menjelajahi karya di iLmi

Finder mengambil delapan proyek dari halaman utama sesuai urutan tampil. Folder pertama berisi proyek yang dipakai di lapangan, disusul eksperimen dan proyek pribadi. Pilihan proyek ikut terbuka saat monitor diperbesar. Safari menampilkan pratinjau lokal dengan tautan ke Beli Motor SAH, katalog Zatiaras Juice, dan kode sumber iLmi OS. Folder Desain di desktop berisi satu folder per merek beserta karyanya, sedangkan Photos hanya memuat foto pribadi. Notes menceritakan proses pengerjaan, Terminal memuat eksperimen, dan Preview menyediakan unduhan CV dan portofolio desain.

Maps memakai garis pantai [Natural Earth 1:50m Land](https://www.naturalearthdata.com/downloads/50m-physical-vectors/50m-land/) dari domain publik. Pin menandai daerah proyek secara umum. Kontak menyediakan kartu vCard. Mail membuka draf di aplikasi email pengunjung, sehingga pengiriman tetap di tangan pengunjung.

## Isi

- `index.html` dan `styles.css` memuat struktur halaman, metadata, gaya, dan pemilihan gambar awal.
- `portfolio.js` menangani input, aksesibilitas, galeri, audio, dan komunikasi dengan worker.
- `studio.js` bersama 10 modul ES di `studio/` (`config.js`, `shaders.js`, `wall.js`, `globe.js`, `keyboard.js`, `shadows.js`, `card.js`, `slides.js`, `rope.js`, `camera.js`) menjalankan Three.js dan fisika tali pada OffscreenCanvas. Jika worker tidak tersedia atau gagal, modul yang sama merender adegan 3D melalui WebGL langsung pada halaman. Fungsi gambar kartu dan monitor juga dipakai dalam mode ringan.
- `.editorconfig`, `biome.json`, `scripts/audit.mjs`, dan `package.json` menyediakan format, lint, serta audit otomatis (`bun run verify`).
- `assets/start-*.webp` menampilkan posisi awal adegan untuk dua orientasi layar, dua tema, dan dua bahasa. Perbarui gambar ini saat mengubah desain kartu atau komposisi awal. Setelah frame pertama siap, adegan 3D menggantikan gambar dan memproses input yang menunggu.
- `assets/room-day.webp` dan `assets/room-night.webp` adalah gambar ruangan buatan AI dengan fokus lembut dan komposisi yang sama. WebGL dan Canvas 2D memakai proyeksi latar yang sama di belakang lampu 3D. Pertahankan rasio dan posisi furnitur saat mengganti gambar agar pergantian tema tetap selaras. Jika salah satu gambar gagal dimuat, kedua mode kembali memakai dinding polos.
- `assets/menu-samarinda-xl.webp` : slide menu Samarinda
- `assets/spanduk.webp`, `assets/standing.webp` : slide spanduk dan banner
- V2 menempatkan lampu Blender (`assets/pendant.glb`) di kanan monitor dan globe di atas meja sebelah kiri. Bayangan meja mengikuti gerakan objek dan arah cahaya. Pantulan jendela pada monitor mengikuti sudut kamera. Mode ringan memakai render Blender Cycles `assets/pendant-day.webp` dan `assets/pendant-night.webp`.
- Globe bahasa memakai tekstur lokal `assets/globe.webp` yang diolah dari [Natural Earth Land 1:50m](https://www.naturalearthdata.com/downloads/50m-physical-vectors/50m-land/) dalam domain publik. Globe dan meja memakai kamera dan renderer Three.js yang sama.
- Jika worker belum menampilkan frame pertama setelah 20 detik saat tab terlihat, V2 mencoba ulang dengan WebGL langsung pada halaman. Penghitung waktu diulang saat tab kembali terlihat. Jika WebGL atau model GLB gagal, `desk-canvas.js` memproyeksikan komponen dari `assets/desk-parts-light.webp` dan `assets/desk-parts-dark.webp` dengan kamera, fisika tali, dan interaksi Three.js yang sama. Sertakan modul dan kedua gambar saat menyalin situs. Pantulan dan bayangan pada jalur Canvas lebih sederhana.
- Atribut `data-renderer` pada elemen `html` menunjukkan jalur aktif (`worker`, `webgl`, `canvas`, atau `lite`). Mode ringan terakhir dipakai jika aset inti tidak bisa dimuat atau situs dibuka melalui `file://`.
- `assets/hardware.glb` berisi monitor, dudukan, bodi keyboard, mouse, dan klip. Three.js menggambar permukaan layar, tombol keyboard, meja, nametag, dan tali interaktif.
- Blender 4.5.3 LTS digunakan untuk menyiapkan aset. Browser hanya memuat hasil ekspor, tanpa memerlukan Blender.

### Sumber Blender V2

`blender/pendant.blend` memuat studio dan lampu. `blender/hardware.blend` memuat perangkat untuk pratinjau. Untuk membuat ulang aset dari skrip, jalankan perintah berikut dari folder proyek. Simpan perubahan manual pada berkas Blender dengan nama lain karena skrip membuat ulang berkas tersebut.

    rtk blender -b --factory-startup -t 3 --python-exit-code 1 -P blender/studio.py
    rtk blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P blender/export-pendant.py
    rtk blender -b --factory-startup -t 3 --python-exit-code 1 -P blender/hardware.py

Jika Blender portabel belum masuk PATH, gunakan lokasi `blender.exe` sebagai pengganti `blender`. Konversikan `studio-lit.png` dan `studio-unlit.png` ke WebP kualitas 96. Letakkan hasilnya di `assets/` dengan nama `pendant-day.webp` dan `pendant-night.webp`. Salin juga `blender/hardware.glb` ke `assets/`. Pertahankan nama grup `Desk`, `Board`, `Mouse`, dan `Clasp` saat mengekspor. Skrip mengekspor mouse dan klip di titik asal sebelum memindahkannya ke posisi pratinjau dalam berkas Blender.

### Aset V1

- V1 memakai `assets/studio-day.webp`, `assets/studio-night.webp` dan `assets/forest.webp` sebagai gambar buatan AI untuk latar ruangan, layar monitor, dan kartu.
- `assets/walnut.webp` dan `assets/walnut-normal.jpg` menggunakan tekstur [Dark Wood dari Poly Haven](https://polyhaven.com/a/dark_wood) berlisensi CC0.

## Performa WebGL dan Canvas 2D

Kedua mode memakai pratinjau desktop 1600 × 933 sesuai ukuran sumber. Presentasi layar penuh memakai kanvas terpisah yang dibuat saat diperlukan. WebGL memakai kembali bitmap kartu dan mempertahankan paralaks kamera.

Canvas 2D memperbarui bagian layar yang berubah dan menyimpan latar close-up selama kartu dibalik. Saat kamera diam, monitor dan kartu yang tidak bergerak memakai lapisan terpisah dengan kepadatan piksel layar. Pantulan monitor disiapkan bersama gambar layar sehingga tetap terlihat saat zoom. Anggaran awal gerakan kamera adalah 921.600 piksel. Di antara transisi, anggaran menyesuaikan interval frame hingga batas perangkat, dengan batas bawah 518.400 piksel atau ukuran layar jika lebih kecil. Setelah transisi, ruangan kembali ke resolusi penuh sesuai batas perangkat. Mouse virtual mengikuti kursor, sedangkan kamera Canvas diam di antara zoom.

Selama zoom pertama, layar memakai pratinjau desktop. iLmi dimuat setelah kamera sampai dan menjadi interaktif saat kursor masuk, layar disentuh, atau pengunjung memakai keyboard. Worker membatasi antrean gambar ke dua frame dan mengirim posisi layar bersama gambar meja agar keduanya tetap sejajar.

Untuk mengukur ulang dengan server lokal dan `CHROME_EXE` seperti di atas, jalankan `rtk bun ilmi/perf.mjs "D:\Projects\Project Mandiri\ilmi"`. Tes membandingkan WebGL worker dengan Canvas tanpa GPU pada viewport 1920 × 919. Angka mencakup rata-rata FPS, interval frame persentil ke-95, dan jeda terpanjang per interaksi. Pengukuran memakai waktu callback render, sehingga hasil dapat berbeda dari frame fisik yang tampil pada monitor.

## Cara kerja

- V2 terdiri dari satu halaman. Gulir atau geser di luar layar monitor untuk berpindah dari nametag ke monitor, lalu ke meja. Panah atas dan bawah juga menggerakkan kamera.
- Lanjutkan menggulir dari meja untuk melihat proyek, desain cetak, dan kontak. Klik keyboard 3D untuk langsung menuju daftar proyek.
- Klik nametag atau monitor untuk mendekat. Buka aplikasi dari dock, menu, atau pintasan di monitor. Seret jendela lewat bilah judulnya. Gulir atau geser di profil dan Finder untuk memilih proyek. Panah kiri dan kanan juga dapat mengganti proyek. Dokumen seperti CV bisa digulir di dalam jendelanya.
- Klik ikon layar penuh untuk membuka aplikasi aktif atau gunakan tombol Layar penuh di profil. Jika browser mendukung pemindahan iframe tanpa memuat ulang, aplikasi dan jendela yang aktif ikut berpindah antara meja dan layar penuh. Di browser lain, layar penuh memuat salinan desktop dengan aplikasi aktif yang sama. Presentasi enam halaman tersedia di menu Slide dalam layar penuh dan sebagai cadangan jika iLmi gagal dimuat. Dalam mode Slide, tombol panah, roda mouse, dan geser horizontal mengganti slide. Tutup dengan Esc atau tombol silang. Jika browser menolak layar penuh, tampilan tetap mengisi area halaman.
- Ketuk barcode di depan kartu saat kamera sudah dekat atau pilih **Simpan kontak** untuk membuka `assets/zul-ilmi-ihsan.vcf`. Pengunjung memilih sendiri apakah ingin menyimpan kontak di perangkat.
- Arahkan kursor ke baris proyek untuk melihat pratinjau. Pada layar sentuh dan mode pengurangan gerak, buka detail proyek untuk melihatnya. `assets/project-pos.jpg` berasal dari layar kasir ZatiarasPOS. Empat SVG `assets/project-*.svg` merupakan ilustrasi fungsi proyek.
- Tarik kartu untuk menggerakkannya. Saat kartu terlihat dekat, klik atau tekan F untuk membalik. Email, LinkedIn, dan GitHub bisa dibuka dari belakang kartu, slide kontak, atau bagian kontak di bawah galeri.
- Pada tampilan meja, tombol 3D mengikuti penekanan tombol fisik yang sesuai. Mouse bergerak mengikuti kursor dalam jangkauan terbatas. Pengaturan pengurangan gerakan menonaktifkan gerak mengikuti kursor dan ayunan lampu.
- Klik atau ketuk langsung kap lampu gantung untuk mengganti pencahayaan siang dan malam. Saat kamera mendekati kartu, lampu berada di luar bingkai. Pilihan tersimpan di localStorage (`zi-theme`).
- Warna cahaya ruangan mengikuti jam lokal perangkat, diperbarui tiap lima menit dan saat tab aktif kembali. Cahaya ini tidak mengubah pilihan tema. Pantulan meja berasal dari salinan kecil slide yang dibalik dan diburamkan.
- Lanyard sesekali berayun setelah 11–21 detik tanpa aktivitas. Pengaturan pengurangan gerakan, tampilan layar penuh, halaman yang sudah digulir, dan tab tersembunyi mencegah ayunan otomatis.
- Ikon pengeras suara di pojok kanan bawah mengatur suara keyboard, klik, kartu, dan lampu. Web Audio menempatkan suara lampu dan kartu sesuai posisi di layar. Keyboard terdengar dari tengah. Pilihan tersimpan di localStorage (`zi-sound-v2`).
- Klik atau geser globe untuk mengganti bahasa Indonesia dan Inggris. Pada dudukan bundar, ukiran ID atau EN yang lebih terang menunjukkan bahasa aktif. Tombol bahasa di footer juga dapat digunakan. Bahasa awal adalah Indonesia dan pilihan disimpan di localStorage (`zi-lang`). Bahasa kartu, monitor, deskripsi proyek, dan keterangan galeri ikut berubah. Gambar desain cetak tetap sesuai karya aslinya.
- Skala: 1 unit scene = sekitar 24 cm. Monitor 2.0 unit = 22 inci, kartu 6,3 x 9,4 cm, tali sekitar 25 cm.
- Bagian yang mudah diubah di `index.html`: `PAL` (warna), `stageT()` (bingkai kamera tiap bagian), `drawSlide()` (isi layar), `drawCard()` (desain kartu), `const N=26,RL=1.05` (tali).

## Yang perlu diperiksa sebelum dipakai resmi

- Slide ZatiarasPOS hanya teks, belum ada tangkapan layar aplikasi.
- Tautan: email, linkedin.com/in/zulilmiihsn, github.com/zulilmiihsn. Pastikan QR di belakang kartu memang membuka LinkedIn yang benar.
- Fisika dan frame rate baru diuji di browser simulasi, belum di laptop asli.

## Versi terbit

Artifact di Claude: slug `657c4350-a8a6-43f3-b473-a9951bf0da79`
https://claude.ai/artifact/DXr9Lfvw9qBpaRqDPoK6wS
Untuk menyambungkan lagi: berikan folder ini ke Claude (Add folder) atau tempel link artifact di atas, lalu minta perubahan dan terbitkan ulang ke slug yang sama.
