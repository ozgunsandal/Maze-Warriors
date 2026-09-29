# Maze Warriors

Three.js ile yapılmış, cozy görünümlü ama efektli bir labirent tank düellosu.

- **Modlar:** CPU'ya karşı veya aynı klavyede 2 oyuncu. Mobilde joystick ile yalnızca CPU'ya karşı oynanır.
- **Zorluk:** Easy, Medium ve Hard. Maze boyutunu ve CPU'nun zekâsını birlikte belirler.
- **Görünüm:** 2D üstten ortografik ve 3D açılı perspektif. Oyun sırasında `C` tuşuyla veya HUD butonuyla geçilir.
- **Kurallar:** Mermiler duvarlardan seker ve ateş edeni de vurabilir. Tek isabet öldürür. Her raundda yeni bir maze üretilir. İlk 5 raunda ulaşan kazanır.
- **Power-up'lar:**
  - ⚡ Lazer: anında atış, 5 sekme, ateş edene zarar vermez.
  - 💥 Saçma: tek atışta 7 saçma.
  - 🛡️ Kalkan: 6 saniye koruma.
  - 🔥 Hızlı Ateş: 6 saniye, basılı tutarak seri atış.

## Çalıştırma

```bash
npm install
npm run dev      # geliştirme sunucusu (LAN'dan telefonla da açılabilir)
npm run build    # dist/ klasörüne üretim çıktısı
npm run sim -- hard 40   # CPU'ya karşı CPU headless simülasyon (AI ayarı için)
```

## Kontroller

| | Hareket | Ateş |
|---|---|---|
| Oyuncu 1 | `W A S D` | `Space` |
| Oyuncu 2 | Ok tuşları | `Enter` |
| Mobil | Sol taraftaki joystick | Sağdaki 🔥 butonu |

`Esc` veya `P` oyunu duraklatır, `C` kamerayı değiştirir. CPU modunda iki tuş seti de çalışır.

### Gamepad

| Tuş | İşlev |
|---|---|
| Sol çubuk | Yön tabanlı sürüş (mobil joystick gibi) |
| D-pad | Tank kontrolü (ileri/geri, dönüş) |
| `A` / `X` / `RB` / `RT` | Ateş |
| `Start` | Duraklat / devam (menüde maçı başlatır) |
| `Y` / `Back` | Kamera 2D ↔ 3D |
| `B` | Duraklatma menüsünden çık |

- Menülerde D-pad veya sol çubukla gezinilir, `A` ile seçilir.
- CPU modunda tüm gamepad'ler Oyuncu 1'i yönetir, klavye veya dokunmatik de çalışmaya devam eder.
- 2 oyunculu modda tek gamepad Oyuncu 2'ye atanır (Oyuncu 1 klavyede kalır). İki gamepad varsa sırayla Oyuncu 1 ve Oyuncu 2'ye atanır.
- Ateş ederken ve ölünce titreşir (destekleyen kontrolcülerde).
- Maç sırasında gamepad ayrılırsa oyun duraklar.
- Tarayıcılar gamepad'i ancak sayfadayken bir tuşa basıldıktan sonra gösterir.
- Gamepad API yalnızca güvenli bağlamda (`https` veya `localhost`) çalışır. Telefondan `http://192.168…` LAN adresiyle açıldığında gamepad görünmez.

## Kod yapısı

| Dosya | İçerik |
|---|---|
| `src/config.js` | Hızlar, süreler ve zorluk ayarları |
| `src/maze.js` | Recursive backtracker ile maze üretimi, döngüler, BFS, spawn seçimi |
| `src/physics.js` | Daire-AABB çarpışması, ışın izleme, sekme |
| `src/tank.js` | Tank modeli ve animasyonları |
| `src/ai.js` | CPU: mermi tahminiyle kaçınma, sekmeli atış arama, BFS ile avlanma |
| `src/game.js` | Raund akışı, mermiler, lazer, power-up'lar |
| `src/stage.js` | Renderer, bloom, kameralar, bahçe ortamı |
| `src/effects.js` | Parçacıklar, şok dalgası, enkaz, ekran sarsıntısı |
| `src/audio.js` | Web Audio ile üretilen efektler ve müzik |
| `src/ui.js`, `src/input.js` | Arayüz, klavye ve dokunmatik giriş |
| `src/gamepad.js` | Gamepad sorgulama, oyuncu ataması, menü gezinme, titreşim |
