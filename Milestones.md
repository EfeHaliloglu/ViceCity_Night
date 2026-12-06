# 🎯 NEON SAHİL — Milestones (Kilometre Taşları)

> Bu dosya `ROADMAP.md`'nin **uygulama planıdır**. Roadmap "ne yapılacak"ı anlatır; burası "hangi sırayla, neyi gösterince bitti sayılır, nerede risk var"ı anlatır.
> Tema sabit: **80'ler Miami / Vice City, gece, tek sahil yolu, solda neon binalar, sağda deniz + iskele + tekneler, akan trafik, model dışı siyah.**

---

## 0. Proje Özeti

| Konu | Karar |
|---|---|
| Ürün | Küçük ama detay yoğun, tarayıcıda çalışan 3D gece diorama'sı (120 m × ~65 m) |
| Stack | Vite + three (ES modules) + OrbitControls + EffectComposer/Bloom + lil-gui (`?debug`) |
| Kısıt | Dış asset yok (prosedürel geometri + `CanvasTexture` + shader), gerçek marka yok, seed'li RNG |
| Ölçek | 1 birim = 1 m, +X yol yönü, −Z binalar, +Z deniz |
| Bütçe | 60 FPS · < 250 draw call · < 600k üçgen · ≤ 10 gerçek ışık · ≤ 2 gölge ışığı |

### Çalışma ilkeleri (tüm milestone'lar için)
1. Milestone bitmeden sonrakine geçilmez; **Çıkış Kapısı (Exit Gate)** maddelerinin hepsi işaretlenmeli.
2. Her milestone sonunda: çalıştır → ekran görüntüsü → oran/renk/yerleşim öz-değerlendirmesi → kısa özet.
3. Performans bütçesi **baştan** izlenir (debug modunda stats + `renderer.info`); FAZ 11'e bırakılmaz.
4. Tüm sabitler `config.js`'te; her modül kendi dosyasında; `main.js` yalnızca kurulum + döngü.
5. Tekrarlayan obje → `InstancedMesh`, statik parça → `mergeGeometries`, materyal/doku paylaşımı baştan.

---

## 1. Genel Bakış

| # | Milestone | Roadmap Fazları | Çıktı (tek cümle) | Tahmini Yük |
|---|---|---|---|---|
| **M0** | Temel Altyapı | FAZ 1 | Siyah zeminde yerleşim planına uygun yer tutucular + kamera | S |
| **M1** | Sokak Omurgası | FAZ 2 | Yol, kaldırım, bordür, deniz duvarı — ıslak asfalt dahil | M |
| **M2** | Bina Cephesi | FAZ 3 | 8 art deco bina, canlı dükkan katları, yanık pencereler | XL |
| **M3** | Neon Kimliği | FAZ 4 | Tüm tabelalar + tüp figürler + animasyonlar + glow | L |
| **M4** | Gece Atmosferi | FAZ 5 | Gökyüzü, yıldız, ay, lambalar, sis — sahne "gece" olur | M |
| **M5** | Deniz Cephesi | FAZ 6 | Shader deniz, iskele, sallanan tekneler | L |
| **M6** | Canlı Sokak | FAZ 7 | Araç modelleri + havuzlu, çarpışmasız trafik | L |
| **M7** | Yoğunluk & Tema Ekleri | FAZ 8 | Sokak mobilyaları, palmiyeler, sahil detayları | M |
| **M8** | Sinematik Cila | FAZ 9 + 10 | Post-process, vignette, sinematik giriş, kamera presetleri | M |
| **M9** | Optimizasyon & Teslim | FAZ 11 | Bütçe doğrulama, 5 dk stabilite testi, final kontrol | M |

Yük: S ≈ yarım gün · M ≈ 1 gün · L ≈ 1.5–2 gün · XL ≈ 2–3 gün (tek geliştirici + AI asistan varsayımıyla).

