# Zedexen Multimedia

Perpustakaan lirik untuk tim multimedia dan pemimpin pujian.
Cari lagunya, buka liriknya, salin, selesai.

Tanpa framework, tanpa database, tanpa proses build. Hanya HTML, CSS, dan JavaScript, dan setiap lagu adalah satu file teks biasa yang bisa kamu tulis dari HP sekalipun.

---

## Cara kerjanya dalam satu menit

Taruh file `.txt` di folder, dan lagunya muncul di website.

```
kp/
  kp.1.txt
  kp.2.txt
nki/
  nki.1.txt
lagu/
  marikitasambutsangraja.txt
```

Nama folder menjadi **filter** di halaman utama, jadi `kp` menjadi tombol KP dan `nki` menjadi tombol NKI. Mau kategori baru seperti `natal/` atau `paskah/`? Buat saja foldernya. Tidak ada yang perlu didaftarkan.

---

## Menulis lagu

Ini seluruh format file lagu:

```
Judul: Marilah Kita Sambut Sang Raja
Tag: pujian, penyembahan
Link: https://www.youtube.com/watch?v=XXXXXXXXXXX

==INTRO==

==VERSE==
Mari kita sambut sang raja
Mari kita puji nama-Nya

==Pre-Chorus==
Dia yang maha kuasa, Dia yang maha mulia
Yesus, Yesus, Yesus nama-Nya

==Chorus==
Puji hosana, puji hosana
Puji hosana, mulia nama-Nya
```

**Tiga baris di atas bersifat opsional.**

| Baris | Fungsinya |
|---|---|
| `Judul:` | Judul yang tampil. Kalau dikosongkan, nama file dipakai, jadi `kp.1` tampil sebagai "KP 1". |
| `Tag:` | Dipisah koma. Tampil abu-abu di bawah judul dan bisa dipakai sebagai filter. |
| `Link:` | Video untuk lagu itu (lihat bagian video di bawah). |

**Penanda bagian** ditulis dengan `==NAMA==`. Huruf besar atau kecil tidak berpengaruh.

| Tulis | Tampil sebagai |
|---|---|
| `==INTRO==` | Intro |
| `==VERSE==` atau `==BAIT==` | Verse |
| `==PRE-CHORUS==` atau `==PREREFF==` | Pre-Chorus |
| `==CHORUS==`, `==REFF==`, atau `==REFREIN==` | Chorus |
| `==BRIDGE==` atau `==JEMBATAN==` | Bridge |
| `==OUTRO==` | Outro |

**Catatan di lirik** ditulis di antara garis miring atau kurung kurawal. Catatan tampil abu-abu dan lebih kecil, jadi tidak mengganggu lirik di sekitarnya.

```
==CHORUS==
Puji hosana, puji hosana
Puji hosana, mulia nama-Nya /Ulang 2 kali/

==VERSE==
Kedahsyatan-Nya dihidupku {Kembali ke awal}
Kedahsyatan-Nya dihidupku

/Musik 4 bar/
```

- Catatan boleh di ujung baris lirik atau berdiri sendiri di barisnya sendiri.
- Garis miring harus diapit spasi (atau berada di ujung baris), jadi tulisan seperti "dan/atau" di dalam lirik tidak disangka catatan.
- Kurung kurawal `{...}` tidak pernah dipakai di lirik, jadi paling aman kalau ragu.
- Catatan tidak ikut tersalin dan tidak ikut dicari, karena bukan bagian lirik.

Beberapa hal yang sudah diurus otomatis:

- Kalau ada tiga `==VERSE==`, tampilnya **Verse 1, Verse 2, Verse 3**. Mau menomori sendiri? Tulis `==VERSE 2==`.
- `==INTRO==` dan `==OUTRO==` yang **kosong** tidak ditampilkan di layar, supaya lirik tidak dipenuhi label. Tapi keduanya tetap ikut tersalin. Kalau isinya ada teks atau catatan, bagian itu tampil normal.
- Penanda di luar daftar ini, misalnya `==TAG==`, tetap ditampilkan sesuai tulisanmu.
- File tanpa penanda sama sekali tetap terbaca sebagai satu blok lirik.

---

## Yang bisa dilakukan pengunjung

**Mencari.** Satu kolom untuk judul, nomor, tag, dan isi lirik. Ia memaafkan cara mengetik: `kp1`, `KP 1`, dan `kp.1` sama-sama menemukan KP 1, dan `nama nya` menemukan lirik "nama-Nya". Nomor yang persis sama muncul paling atas, jadi KP 1 tidak kalah dari KP 10. Kolom ini menempel di atas layar saat daftar di-scroll.

**Mengenali lagu dari liriknya.** Di bawah tiap judul ada baris pertama chorus dengan warna abu-abu, karena chorus yang paling sering diingat orang. Lagu tanpa chorus menampilkan baris pertama bait.

**Menyalin.** Tombol **Salin lirik** di samping judul, dan tombol **Salin** di tiap bagian. Hasilnya bersih, tanpa tanda kurung dan tanpa judul:

```
Intro

Verse
Mari kita sambut sang raja
Mari kita puji nama-Nya

Chorus
Puji hosana, puji hosana
Puji hosana, mulia nama-Nya
```

**Pindah lagu.** Di bawah lirik ada tombol **Sebelumnya** dan **Berikutnya** dalam folder yang sama, jadi KP 1 langsung ke KP 2 tanpa kembali ke daftar. Agar urutannya benar, beri nama file dengan pola yang konsisten (`kp.1`, `kp.2`, ... `kp.10`).

**Menonton.** Kalau `Link:` diisi, video muncul di bawah judul.

- YouTube: link biasa, `youtu.be`, Shorts, dan link HP. Tambahan seperti `&t=1m30s` membuat video mulai dari menit itu.
- Vimeo dan file video langsung (`.mp4`, `.webm`) juga didukung.
- Link lain tampil sebagai tombol **Buka video** yang membuka tab baru.
- Video berhenti sendiri saat kamu pindah halaman.

---

## Memasang di GitHub Pages

1. Upload semua isi proyek ini ke repo, dengan `index.html` di root.
2. Buka **Settings → Pages**, pilih **Deploy from a branch**, lalu branch `main` dan folder `/ (root)`.
3. Tunggu satu atau dua menit sampai alamat websitenya muncul.
4. Buka `script.js` dan isi bagian atasnya:

```js
github: { user: "ellzxn", repo: "zedexenmultimedia", branch: "main" },
```

Dengan ini website membaca isi repo sendiri, jadi **lagu baru cukup di-upload tanpa menyentuh kode apa pun**. Setelah upload, tunggu sebentar sampai GitHub memperbarui halaman.

**Repo harus publik** agar deteksi otomatis berjalan. Kalau repo privat, kosongkan `user` dan `repo`, lalu daftarkan lagu secara manual di `songs.json`:

```json
[
  "kp/kp.1.txt",
  "nki/nki.1.txt",
  "lagu/marikitasambutsangraja.txt"
]
```

Website ini tidak bisa dibuka dengan mengklik `index.html` langsung dari komputer, karena browser memblokir pembacaan file lagu. Untuk mencoba di lokal, jalankan server kecil di folder proyek:

```
python3 -m http.server 8000
```

lalu buka `http://localhost:8000`.

---

## Font

Tampilan memakai **Coolvetica**. Font ini tidak ikut dalam repo, jadi unduh sendiri, ganti namanya menjadi `coolvetica.ttf` (atau `.otf`, `.woff`, `.woff2`), dan taruh di folder `fonts/`. Sebelum itu dilakukan, website memakai Helvetica atau Arial sebagai cadangan.

Coolvetica gratis untuk pemakaian pribadi. Untuk pemakaian komersial, periksa lisensinya.

---

## Mengatur tampilan

Warna ada di baris paling atas `style.css`:

```css
:root { --bg: #0f0f0f; --fg: #fff; --dim: #8c8c8c; --dim-on-light: #5c5c5c; }
```

| Variabel | Dipakai untuk |
|---|---|
| `--bg` | Latar halaman |
| `--fg` | Semua teks, garis, dan tombol |
| `--dim` | Tag dan baris pratinjau |
| `--dim-on-light` | Tag dan pratinjau saat baris berubah putih |

Nama dan urutan folder diatur di `CONFIG.folders` pada `script.js`. Folder yang tidak tercantum di sana tetap muncul, hanya saja di urutan paling akhir dan dengan nama dari nama foldernya.

---

## Isi repo

```
index.html     kerangka halaman
style.css      semua tampilan
script.js      pencarian, pembaca lagu, tombol salin, video
songs.json     daftar lagu cadangan (hanya dipakai bila GitHub tidak diisi)
fonts/         taruh Coolvetica di sini
kp/ nki/ lagu/ file lirik, satu lagu satu file .txt
```

---

## Kalau ada yang aneh

**Daftar lagu kosong atau "tidak bisa dimuat".** Biasanya website dibuka langsung dari file, bukan lewat GitHub Pages atau server lokal. Kemungkinan lain, `user` atau `repo` salah ketik, atau repo masih privat.

**Lagu baru tidak muncul.** Pastikan file berakhiran `.txt` dan berada di dalam folder, bukan di root repo. Lalu tunggu GitHub Pages selesai memperbarui halaman.

**Bagian lagu tidak tampil rapi.** Cek penulisan penandanya. Harus ada dua tanda sama dengan di kiri dan kanan, misalnya `==CHORUS==`, bukan `=CHORUS=`.

**Video menampilkan pesan dari YouTube.** Pemilik video melarang pemutaran di website lain. Pakai versi lain dari video itu, atau ganti ke link yang mengizinkan.

**Tag tidak muncul di filter.** Tag dibaca setelah file lagu dimuat di latar belakang, jadi beberapa detik pertama mungkin belum lengkap.

---

Dibuat untuk pelayanan, dengan satu aturan: tampilannya tidak boleh menghalangi liriknya.
