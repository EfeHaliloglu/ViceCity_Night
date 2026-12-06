# 🌴 Vice City

80'ler Vice City / Miami temalı, Three.js ile **tamamen prosedürel** gece sahil dioraması. Harici model, resim veya font yok; her şey kodla üretilir.

Neon tabelalı art deco binalar, ıslak asfalt, akan trafik, palmiyeler, iskele, tekneler ve yıldızlı gece gökyüzü.

## ▶️ Oynat / İzle

| Yol | Nasıl |
|---|---|
| **Web** | **<https://efehaliloglu.github.io/ViceCity_Night/>** adresini aç. Kurulum gerekmez, telefonda da çalışır. |
| **Çevrimdışı** | `ViceCity.html` dosyasına **çift tıkla**, tarayıcıda açılır. Kurulum ve internet gerekmez. |

Chrome, Edge veya Firefox (WebGL destekli güncel sürüm) önerilir.

## 🎮 Kontroller

| Girdi | İşlev |
|---|---|
| Sol tık + sürükle | Kamerayı döndür |
| Sağ tık + sürükle | Kamerayı kaydır |
| Fare tekerleği | Yakınlaş / uzaklaş |
| `V` | VHS modu aç/kapa |
| Tık / tuş (açılışta) | 4.8 sn'lik sinematik girişi atla |

Kameranın yakınlık/uzaklık mesafesi ve dikey açısı sınırlıdır (yer altına inilemez). `?debug` parametresi (ör. `.../ViceCity_Night/?debug`) FPS sayacını ve ayar panelini açar.

## 🛠️ Geliştiriciler için

Node.js 18+ gerekir.

```bash
npm install
npm run dev            # http://localhost:5173  (?debug ile stats + GUI)
npm run build          # dist/ → GitHub Pages sürümü
npm run build:single   # dist-single/ViceCity.html → çift tıklanabilir tek dosya
```

`main` dalına her push'ta GitHub Actions siteyi otomatik yeniden yayınlar (`.github/workflows/pages.yml`).

**Teknoloji:** Vite, Three.js, `UnrealBloomPass` ile post-process (bloom, vignette, grain, renk düzeltme, VHS), `lil-gui` (yalnızca debug).

## 📚 Belgeler

- [ROADMAP.md](ROADMAP.md): tasarım hedefi, sahne yerleşimi, teknik kurallar
- [Milestones.md](Milestones.md): uygulama planı ve ilerleme (M0–M9 tamam)