### Bağımlılık Grafiği
```
M0 ─► M1 ─► M2 ─► M3 ─┐
       │              ├─► M4 ─► M7 ─► M8 ─► M9
       ├────► M5 ─────┤
       └────► M6 ─────┘
```
- M5 (deniz) ve M6 (trafik) M1'den sonra **paralel** ilerleyebilir; ancak yansımalar/ışıklar M3–M4'e bağlı olduğundan nihai görsel kontrol M4'te yapılır.
- M7 tüm sahne elemanlarına dokunduğu için M2–M6 bittikten sonra gelir.

---

## M0 — Temel Altyapı  *(FAZ 1)*
**Hedef:** Üzerine inşa edilecek sağlam, ölçülebilir iskelet.

**Teslimatlar**
- [ ] Vite projesi (`index.html`, `package.json`), `three`, `lil-gui`, `stats.js`
- [ ] `main.js`: renderer (ACES, sRGB, pixelRatio ≤ 2), kamera (fov 45), OrbitControls, resize, `clock.getDelta()` döngüsü
- [ ] `config.js` (ölçüler, `PALETTE`, hızlar) + `utils/random.js` (`mulberry32`)
- [ ] Gri yer tutucular: yol, bina bloğu, deniz düzlemi (koordinat planına birebir)
- [ ] Kamera: pos `(28,14,34)` → target `(0,3,-4)`; `minDistance 15`, `maxDistance 90`, `maxPolarAngle ≈ 82°`, damping
- [ ] `?debug` ile lil-gui + stats açılır; normal modda görünmez
- [ ] Klasör yapısı Roadmap §2 ile aynı (boş modül dosyaları dahil)

**Exit Gate:** Siyah arka plan, yer tutucular planla uyumlu, kamera sınırlar içinde; konsol temiz.

---

## M1 — Sokak Omurgası  *(FAZ 2)*
**Hedef:** Yukarıdan okunaklı, yakından detaylı zemin.

**Teslimatlar**
- [ ] `canvasTextures.js`: grenli asfalt (albedo + roughness), kaldırım karoları, sahil dalgalı pembe-krem desen
- [ ] Islak birikintiler (düşük roughness lekeleri) → neon yansımasına hazır
- [ ] Şerit çizgileri (çift sarı orta, beyaz kenar, aşınmış), 1 adet zebra geçit (x≈0 civarı)
- [ ] 15 cm bordürler (pahlı), yol–kaldırım yükseklik farkı
- [ ] Deniz duvarı (beton) + art deco korkuluk dikmeleri (`InstancedMesh`)
- [ ] Rögar kapakları, yağmur ızgaraları
- [ ] Zemin sınırları X ±60'ta kesilir, kenar plinth/`FogExp2` ile siyaha erime hazırlığı

**Exit Gate:** Yol düzeni yukarıdan net; yakın plan doku detayı var; **draw call < 40**.

---

## M2 — Bina Cephesi  *(FAZ 3)* — *sahnenin kalbi*
**Hedef:** 8 ayırt edilebilir ama ortak art deco dilli bina.

**Alt adımlar (sırayla)**
1. **2a – Bina üreticisi iskeleti:** parametreler `floors (3–5)`, `width (10–16)`, `depth (10–13)`, `color`, `style`, `shopType`; tek bina üret, birleştir.
2. **2b – Pencere sistemi:** çerçeve + iç derinlik, `InstancedMesh`; %35–50 yanık (sıcak sarı / soğuk mavi TV / pembe), yarı inik jaluzi.
3. **2c – Zemin kat dükkanı:** vitrin camı, sahte iç mekân (emissive panel + raf siluetleri), kapı, **dilimli kenarlı çizgili tente**.
4. **2d – Art deco kütüphanesi:** kaş saçak, silindirik köşe kulesi, pilasterler, ziggurat parapet, dikey fin, port-hole, cam tuğla (her binada ≥ 3).
5. **2e – Balkon & çatı:** kavisli balkonlar, su deposu, klima, anten, çatı kulübesi.
6. **2f – Dizilim:** Roadmap'teki 8 bina (Sunset Motel → Neon Nights) + 1–2 karanlık ara sokak (konteyner, kasalar).

