# Maze Warriors — battle-art

Three.js ile yapılmış bir labirent tank düellosu. Bu dal (`battle-art`) askeri harp alanı temasını içerir. Cozy bahçe teması `main` dalındadır.

- **Modlar:** CPU'ya karşı veya aynı klavyede 2 oyuncu. Mobilde joystick ile yalnızca CPU'ya karşı oynanır.
- **Zorluk:** Easy, Medium ve Hard. Maze boyutunu ve CPU'nun zekâsını birlikte belirler.
- **Görünüm:** 2D taktik (üstten ortografik) ve 3D saha (açılı perspektif). Oyun sırasında `C` tuşuyla veya HUD butonuyla geçilir.
- **Kurallar:** Mermiler duvarlardan seker ve ateş edeni de vurabilir. Tek isabet öldürür. Her muharebede yeni bir maze üretilir. 5 zafere ulaşan savaşı kazanır.
- **İkmal sandıkları:** Gökten düşer, yere inince alınabilir.
  - Lazer: anında atış, 5 sekme, ateş edene zarar vermez.
  - Saçma: tek atışta 7 saçma.
  - Kalkan: 6 saniye koruma.
  - Seri ateş: 6 saniye, basılı tutarak seri atış.

## Diller

Oyun İngilizce, Türkçe, Rusça, Arapça, Portekizce, Almanca ve Fransızca destekler.

- Varsayılan dil her zaman İngilizcedir. Cihaz dili okunmaz.
- Menünün sağ üstündeki dil butonundan seçilen dil `localStorage`'a (`mw.lang`) kaydedilir. Sonraki açılışlarda oyun o dille başlar.
- Arapça sağdan sola (RTL) gösterilir. HUD, takım kartları ve mobil kontroller oyun alanına bağlı olduğu için yön değiştirmez.
- Latin dışı alfabeler için yedek yazı tipleri kullanılır: Kiril için Russo One ve Roboto Condensed, Arapça için Lalezar ve Cairo.
- Çeviriler [src/i18n.js](src/i18n.js) dosyasındadır. Yeni bir metin için tüm dillere aynı anahtar eklenir. `missingKeys()` eksik anahtarları listeler.

## Battle teması

- **Harita:** Beton plakalı arena, kenarında uyarı şeridi. Duvarlar köşe direkleri olan jersey beton bariyerler, bir kısmının üstünde dikenli tel. Arena dışında yanan tank enkazları, variller, tanksavar kirpileri, kum torbaları, kuru ağaçlar ve kraterler.
- **Tanklar:** Takım kamuflajlı (çöl kızılı / zeytin yeşili) zırhlı tanklar. Palet, yedigen taret, namlu freni, takım rengi taret bandı ve anten flaması, yerde takım nişangahı.
- **Efektler:** İz mermileri, metal sekme kıvılcımı, namlu alevi ve barut dumanı. Patlamada alev topu, kara duman sütunu, şarapnel, kor, şok dalgası ve yanık izi. Havada kül ve kor.
- **Işık ve son işlem:** Alacakaranlık ışığı, ACES tonlama, bloom. Özel bir geçişle sıcak/soğuk renk ayrımı, vinyet ve film greni.
- **Ses:** Tank topu, metalik sekme, ağır patlama, telsiz bipi, saldırı sireni. Müzik: savaş davulları ve re minör bas ostinatosu.
- **Arayüz:** Stencil başlıklar (Black Ops One) ve Rajdhani gövde metni. Kırpık köşeli paneller, uyarı şeritleri, zafer çentikleri, telsiz tarzı bildirimler, nişangah biçimli mobil kontroller.
- Dokuların hepsi kodla üretilir ([src/art.js](src/art.js)), harici asset yoktur.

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
| `src/tank.js` | Zırhlı tank modeli ve animasyonları |
| `src/ai.js` | CPU: mermi tahminiyle kaçınma, sekmeli atış arama, BFS ile avlanma |
| `src/game.js` | Raund akışı, mermiler, lazer, power-up'lar |
| `src/stage.js` | Renderer, bloom + renk/vinyet/gren, kameralar, harp alanı ortamı, bariyerler |
| `src/art.js` | Prosedürel dokular (beton, toprak, kamuflaj, sandık, uyarı şeridi) ve malzemeler |
| `src/effects.js` | Parçacıklar, şok dalgası, enkaz, ekran sarsıntısı |
| `src/audio.js` | Web Audio ile üretilen battle efektleri ve savaş davulu müziği |
| `src/ui.js`, `src/input.js` | Arayüz, klavye ve dokunmatik giriş |
| `src/gamepad.js` | Gamepad sorgulama, oyuncu ataması, menü gezinme, titreşim |
| `src/i18n.js` | 7 dil çevirileri, dil seçimi ve kaydı, DOM'a uygulama |
| `src/quiet.js` | Three.js konsol çıktısını susturur (hatalar yalnızca geliştirme modunda) |
| `index.html` | Satır içi yükleme ekranı (logo + ilerleme çubuğu), menü ve HUD iskeleti |
