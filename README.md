# Portofolio Zul Ilmi Ihsan

Halaman utama (`index.html`) menampilkan meja kerja 3D interaktif dengan monitor 22 inci, nametag lanyard, keyboard, mouse, lampu gantung, dan globe bahasa. Monitor memuat **iLmi Portfolio Edition** (12 aplikasi desktop/mobile) saat didekati atau dibuka layar penuh.

Situs berjalan 100% statis tanpa ketergantungan CDN eksternal: Three.js 0.170.0 beserta modul tambahannya, qrcode-generator 1.4.4, dan Plus Jakarta Sans disajikan langsung dari `assets/vendor/`.

## Menjalankan Lokal

Gunakan server HTTP lokal agar browser dapat memuat Web Worker dan modul ES:

```bash
bun run serve
# lalu buka http://localhost:8765
```

`scripts/serve.mjs` hanya melayani direktori runtime (`assets/`, `host/`, `ilmi/`, `studio/`, dan berkas akar) pada loopback `127.0.0.1:8765` serta menyelesaikan jalur secara dinamis di tiap permintaan.

## Verifikasi & Deploy

```bash
bun run verify                    # Biome check + scripts/audit.mjs
bun run format                    # Format seluruh berkas via Biome
bun scripts/deploy.mjs --stage    # Siapkan salinan bersih Cloudflare Pages tanpa deploy
bun scripts/deploy.mjs            # Jalankan verify lalu deploy ke Cloudflare Pages
```

## Arsitektur Kode

- **`index.html`, `styles.css`, `assets/brands/brands.css`**: Struktur semantik, metadata, boot IIFE, sistem token CSS (`--z-*`, warna, `dvh`), dan seksi merek.
- **`portfolio.js` + `host/`** (`audio.js`, `monitor-bridge.js`, `renderer-host.js`, `scroll-step.js`, `showcase.js`, `ui.js`): Entry point ES module untuk orkestrasi WebGL/Worker/Canvas/Lite, jembatan iframe iLmi, audio Web Audio, lightbox/galeri, i18n, dan navigasi gulir.
- **`studio.js` + `studio/`** (24 modul ES termasuk `config.js`, `scene.js`, `camera.js`, `card.js`, `card-art.js`, `badge.js`, `rope.js`, `shaders.js`, `shadows.js`, `globe.js`, `keyboard.js`, `pendant.js`, `lighting.js`, `monitor.js`, `room.js`, `wall.js`, `input.js`, `lifecycle.js`, `render.js`, `desktop-cache.js`, `slides.js`, `viewer.js`, `warmup.js`, dan `lite.js` yang dimuat malas hanya saat fallback): Adegan Three.js, fisika tali Verlet, dan pencahayaan dinamis pada OffscreenCanvas Worker atau WebGL utama.
- **`desk-canvas.js`**: Renderer fallback Canvas 2D dengan dirty-rect dan lapisan detail monitor jika WebGL/GLB tidak tersedia.
- **`ilmi/portfolio.jsx` + `ilmi/os/`** (19 modul: `about.jsx`, `bars.jsx`, `contact.jsx`, `data.js`, `finder.jsx`, `gallery.jsx`, `input.js`, `launcher.jsx`, `maps.jsx`, `notes.jsx`, `parts.jsx`, `registry.jsx`, `resume.jsx`, `safari.jsx`, `session.js`, `settings.jsx`, `spotlight.jsx`, `terminal.jsx`, `windows.js`): Shell OS 12 aplikasi yang membaca data proyek, desain, dan kontak dari halaman utama, dibundel oleh `ilmi/build.mjs` menjadi `ilmi/desktop.js` dan `ilmi/shell.css`.
- **`_headers`, `.editorconfig`, `.gitattributes`, `biome.json`, `scripts/audit.mjs`**: Header keamanan (CSP, `nosniff`, `Referrer-Policy`, `Permissions-Policy`) dan cache control Cloudflare Pages, konsistensi LF, lint, serta gerbang kualitas otomatis.

## Alur Build, Ekspor & Uji iLmi

Jika source iLmi atau isi proyek/CV di `index.html` berubah, jalankan urutan berikut dengan `bun run serve` aktif (ganti jalur checkout repo sumber `ilmi` dan `CHROME_EXE` sesuai mesin):

```powershell
bun ilmi/build.mjs "D:\Projects\Project Mandiri\ilmi"
$env:CHROME_EXE = 'C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe'
bun ilmi/export.mjs "D:\Projects\Project Mandiri\ilmi"
bun ilmi/opening.mjs "D:\Projects\Project Mandiri\ilmi"
bun ilmi/check.mjs "D:\Projects\Project Mandiri\ilmi"
bun ilmi/perf.mjs "D:\Projects\Project Mandiri\ilmi"
```

- `ilmi/build.mjs`: Membundel `ilmi/desktop.js` + `ilmi/shell.css` dan menempelkan hash `?v=` otomatis di `ilmi/index.html`.
- `ilmi/export.mjs`: Membuat 4 pratinjau desktop WebP, 32 cuplikan Finder WebP, 2 PDF CV (`ilmi/Zul-Ilmi-Ihsan-ID.pdf` & `EN.pdf`), serta memperbarui `data-preview-rev` di `index.html`.
- `ilmi/opening.mjs`: Membuat 8 gambar pembuka `assets/start-*.webp` dari adegan 3D asli.
- `ilmi/check.mjs`: Uji Playwright otomatis lintas mode `desktop`, `phone`, `canvas`, dan `missing` (termasuk bahasa EN, dark mode, Spotlight, Terminal, dan zoom galeri).
- `ilmi/perf.mjs`: Benchmark FPS, p95, dan idle repaint antara mode `worker` dan `canvas`.

## Aset Blender (Opsional)

Aset `assets/pendant.glb`, `assets/hardware.glb`, `assets/pendant-day.webp`, dan `assets/pendant-night.webp` sudah siap pakai tanpa memerlukan Blender. Untuk membangun ulang dengan Blender 4.0+:

```bash
blender -b --factory-startup -t 3 --python-exit-code 1 -P blender/studio.py
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P blender/export-pendant.py
blender -b --factory-startup -t 3 --python-exit-code 1 -P blender/hardware.py
```

`blender/common.py` menyimpan helper bersama; `blender/hardware.py` mengekspor langsung ke `assets/hardware.glb`.

## Lisensi & Sumber Aset Publik

- Garis pantai peta (`ilmi/media/indonesia.svg`) dan tekstur globe (`assets/globe.webp`) diolah dari [Natural Earth 1:50m Land](https://www.naturalearthdata.com/downloads/50m-physical-vectors/50m-land/) (domain publik).
- Lisensi Three.js dan Plus Jakarta Sans tersimpan di `assets/vendor/`.