**Exit Gate:** Binalar birbirinden ayrışıyor; dükkanlar canlı; arka/yan yüzler düşük detay; **bina draw call < 80**.

**Risk:** Geometri patlaması → `mergeGeometries` + materyal paylaşımını 2a'dan itibaren zorunlu tut.

---

## M3 — Neon Kimliği  *(FAZ 4)*
**Hedef:** Sahnenin imzası: okunabilir, parlayan, canlı tabelalar.

**Teslimatlar**
- [ ] Canvas yazı tabelaları (script/kalın font fallback, `shadowBlur` glow, emissive)
- [ ] Tüp figürler (`TubeGeometry`): **flamingo, palmiye, kokteyl bardağı** (+ ok, yıldız)
- [ ] Her binada ≥ 1 ana tabela; OPEN, VACANCY/NO VACANCY, BOAT RENTALS ok tabelası (M5 ile bağlanır)
- [ ] Montaj çerçeveleri/braketleri
- [ ] Animasyonlar: rastgele flicker (1 tabelada bozuk harf), CLUB NOCTURNA harf harf sıralı yanma, pembe↔camgöbeği geçişi
- [ ] Işık stratejisi: **≤ 8 gerçek PointLight**, gerisi additive radial-gradient sahte glow düzlemleri
- [ ] Tabela adları yalnızca Roadmap listesinden/özgün; **gerçek marka yok**

**Exit Gate:** Bloom açıkken yazılar okunur; renkler kaldırıma/ıslak yola vuruyor; flicker doğal (düzensiz).

---

## M4 — Gece Atmosferi  *(FAZ 5)*
**Hedef:** Sahne "gece"ye oturur, siyah çerçeve içinde vitrin gibi durur.

