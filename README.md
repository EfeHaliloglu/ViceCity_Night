# 🌴 Vice City

80'ler Vice City / Miami temalı, Three.js ile **tamamen prosedürel** gece sahil dioraması. Harici model, resim veya font yok; her şey kodla üretilir.

Neon tabelalı art deco binalar, ıslak asfaltta yansıyan ışıklar, akan trafik (polis ve ambulans dahil), kaldırımda yürüyen insanlar, palmiyeler, iskele, tekneler, yağmur, havai fişek ve yıldızlı gece gökyüzü.

![Vice City](public/og.png)

## ▶️ Oynat / İzle

| Yol | Nasıl |
|---|---|
| **Web** | **<https://efehaliloglu.github.io/ViceCity_Night/>** adresini aç. Kurulum gerekmez, telefonda da çalışır. |
| **Çevrimdışı** | [`ViceCity.html`](https://efehaliloglu.github.io/ViceCity_Night/ViceCity.html) dosyasını indir ve **çift tıkla**. Kurulum ve internet gerekmez. |

Chrome, Edge veya Firefox (WebGL destekli güncel sürüm) önerilir.

## 🎮 Kontroller

| Girdi | İşlev |
|---|---|
| Sol tık + sürükle | Kamerayı döndür |
| Sağ tık + sürükle | Kamerayı kaydır |
| Fare tekerleği | Yakınlaş / uzaklaş |
| Dokunmatik | Tek parmak döndür, iki parmak yakınlaş / kaydır |
| Bir **neon tabelaya tıkla** | Söner / yeniden yanar |
| `R` | Yağmur aç/kapa (yağmurda ara sıra şimşek çakar) |
| `V` | VHS modu aç/kapa |
| `P` | Fotoğraf: görüntüyü PNG olarak indirir |
| `F` | Tam ekran |
| Tık / tuş (açılışta) | 4.8 sn'lik sinematik girişi atla |

Kameranın yakınlık/uzaklık mesafesi ve dikey açısı sınırlıdır (yer altına inilemez). Dikey (portre) ekranlarda görüş açısı ve mesafe otomatik ayarlanır.

Bir süre izleyince şunlar olur: polis arabası veya ambulans geçer, polis helikopteri yolu arama ışığıyla tarar, deniz üstünde havai fişek patlar, yunus sıçrar, kuş sürüsü geçer, yıldız kayar. Yaya geçidinde insanlar karşıya geçerken araçlar durur.

### Performans ve erişilebilirlik
- **Adaptif kalite:** kare süresi yavaşlarsa çözünürlük, yol yansıması, flare ve MSAA otomatik düşer; hızlanırsa geri çıkar. Dokunmatik cihazlarda orta seviyeden başlar.
- **Hareket azaltma:** işletim sisteminde `prefers-reduced-motion` açıksa titreme (flicker), VHS, şimşek, havai fişek ve sinematik giriş kapanır; çakarlar yavaş döner.

`?debug` parametresi (ör. `.../ViceCity_Night/?debug`) FPS sayacını ve ayar panelini açar (draw call, kalite seviyesi, yağmur, bloom, flare…).

## 🛠️ Geliştiriciler için

Node.js 18+ gerekir.

```bash
npm install
npm run dev            # http://localhost:5173  (?debug ile stats + GUI)
npm run build          # dist/ → GitHub Pages sürümü
npm run build:single   # dist-single/ViceCity.html → çift tıklanabilir tek dosya
npm run check          # duman testi: headless Chrome, konsol hatası, bütçe, trafik soak
```

`npm run check` yerel Chrome/Edge kullanır (`CHROME_PATH` ile yol verilebilir). Konsolda hata veya uyarı varsa, draw call > 250, üçgen > 600k, gerçek ışık > 10 ya da trafikte araçlar iç içe geçerse çıkış kodu 1 olur. Ekran görüntüsü almak için:

```bash
node scripts/check.mjs --shot out.png --cam 28,14,34,0,3,-4 --q "clean&rain=1" --adv 12
```

Debug parametreleri: `cam=x,y,z,tx,ty,tz`, `nointro`, `clean` (arayüzsüz), `rain=0..1`, `event=police|ambulance`, `t0=<sn>` (zamanı ileri al), `quality=<seviye>`, `adaptive`, `soak=<sn>`.

`main` dalına her push'ta GitHub Actions siteyi (ve çevrimdışı `ViceCity.html` dosyasını) otomatik yeniden yayınlar (`.github/workflows/pages.yml`).

**Teknoloji:** Vite, Three.js, `UnrealBloomPass` + özel geçişlerle post-process (bloom, anamorfik flare, vignette, grain, renk düzeltme, VHS), düzlemsel yol yansıması, `lil-gui` (yalnızca debug), `puppeteer-core` (yalnızca test).

## 📚 Belgeler

- [ROADMAP.md](ROADMAP.md): tasarım hedefi, sahne yerleşimi, teknik kurallar
- [Milestones.md](Milestones.md): uygulama planı ve ilerleme (M0–M10 tamam)
- [CHANGELOG.md](CHANGELOG.md): sürüm notları
