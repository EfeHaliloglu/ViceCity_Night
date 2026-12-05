# 🌴 NEON SAHİL — Vice City Temalı Three.js Sahnesi · Road Map

> **Hedef:** 80'ler Miami / Vice City havasında, gece vakti, tek bir çift şeritli sahil yolundan oluşan, küçük ama **detay yoğun** bir 3D diorama.
> Solda neon tabelalı, altı dükkanlı 3–5 katlı art deco binalar; sağda deniz, bir iskele ve tekneler; yolda sürekli akan trafik.
> Modelin dışında kalan her yer **siyah**.

---

## 0. Opus İçin Çalışma Kuralları (önce bunu oku)

1. **Fazları sırayla uygula.** Bir fazın "Kabul Kriterleri" tamamen sağlanmadan sonrakine geçme.
2. Her fazın sonunda projeyi çalıştır, **ekran görüntüsü al ve kendin değerlendir** (oran, renk, yerleşim). Sorun varsa düzelt.
3. **Dış asset yok.** Tüm modeller prosedürel (Three.js geometrileri), tüm dokular `CanvasTexture` veya shader ile üretilir. GLTF, resim, font dosyası indirme yok.
4. **Gerçek marka / logo / oyun içi isim kullanma.** Tabelalardaki tüm isimler özgün olmalı (aşağıdaki listeden seç).
5. Birim: **1 birim = 1 metre.** Gerçekçi ölçek kullan (kat yüksekliği ~3.2 m, araba ~4.5 m).
6. Rastgelelik **seed'li** olsun (`mulberry32` gibi) → her yenilemede aynı sahne oluşsun.
7. Her modül kendi dosyasında; `main.js` sadece kurulum ve döngü.
8. Kod yorumları Türkçe veya İngilizce olabilir, ama tutarlı ol.

---

## 1. Teknoloji Yığını

| Parça | Seçim |
|---|---|
| Build | **Vite** (vanilla JS, ES modules) |
| 3D | **three** (güncel sürüm, `three/addons/...` import yolu) |
| Kontrol | `OrbitControls` (sınırlı açı & mesafe) |
| Post-process | `EffectComposer` + `RenderPass` + `UnrealBloomPass` + `OutputPass` + özel vignette/grain pass |
| Debug | `lil-gui` (sadece `?debug` parametresiyle açılır) |
| Performans | `stats.js` (debug modunda) |

Renderer ayarları:
- `toneMapping = ACESFilmicToneMapping`, `toneMappingExposure ≈ 0.9`
- `outputColorSpace = SRGBColorSpace`
- `antialias: true`, `setPixelRatio(Math.min(devicePixelRatio, 2))`
- Gölgeler: **sadece 1–2 ışık** gölge atsın (ay ışığı + belki 1 sokak lambası), geri kalanı sahte.

---

## 2. Klasör Yapısı

```
neon-sahil/
├─ index.html
├─ package.json
├─ ROADMAP.md
└─ src/
   ├─ main.js                # renderer, kamera, döngü, composer
   ├─ config.js              # tüm sabitler: ölçüler, renkler, hızlar
   ├─ utils/
   │  ├─ random.js           # seed'li RNG
   │  ├─ canvasTextures.js   # tabela yazısı, pencere, asfalt, ahşap dokuları
   │  └─ geometryHelpers.js  # rounded box, merge yardımcıları
   ├─ world/
   │  ├─ ground.js           # yol, kaldırımlar, bordürler, şerit çizgileri
   │  ├─ buildings.js        # bina üretici
   │  ├─ neonSigns.js        # neon tabelalar + flicker
   │  ├─ streetProps.js      # lamba, palmiye, bank, yangın musluğu, telefon kulübesi...
   │  ├─ sea.js              # su shader'ı
   │  ├─ pier.js             # iskele
   │  ├─ boats.js            # tekneler
   │  └─ sky.js              # gökyüzü, yıldızlar, ay
   ├─ traffic/
   │  ├─ carFactory.js       # araba modelleri
   │  └─ trafficSystem.js    # spawn / hareket / despawn
   └─ post/
      └─ effects.js          # bloom, vignette, grain, renk düzeltme
```