**Teslimatlar**
- [ ] `sky.js`: gradyan kubbe (`skyTop`→`skyHorizon`), kenarlarda siyaha erime
- [ ] Yıldızlar (`Points`, shader parıltısı), ay (halo'lu, deniz tarafı, alçak)
- [ ] Tek gölge atan `DirectionalLight` (ay, soğuk mavi), `HemisphereLight` (mor/lacivert)
- [ ] Retro kavisli sokak lambaları (~12 m arayla, iki kaldırım, `InstancedMesh`), sodyum turuncu; 3–4 gerçek `SpotLight`, gerisi sahte ışık havuzu
- [ ] `FogExp2` koyu mor; (ops.) lamba çevresi böcek/toz partikülleri

**Exit Gate:** En parlak öğeler neon + lambalar; ay ışığı çatı/denizde mavi vurgu; **toplam gerçek ışık ≤ 10**, gölge ışığı ≤ 2.

---

## M5 — Deniz Cephesi  *(FAZ 6)*
**Hedef:** Sakin ama canlı su, inandırıcı iskele ve tekneler.

**Teslimatlar**
- [ ] `sea.js`: yüksek segmentli düzlem + shader (Gerstner/sinüs, Fresnel, **ay yansıma yolu**, kıyıda **uzatılmış neon yansımaları**), duvarda köpük çizgisi
- [ ] `pier.js`: farklı tonlu aralıklı tahtalar, kazıklar (`InstancedMesh`), halat korkuluk, uçta kulübe/bank/lamba/can simidi, **BOAT RENTALS** neon oku
- [ ] `boats.js`: hız teknesi (iskelede), küçük yat (açıkta, direk ışığı, yanık kabin), kayık; (ops.) seyir halinde tekne + kırmızı/yeşil fenerler
- [ ] Sallanma animasyonu (pitch/roll/heave, farklı faz); gövdeler suya gömülü

**Exit Gate:** Ay ve neon yansımaları belirgin; tekneler havada durmuyor, suyla uyumlu sallanıyor.

---

## M6 — Canlı Sokak (Trafik)  *(FAZ 7)*
**Hedef:** Kesintisiz, çarpışmasız, sızıntısız trafik.

**Alt adımlar**
1. **6a – `carFactory.js`:** kama spor, cabrio, kutu sedan, taksi (+ ops. van); dönen tekerlek, far/stop emissive, far yer glow'u, plaka, altında gölge lekesi; renkler paletten.
2. **6b – `trafficSystem.js`:** şerit 1 `z=+1.75 →+X`, şerit 2 `z=−1.75 →−X`; spawn x=∓62, despawn x=±62; aralık 2–5 sn; şerit başı ≤ 3–4 araç; hız 10–18 m/s; **öndekine yaklaşınca yavaşlama**.
3. **6c – Object pool** + süspansiyon salınımı; (ops.) zebra geçitte kısa yavaşlama; uçlarda yumuşak giriş/çıkış.

**Exit Gate:** Araçlar hiç iç içe geçmiyor; farlar/stoplar parlıyor ve ıslak asfaltta iz bırakıyor; uzun çalışmada nesne sayısı sabit.

---

## M7 — Yoğunluk & Tema Ekleri  *(FAZ 8)*
**Hedef:** Hiçbir açıdan "boş" alan kalmaz; her ek dönem ve palete uygun.

**Sol kaldırım:** telefon kulübesi (içi aydınlık), yangın musluğu, çöp kovası, gazete otomatı, bank + palmiye saksısı, kulüp önü kadife ip + kırmızı halı, ara sokak detayı (konteyner, kasa, boru, yangın merdiveni), kafe masaları, park etmiş araç + scooter.
**Sağ kaldırım:** palmiyeler (10–12 m arayla, halka dokulu gövde, vertex shader ile hafif sallanma, **dipte yukarı bakan pembe/mor glow**), pastel art deco cankurtaran kulübesi (neon şeritli), bank/kovalar/bisiklet.
**Genel (ops.):** uzak gökdelen silüetleri, yavaş geçen ışıklı uçak/helikopter.

**Exit Gate:** Tüm açılardan dolu görünüm; **tema dışı hiçbir obje yok**; draw call hâlâ bütçede (instancing/merge).

---

## M8 — Sinematik Cila  *(FAZ 9 + FAZ 10)*
**Hedef:** Görüntüyü "film karesi"ne dönüştür ve sunumu hazırla.

**Post-process (FAZ 9)**
- [ ] `UnrealBloomPass` (≈ strength 1.1 / radius 0.6 / threshold 0.75), vignette pass, hafif film grain, gölge mor-mavi / parlak pembe-turuncu color grade
- [ ] (Ops.) VHS modu (`V`): kromatik sapma + tarama çizgileri
- [ ] Debug GUI: bloom, exposure, trafik yoğunluğu, flicker aç/kapa

**Kamera & Sunum (FAZ 10)**
- [ ] 4–5 sn sinematik giriş (denizden binalara), sonra kontrol kullanıcıda
- [ ] `C`: 4 preset (genel / sokak seviyesi / iskele ucu / kuş bakışı) — yumuşak geçişli
- [ ] `Space`: otomatik orbit aç/kapa
- [ ] Sol altta retro, yarı saydam yardım metni

**Exit Gate:** Kontrolsüz ışık lekesi yok; vignette ile model siyah zeminde vitrin gibi; tuş kısayolları çalışıyor.

---

## M9 — Optimizasyon & Teslim  *(FAZ 11)*
**Hedef:** Bütçeyi kanıtla, kararlılığı doğrula, teslim et.

| Metrik | Hedef | Ölçüm |
|---|---|---|
| FPS | 60 (orta laptop) | stats.js |
| Draw call | < 250 | `renderer.info.render.calls` |
| Üçgen | < 600k | `renderer.info.render.triangles` |
| Gerçek ışık | ≤ 10 | sahne taraması |
| Gölge ışığı | ≤ 2 | sahne taraması |

- [ ] Instancing/merge/materyal-doku cache denetimi, gereksiz pass/çözünürlük ayarı
- [ ] Sekme arka plandayken döngü durur; `delta` ≤ 0.1 sn
- [ ] **5 dk soak testi:** bellek ve FPS sabit (geometri/doku/obje sayısı büyümüyor)
- [ ] Konsol hata/uyarı sıfır
- [ ] Roadmap §6 detay kontrol listesi (bordür farkı, pencere derinliği, tente dilimleri, neon braketleri, dönen tekerlekler, ıslak yansıma, ışık havuzları, palmiye halkaları, kenar erimesi)
- [ ] Final liste: tüm istekler karşılandı mı · gerçek marka yok mu · dışarısı siyah mı
- [ ] `npm run build` temiz çıkıyor, `npm run preview` ile doğrulandı

**Exit Gate:** Bütçe tablosu yeşil + soak testi geçti = **v1.0**.

---

## M10 — Cila Paketi  *(v1.1)*
**Hedef:** Sahneyi yaşatmak ve ürün olarak cilalamak (ROADMAP dışı ek paket; tüm kurallar geçerli: dış asset yok, ≤ 10 gerçek ışık, bütçe).

- [x] **A:** ıslak yol yansıması (A1), anamorfik flare (A2), lamba konisi + kıyı sisi (A3), bulut / kayan yıldız / kuş (A4), yağmur modu (A5), rögar buharı (A6)
- [x] **B:** yayalar (B1), yaşayan pencereler (B2), fren lambası + polis + ambulans (B3), köpük izi / halkalar / yunus / uzak gemiler / fener (B4), helikopter + arama ışığı (B5), havai fişek (B6), tabela tıklama (B7)
- [x] **C:** yükleme ekranı (C1), dikey ekran (C2), adaptif kalite (C3), fotoğraf + tam ekran (C4), hareket azaltma (C5)
- [x] **D:** çevrimdışı dosya Pages'te (D1), favicon + meta + OG (D2), tarayıcıda doğrulama (D3), temizlik (D4), doküman + sürümleme (D5), `npm run check` (D6)
- [ ] ~~C6 prosedürel ses~~ — kullanıcı kararıyla yapılmadı

**Exit Gate:** `npm run check` yeşil (konsol temiz, ≤ 250 draw call, 10 ışık, soak'ta çarpışma yok).

---

## 2. Sürüm Etiketleri

| Sürüm | İçerik | Ne zaman |
|---|---|---|
| `v0.1` | M0 + M1 — çıplak ama doğru sokak | M1 sonu |
| `v0.3` | + M2 + M3 — neon binalar | M3 sonu |
| `v0.5` | + M4 + M5 — gece, deniz, iskele | M5 sonu |
| `v0.8` | + M6 + M7 — trafikli, dolu sahne | M7 sonu |
| `v1.0` | + M8 + M9 — cilalı ve optimize | M9 sonu |
| `v1.1` | + M10 — yaşayan, yağmurlu, yansımalı cila paketi | M10 sonu |

---

## 3. Risk Tablosu

| Risk | Etki | Önlem |
|---|---|---|
| Bina/pencere geometri patlaması | Draw call/FPS | M2a'dan itibaren merge + instancing; her alt adımda `renderer.info` kontrolü |
| Çok sayıda gerçek ışık | FPS çöker | Sabit bütçe (≤ 10); sahte glow düzlemleri standart çözüm |
| Bloom'un yazıları boğması | Tabela okunmaz | Threshold 0.75 + emissive yoğunluğu ayarı; M3'te bloom açıkken test |
| Islak yol yansımasının pahalı olması | FPS | Gerçek yansıma yerine envMap + sahte şerit; roughness harita ile |
| Trafikte üst üste binme / sızıntı | Görsel hata, bellek | Mesafe kontrolü + pool; M6 soak testi |
| Tema sapması (tutarsız obje/renk) | Kimlik kaybı | Her ekleme `PALETTE` ve 80'ler filtresinden geçer; M7 exit gate |
| Sekme geçişinde araç ışınlanması | Görsel hata | `delta` clamp 0.1, `visibilitychange` ile durdurma |
| Canvas font bulunmaması | Tabela görünümü farklı | Font fallback zinciri; tüm tabelalar canvas'ta tek yerden |

---

## 4. Roadmap'e Göre Eklemeler / Netleştirmeler

Temadan sapmayan, planı güçlendiren küçük kararlar:

1. **Her milestone için "Exit Gate"** ve sürüm etiketleri eklendi (Roadmap'te yalnızca faz bazlı kabul kriterleri vardı).
2. **FAZ 9 + FAZ 10 → tek milestone (M8):** ikisi de "son kullanıcı deneyimi" katmanı ve birbirine bağımlı (kamera sunumu post-process ile birlikte değerlendirilir).
3. **BOAT RENTALS neon oku** M3 listesinde izlenir, ama iskele bitince (M5) yerine bağlanır.
4. **Performans izleme M0'dan itibaren** (stats + `renderer.info` debug modunda) — FAZ 11'de sürpriz olmasın.
5. **Paylaşılan "FX bütçe tablosu"** (ışık sayısı, sahte glow listesi) M3'te başlar, M4–M7'de güncellenir; ≤ 10 gerçek ışık kuralı tek yerden takip edilir.
6. **Debug GUI genişlemesi** her milestone'da o modülün parametrelerini ekler (sadece `?debug`), M8'de toplanıp düzenlenir.

**Kapsam dışı (bilinçli olarak eklenmedi):** ses/müzik, gündüz–gece döngüsü, mobil dokunmatik özel arayüz, gerçek zamanlı ray-traced yansıma, harici model/doku dosyaları — hepsi temayı veya "dış asset yok" kuralını bozar ya da bütçeyi aşar.

---

## 5. İlerleme Takibi

| Milestone | Durum | Not |
|---|---|---|
| M0 Temel Altyapı | ✅ Tamam | Build temiz; headless ekran görüntüsüyle yerleşim doğrulandı |
| M1 Sokak Omurgası | ✅ Tamam | Draw call 21 (<40); asfalt+ıslak birikinti, çizgiler, zebra, bordür, kaldırımlar, duvar/korkuluk, rögar/ızgara; headless ekran görüntüsüyle doğrulandı |
| M2 Bina Cephesi | ✅ Tamam | 8 bina + 2 ara sokak; bina draw call ~6 (toplam 23 < 80), 49k üçgen; gerçek pencere derinliği, kavisli balkon, yuvarlak kule, tente, dükkan iç mekânları. Tabela slotları M3 için `window.__buildingInfo` içinde |
| M3 Neon Kimliği | ✅ Tamam | 12+ canvas tabela (harf bazlı shader animasyonu: bozuk harf, sıralı yanma, pembe↔camgöbeği), 4 tüp figür (flamingo, 2 palmiye, kokteyl), montaj braketleri, OPEN/VACANCY, 6 gerçek PointLight + sahte glow decal; draw call ~30-42 |
| M4 Gece Atmosferi | ✅ Tamam | Gradyan kubbe + 900 parıldayan yıldız + halo'lu ay; tek gölge ışığı (ay DirectionalLight); 19 retro sokak lambası (InstancedMesh) + ışık havuzları + halo + böcek partikülleri; 4 SpotLight (toplam gerçek ışık 10); FogExp2 + sahne kenarlarında siyaha erime (fog chunk yaması); draw call ~56-62 |
| M5 Deniz Cephesi | ✅ Tamam | Shader deniz (3 dalga, Fresnel+gökyüzü, ay yansıma yolu, neon/lamba yansıma şeritleri, duvar köpüğü, kenar erimesi); ahşap iskele (instanced tahta/kazık, halat korkuluk, T-baş, kulübe, bank, lamba, can simidi); BOAT RENTALS kapısı + neon oklar; 4 tekne (hız teknesi iskelede, yat açıkta, kayık, seyir halinde cruiser + seyir fenerleri) pitch/roll/heave ile; draw call ~70-75, 126k üçgen |
| M6 Canlı Sokak | ✅ Tamam | 4 prosedürel araç tipi (kama spor, cabrio, kutu sedan, taksi) instanced havuz (24 yuva), dönen tekerlekler (tek instanced mesh), far huzmesi/stop parıltısı/gölge lekesi, IDM takip modeli; 1 saatlik simülasyon soak: min aralık 11.8 m (çarpışma yok), aynı anda ≤8 araç, havuz sabit; draw call ~71-92, ~150k üçgen |
| M7 Yoğunluk & Tema Ekleri | ✅ Tamam | 10 + 2 saksı palmiye (halkalı gövde, yelpaze yaprak, vertex shader rüzgârı, dipte pembe/mor aşağıdan aydınlatma); telefon kulübesi (içi aydınlık), musluk, çöp kovası, gazete otomatı, bank, kadife ip + kırmızı halı, kafe masaları, park etmiş araç, scooter, bisiklet, kum şeridi + cankurtaran kulübesi, ara sokak yangın merdiveni; opsiyonel: uzak gökdelen silüetleri + yavaş geçen uçak; draw call ~75-106, ~178k üçgen |
| M8 Sinematik Cila | ✅ Tamam | MSAA'lı HDR hedef → UnrealBloom (0.65/0.5/1.0; Roadmap'in 1.1/0.6/0.75 değeri duvarları yıkadığı için kısıldı) → vignette + film grain + renk düzeltme + VHS (`V`) → OutputPass; debug GUI 'post' klasörü; 4.8 sn sinematik giriş (tıklama/tuşla atlanır). Kullanıcı isteğiyle HUD, `C` kamera presetleri ve `Space` orbit yok, yalnızca serbest kamera. Draw call ~118-147 |
| M9 Optimizasyon & Doğrulama | ✅ Tamam | Bütçe: ≤147 draw call (<250), ~246k üçgen (<600k), 10 gerçek ışık, 1 gölge ışığı. Soak 300 sn: minGap 11.97 m, 24 slotluk havuz sabit, sızıntı yok. Sekme gizliyken döngü durur, delta 0.1 sn ile sınırlı; CanvasTexture'lar cache'li; tüm tabela isimleri kurgusal. Yeni kod yok; yalnızca doğrulama. Tarayıcıda gerçek FPS ve konsol çıktısı elle doğrulanmadı (headless SwiftShader) |
| M10 Cila Paketi (v1.1) | ✅ Tamam | Islak yola düzlemsel yansıma, anamorfik flare, ışık konileri/kıyı sisi/buhar, bulut + kayan yıldız + kuşlar, yağmur modu (`R`), yaşayan pencereler, yayalar (yaya geçidinde araçlar durur), polis/ambulans + fren lambaları, helikopter arama ışığı, köpük izi/yunus/uzak gemiler/fener, havai fişek, tabela tıklama, yükleme ekranı, dikey ekran uyumu, adaptif kalite, fotoğraf (`P`) / tam ekran (`F`), `prefers-reduced-motion`, favicon/OG, `npm run check` duman testi. Ses bilinçli olarak yapılmadı. Draw call ≤ ~190 (<250), ~345k üçgen, 10 gerçek ışık |

> Durum simgeleri: ⬜ Başlamadı · 🟨 Devam ediyor · ✅ Exit Gate geçildi