---

## 3. Sahne Yerleşimi (Koordinat Planı)

Yol **X ekseni** boyunca uzanır. **−Z = binalar (sol)**, **+Z = deniz (sağ)**. Varsayılan kamera denizin üstünden binalara bakar.

```
 Z
 ↑   +40 ┤ ~~~~~~~~~~~~~~~~~~~~~~ DENİZ ~~~~~~~~~~~~~~~~~~~~~~~
 │       │      ⛵           ║ İSKELE (x≈+12, z 8→30)    🚤
 │   +8  ┤ ═══ deniz duvarı + korkuluk ════════════════════════
 │   +4  ┤ ··· sahil kaldırımı: palmiye + lamba ··················
 │   +1.75  →→→ şerit 1 (araçlar +X yönüne)
 │    0  ┤ - - - - - orta çizgi (sarı, çift) - - - - - - - - - -
 │  −1.75  ←←← şerit 2 (araçlar −X yönüne)
 │   −4  ┤ ··· bina önü kaldırımı: lamba, bank, musluk ···········
 │   −7  ┤ ▓▓ dükkan vitrinleri / tenteler ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓
 │  −20  ┤ ███ binaların arka cephesi ████████████████████████████
 └───────┴──────────────────────────────────────────────────→ X
       −60                       0                       +60
```

| Eleman | Aralık |
|---|---|
| Modelin toplam boyu | X: **−60 → +60** (120 m) |
| Yol (2 şerit + orta çizgi) | Z: −3.5 → +3.5 |
| Sol kaldırım | Z: −7 → −3.5 (bordür 15 cm yüksek) |
| Binalar | Z: −20 → −7 |
| Sağ sahil kaldırımı | Z: +3.5 → +8 |
| Deniz duvarı + korkuluk | Z ≈ +8 |
| Deniz | Z: +8 → +45, su seviyesi y = −1.2 |
| İskele | X ≈ +12, Z: +8 → +30 |
| Araç doğma / yok olma noktası | X = ±62 (yolun ucundan hemen sonra) |

**Sınırlar:** Zemin, deniz ve yol bu kutunun dışında **kesilir**. Arka plan `#000000`. Kenarlara doğru hafif koyu mor `FogExp2` ile yumuşak geçiş (sert kesim görünmesin ama dışarısı siyah kalsın).

---

## 4. Renk Paleti (config.js)

```js
export const PALETTE = {
  // Neonlar
  neonPink:    0xff2fa8,
  neonCyan:    0x2ff3ff,
  neonPurple:  0xb44bff,
  neonOrange:  0xff8a2b,
  neonGreen:   0x39ff88,
  neonYellow:  0xfff04a,
  // Art deco pastel cepheler (gece olduğu için koyulaştırılmış)
  decoPeach:   0xe8a98c,
  decoMint:    0x8fd6c0,
  decoLilac:   0xb9a3d9,
  decoSky:     0x8ec5e6,
  decoCream:   0xf1e2c4,
  decoCoral:   0xf08a7e,
  // Çevre
  asphalt:     0x1b1b22,
  sidewalk:    0x4a4650,
  sea:         0x061a2e,
  skyTop:      0x05030f,
  skyHorizon:  0x2a0f3d,
  sodiumLamp:  0xffb85c,
  moon:        0xdfe8ff,
};
```

Genel his: **pembe + camgöbeği** ana neon ikilisi, mor gökyüzü ufku, turuncu sodyum lambalar.

---

## 5. Fazlar

### FAZ 1 — Kurulum ve İskelet
**Görevler**
- [ ] Vite projesi, three, lil-gui kurulumu.
- [ ] `main.js`: renderer, `PerspectiveCamera` (fov 45), `OrbitControls`, resize, animasyon döngüsü (`clock.getDelta()`).
- [ ] `config.js` ve seed'li RNG.
- [ ] Sahneye referans için gri yer tutucu kutular (yol, bina bloğu, deniz düzlemi).
- [ ] Kamera başlangıç: `position (28, 14, 34)`, `target (0, 3, -4)`.
- [ ] OrbitControls sınırları: `minDistance 15`, `maxDistance 90`, `maxPolarAngle ≈ 82°` (yerin altına inmesin), `enableDamping`.

**Kabul Kriterleri:** Siyah arka plan üzerinde yerleşim planına uygun yer tutucular görünüyor, kamera sınırlar içinde dönüyor.

---

### FAZ 2 — Zemin: Yol, Kaldırımlar, Deniz Duvarı
**Görevler**
- [ ] **Asfalt:** `CanvasTexture` ile üretilmiş grenli asfalt + roughness varyasyonu. Yer yer **ıslak birikintiler** (düşük roughness lekeleri) → neonlar yolda yansısın (MeshStandardMaterial + `envMap` veya ekran-uzayı sahte yansıma şeritleri).
- [ ] **Şerit çizgileri:** ortada çift sarı çizgi, kenarlarda beyaz çizgi. Hafif aşınmış görünüm.
- [ ] **Yaya geçidi:** sahnenin ortasına yakın bir adet zebra geçit.
- [ ] **Bordürler:** 15 cm yükseklik, pahlı üst kenar.
- [ ] **Kaldırımlar:** kare karo deseni (dokuyla), sağ kaldırım pastel pembe-krem dalgalı desen (Miami sahil yürüyüş yolu havası).
- [ ] **Deniz duvarı:** beton duvar + beyaz art deco korkuluk (tekrarlı dikmeler → `InstancedMesh`).
- [ ] Kaldırım kenarlarında rögar kapakları, yol kenarında yağmur ızgaraları.

**Kabul Kriterleri:** Yukarıdan bakıldığında yol düzeni net okunuyor; yakından bakınca doku detayları görünüyor; draw call sayısı makul (< 40 bu fazda).

---

### FAZ 3 — Binalar (Sahnenin Kalbi)
Sol tarafa **7–8 bina** yan yana dizilir; aralarında 1–2 tanesinde dar ara sokak boşluğu olabilir (karanlık, içinde çöp konteyneri).

**Bina üreticisi parametreleri:** `floors (3–5)`, `width (10–16 m)`, `depth (10–13 m)`, `color`, `style ('deco' | 'streamline' | 'motel')`, `shopType`.

**Görevler**
- [ ] **Zemin kat = dükkan:** büyük cam vitrinler (iç mekân sahte: emissive arka panel + birkaç basit raf/kutu silueti), cam kapı, dükkan önü **çizgili tente** (pembe-beyaz, turkuaz-beyaz).
- [ ] **Üst katlar:** pencere ızgarası. Pencerelerin **%35–50'si yanık** (sıcak sarı, soğuk mavi TV ışığı, pembe varyasyonlar), bazılarında yarı inik jaluzi. Pencereler `InstancedMesh` veya birleştirilmiş geometri.
- [ ] **Art deco detaylar** (her binada en az 3'ü):
  - Pencere üstü yatay "kaş" saçaklar (eyebrow ledges)
  - Yuvarlatılmış köşe (köşe binasında silindirik kule)
  - Dikey kabartma şeritler / pilasterler
  - Basamaklı (ziggurat) çatı parapeti
  - Bina adının yazdığı dikey "fin" / kule
  - Port-hole (yuvarlak) pencereler
  - Cam tuğla bölümler
- [ ] **Balkonlar:** bazı binalarda kavisli beton balkonlar, metal korkuluk.
- [ ] **Çatı detayları:** su deposu, klima üniteleri, anten, çatı kapısı kulübesi.
- [ ] Binanın **arka ve yan yüzleri** sade ama siyaha gömülmüş halde (kamera oradan bakmayacak, düşük detay yeterli).
- [ ] Önerilen bina dizilimi (soldan sağa):
  1. Motel tipi, 3 kat, açık koridorlu — zeminde **SUNSET MOTEL** resepsiyonu
  2. 4 kat deco, nane yeşili — **ARCADE** salonu
  3. 5 kat köşe kuleli, şeftali — **PINK PELICAN HOTEL**
  4. 3 kat, lila — **VIDEO PALACE** (video kiralama) + yanında **PIZZA 24H**
  5. 4 kat streamline, gök mavisi — **CLUB NOCTURNA** (gece kulübü, kapı önünde kadife ip + kırmızı halı)
  6. 3 kat, krem — **LIQUOR & DELI**
  7. 5 kat, mercan — **CAFÉ TROPICANA** + üstte apartman
  8. 4 kat, nane — **NEON NIGHTS** bar

**Kabul Kriterleri:** Her bina birbirinden ayırt edilebiliyor ama ortak bir art deco dili var; zemin kat dükkanları canlı görünüyor; toplam bina draw call'u < 80 (geometri birleştirme şart).

---

### FAZ 4 — Neon Tabelalar
**Teknik yaklaşım (ikisi birlikte):**
1. **Yazı:** `CanvasTexture` üzerine kalın, el yazısı/script benzeri sistem fontuyla (ör. `"Brush Script MT", cursive` fallback'li) yazı çizilir; glow için canvas `shadowBlur` + emissive materyal.
2. **Neon tüp çerçeveler / şekiller:** `TubeGeometry` (CatmullRom eğrisi) ile palmiye, flamingo, kokteyl bardağı, ok, yıldız gibi basit siluetler. `MeshBasicMaterial` + yüksek renk değeri → bloom yakalar.

**Görevler**
- [ ] Her binada en az 1 ana tabela (yatay cephe tabelası veya dikey "blade" tabela).
- [ ] En az 3 adet **tüp şekilli neon figür**: flamingo, palmiye, kokteyl bardağı.
- [ ] Tabelaların arkasında ince metal montaj çerçevesi / braketler.
- [ ] **OPEN** yazılı küçük vitrin neonları, "VACANCY / NO VACANCY" motel tabelası.
- [ ] **Animasyonlar:**
  - Rastgele **titreme** (flicker) — özellikle 1 tabelada bir harf bozuk ve sürekli titresin.
  - Gece kulübü tabelasında harf harf yanan sıralı animasyon.
  - Bir tabelada iki renk arasında yavaş geçiş (pembe ↔ camgöbeği).
- [ ] Her ana tabelanın altına **zayıf renkli `PointLight` veya sahte ışık havuzu** (yere/duvara düşen renkli glow decal) → cephe ve kaldırım tabelanın rengini alsın.
- [ ] Gerçek PointLight sayısı **en fazla 8**; geri kalanı sahte glow düzlemleri (additive blending, radial gradient doku).

**Kabul Kriterleri:** Bloom açıkken tabelalar parlıyor ama yazılar okunabilir kalıyor; renkler kaldırıma ve ıslak yola yansıyor; titreme doğal (düzenli değil, rastgele).

---

### FAZ 5 — Gece Atmosferi ve Işıklandırma
**Görevler**
- [ ] **Gökyüzü** (`sky.js`): sahnenin arkasında büyük kubbe/küre, shader ile dikey gradyan (`skyTop` → `skyHorizon`), ufukta hafif mor-pembe ışıma. **Kubbe sadece model çevresinde**, yine de kenarlar siyaha erir.
- [ ] **Yıldızlar:** `Points`, hafif parıldama (shader'da zaman tabanlı).
- [ ] **Ay:** deniz tarafında, alçakta, büyük ve hafif halo'lu. Gölge atan tek `DirectionalLight` buradan gelir (soğuk mavi, düşük şiddet).
- [ ] **Ortam:** `HemisphereLight` (üst: koyu mor, alt: koyu lacivert), düşük şiddet.
- [ ] **Sokak lambaları** (`streetProps.js`): iki kaldırımda ~12 m arayla. Retro, kavisli direkli model. Işık rengi sıcak sodyum turuncu. Her birinin altında sahte ışık havuzu; sadece 3–4 tanesinde gerçek `SpotLight`.
- [ ] Lamba başlarında küçük böcek/toz parçacıkları uçuşsun (opsiyonel, `Points`).
- [ ] Hafif **sis** (`FogExp2`, koyu mor) — uzak kısımları yumuşatsın.

**Kabul Kriterleri:** Sahne açıkça gece; en parlak öğeler neonlar ve lambalar; ay ışığı denizde ve bina tepelerinde hafif mavi vurgu bırakıyor.

---

### FAZ 6 — Deniz, İskele ve Tekneler
**Deniz (`sea.js`)**
- [ ] `PlaneGeometry` (yüksek segment) + özel `ShaderMaterial`:
  - Vertex'te birkaç sinüs/Gerstner dalgası (küçük genlik, sakin gece denizi)
  - Fresnel ile kenarlarda gökyüzü rengi, dikkte koyu lacivert
  - **Ay yansıması:** aydan kameraya doğru uzanan, titreşen parlak yol
  - **Neon yansımaları:** kıyıya yakın suda dikey uzatılmış, dalgayla bozulan renkli şeritler (sahte ama etkili)
- [ ] Deniz duvarına vuran hafif köpük çizgisi.

**İskele (`pier.js`)**
- [ ] Ahşap tahtalar (her tahta hafif farklı ton, aralıklı), suya inen kazıklar (`InstancedMesh`), halat korkuluklar.
- [ ] İskele ucunda küçük kulübe veya bank, retro lamba, bir can simidi.
- [ ] İskele girişinde neon ok tabela: **BOAT RENTALS**.

**Tekneler (`boats.js`)** — 3–4 adet
- [ ] **Hız teknesi** (sivri burunlu, 80'ler offshore tarzı, beyaz gövde + pembe/turkuaz şerit) — iskeleye bağlı.
- [ ] **Küçük yat** — açıkta demirli, kabin pencereleri yanık, direk ışığı.
- [ ] **Kayık** — iskelenin yanında.
- [ ] (Opsiyonel) Uzakta seyir halinde yavaşça geçen bir tekne, seyir fenerleri (sol kırmızı, sağ yeşil) yanık.
- [ ] Tüm teknelerde **sallanma animasyonu** (pitch + roll + heave, her birinin fazı farklı).

**Kabul Kriterleri:** Su canlı ama sakin; ay ve neon yansımaları belirgin; tekneler suyla uyumlu sallanıyor ve gövdeleri suya gömülü görünüyor.

---

### FAZ 7 — Trafik Sistemi
**Araç modelleri (`carFactory.js`)** — 80'ler esintili, prosedürel, **gerçek marka değil**:
- [ ] **Kama tipi spor araba** (alçak, keskin hatlı, pop-up far havası)
- [ ] **Üstü açık cabrio** (beyaz deri koltuk hissi)
- [ ] **Kutu sedan** (uzun, düz hatlı)
- [ ] **Taksi** (sarı, tepe lambası yanık)
- [ ] (Opsiyonel) **Minibüs / van**
- [ ] Her araçta: gövde, cam (koyu, yansıtıcı), 4 tekerlek (dönen), ön farlar (emissive + öne uzanan sahte ışık konisi/yer glow'u), arka stoplar (kırmızı emissive), plaka.
- [ ] Gövde renkleri palet içinden: beyaz, pembe, turkuaz, siyah, kırmızı, gümüş.

**Trafik mantığı (`trafficSystem.js`)**
- [ ] Şerit 1: z = +1.75, yön +X. Şerit 2: z = −1.75, yön −X.
- [ ] Araçlar yolun bir ucunda (x = ∓62) **doğar**, diğer ucunda (x = ±62) **yok olur**. Sahne dışı siyah olduğu için doğma/yok olma görünmez; ek olarak son 2 metrede ölçek veya opaklık ile yumuşak çıkış uygulanabilir.
- [ ] Spawn aralığı rastgele (2–5 sn), her şeritte ekranda **en fazla 3–4 araç**.
- [ ] Araç hızları 10–18 m/s arası farklı; **aynı şeritte çarpışma yok** — öndeki araca yaklaşan yavaşlar (basit mesafe kontrolü).
- [ ] **Nesne havuzu (object pool):** araçlar yok edilip yeniden yaratılmaz, havuzdan alınıp geri bırakılır.
- [ ] Hafif süspansiyon salınımı (gövde çok az yukarı-aşağı).
- [ ] (Opsiyonel) Yaya geçidinde ara sıra kısa yavaşlama.

**Kabul Kriterleri:** Trafik kesintisiz ve doğal akıyor; araçlar asla iç içe geçmiyor; farlar ve stoplar bloom ile parlıyor ve ıslak asfaltta iz bırakıyor; bellek sızıntısı yok (uzun süre çalışınca nesne sayısı sabit).

---

### FAZ 8 — Sokak Detayları ve Tema Ekleri
Detay yoğunluğunu artıran, temadan sapmayan ekler:

**Sol kaldırım (bina önü)**
- [ ] Ankesörlü **telefon kulübesi** (içi aydınlık)
- [ ] Yangın musluğu, çöp kovası, gazete otomatı
- [ ] Bank + yanında saksıda küçük palmiye
- [ ] Gece kulübü önünde kadife ip direkleri ve kırmızı halı
- [ ] Ara sokakta çöp konteyneri, kasalar, duvarda boru, yangın merdiveni
- [ ] Dükkan önünde birkaç masa-sandalye (kafe önü)
- [ ] Park etmiş 1 araç (motor kapalı, farlar sönük) + 1 adet scooter/motosiklet

**Sağ kaldırım (sahil)**
- [ ] **Palmiye ağaçları** (prosedürel: kavisli segmentli gövde + yelpaze yapraklar) — 10–12 m arayla, rüzgârda çok hafif sallanma (vertex shader).
- [ ] Palmiyelerin dibinde **aşağıdan aydınlatma** (yukarı bakan pembe/mor spot glow) → çok Vice City.
- [ ] İskele girişinin yanında küçük kum şeridi üzerinde **pastel renkli cankurtaran kulübesi** (art deco, kenarında neon şerit).
- [ ] Bankalar, çöp kovası, korkuluğa yaslanmış bisiklet.

**Genel**
- [ ] Binaların arkasından uzakta görünen 1–2 gökdelen silüeti (sadece siluet + birkaç yanık pencere, siyaha eriyen) — **opsiyonel**, derinlik için.
- [ ] Gökyüzünde çok yavaş geçen, yanıp sönen ışıklı bir uçak veya helikopter (opsiyonel).

**Kabul Kriterleri:** Kameraya hangi açıdan yaklaşılırsa yaklaşılsın "boş" görünen alan kalmıyor; eklenen her obje palet ve dönemle uyumlu.

---

### FAZ 9 — Post-Processing ve Görsel Cila
- [ ] **UnrealBloomPass:** `strength ≈ 1.1`, `radius ≈ 0.6`, `threshold ≈ 0.75` (sadece emissive'ler parlasın, cepheler değil).
- [ ] **Vignette** (özel shader pass): kenarları siyaha karartsın — "model dışı siyah" fikrini destekler.
- [ ] **Film grain:** çok hafif.
- [ ] **Renk düzeltme:** gölgelerde mor-mavi, parlak noktalarda pembe-turuncu eğilim.
- [ ] (Opsiyonel) **"VHS Modu"** toggle: hafif kromatik sapma + tarama çizgileri (tuş: `V`).
- [ ] Debug GUI'de ayarlanabilir: bloom değerleri, exposure, trafik yoğunluğu, neon flicker açık/kapalı.

**Kabul Kriterleri:** Görüntü sinematik; neonlar parlak ama kontrolsüz "ışık lekesi" yok; vignette ile model siyah zemin üzerinde bir vitrin gibi duruyor.

---

### FAZ 10 — Kamera ve Sunum
- [ ] Başlangıçta **yavaş sinematik giriş**: kamera denizden binalara doğru 4–5 saniyelik kayma, sonra kontrol kullanıcıya geçer.
- [ ] `C` tuşu: hazır kamera açıları arasında geçiş (genel görünüm / sokak seviyesi / iskele ucundan / kuş bakışı).
- [ ] `Space`: otomatik yavaş orbit aç/kapa.
- [ ] Sol alt köşede küçük, şık yardım metni (retro font, yarı saydam).

---

### FAZ 11 — Performans ve Son Kontrol
**Bütçe hedefleri**

| Metrik | Hedef |
|---|---|
| FPS (orta seviye laptop) | **60** |
| Draw call | **< 250** |
| Üçgen sayısı | < 600k |
| Gerçek ışık (Point + Spot) | **≤ 10** |
| Gölge atan ışık | ≤ 2 |

**Görevler**
- [ ] Tekrarlayan objeler (pencere, korkuluk dikmesi, kazık, tahta, lamba, palmiye) → `InstancedMesh`.
- [ ] Statik bina parçaları → `BufferGeometryUtils.mergeGeometries`.
- [ ] Materyal paylaşımı (aynı renk = aynı materyal örneği).
- [ ] `CanvasTexture`'ları tek seferde oluştur ve cache'le.
- [ ] Sekme arka plandayken döngü dursun; `delta` 0.1 sn ile sınırlandırılsın (sekmeye dönünce arabalar ışınlanmasın).
- [ ] Konsolda hata/uyarı yok.
- [ ] Son kontrol listesi:
  - [ ] Tüm kullanıcı istekleri karşılandı mı? (yol, sol binalar + dükkanlar + neonlar, gece, sağda deniz + iskele + tekneler, akan trafik, sokak lambaları, araçlar uçta kayboluyor, dışarısı siyah)
  - [ ] Hiçbir tabela gerçek marka/oyun ismi içermiyor mu?
  - [ ] 5 dakika çalıştırınca bellek ve FPS sabit mi?

---

## 6. Detay Kontrol Listesi (Opus'un sık unuttuğu şeyler)

- Bordür ile yol arasında **yükseklik farkı** var mı?
- Pencerelerin **çerçevesi ve iç derinliği** var mı (cephe ile aynı düzlemde düz doku olmasın)?
- Tentelerin **kenarında saçak/dilimli kenar** var mı?
- Neon tüplerin arkasında **montaj braketi** var mı?
- Tekerlekler **dönüyor** mu, araçların altında **koyu gölge lekesi** var mı?
- Tekne gövdeleri suyla kesişiyor mu, havada mı duruyor?
- Islak asfaltta neon / far **yansıması** var mı?
- Lamba ışıkları yere **ışık havuzu** bırakıyor mu?
- Palmiye gövdesinde **halka dokusu** var mı?
- Sahnenin kenarları **siyaha eriyor** mu, yoksa keskin bir "masa kenarı" mı görünüyor? (Kenarda hafif bir alt taban/plinth bırakmak da kabul edilebilir.)

---

## 7. Opus'a Verilecek Başlangıç Promptu (kopyala-yapıştır)

```
Bu klasördeki ROADMAP.md dosyasını baştan sona oku. Three.js + Vite ile
"Neon Sahil" adlı Vice City temalı gece sahnesini bu yol haritasına göre
inşa edeceksin.

Kurallar:
- Fazları sırayla uygula, her fazın sonunda "Kabul Kriterleri"ni tek tek
  kontrol et ve bana kısa bir özet ver.
- Her fazdan sonra sahneyi çalıştırıp ekran görüntüsü alarak görsel kontrol yap.
- Dış asset kullanma; her şey prosedürel geometri, CanvasTexture ve shader.
- Gerçek marka, logo veya oyun içi isim kullanma.
- Performans bütçesini (bölüm FAZ 11) baştan gözet.

FAZ 1 ile başla.
```
