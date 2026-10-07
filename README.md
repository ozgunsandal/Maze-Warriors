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

## Hangar: tanklar ve ödüllü reklam

Menüdeki **Hangar** butonu tank seçim panelini açar. 1 ücretsiz ve 10 kilitli tank vardır. Tanklar yalnızca görünümdür: hız, çarpışma ve namlu ucu her tankta aynıdır.

| Nadirlik | Reklam | Tanklar |
|---|---|---|
| Standart | ücretsiz | Sentinel |
| Nadir | 1 ödüllü reklam | Arctic Wolf, Jungle Viper, Urban Ghost, Crimson Fury |
| Epik | 2 ödüllü reklam | Tiger Shark, Golden Eagle, Neon Phantom |
| Efsanevi | 3 ödüllü reklam | Magma Titan, Royal Dragon, Chrome Reaper |

- **Önizleme:** Tanklar 3D önizlemede fare ya da dokunmatikle döndürülür. Bırakınca atalet var, bir süre sonra kendi kendine döner.
- **Kilit açma:** Kilitli tank seçilip "Reklam izle"ye basılır. Ödül yalnızca reklam sonuna kadar izlendiğinde verilir. GD'de bu `SDK_REWARDED_WATCH_COMPLETE`, Y8'de `adViewed` ile anlaşılır. Erken kapatılan reklam ilerleme vermez.
- **Kayıt:** İlerleme yalnızca bu cihazda tutulur (`localStorage` → `mw.garage`). Her izlenen reklam hemen kaydedilir, yarım kalan ilerleme kaybolmaz. Son reklamla tank açılır ve otomatik kuşanılır.
- **Kim hangi tankla oynar:** CPU modunda oyuncu kendi tankını seçer. 2 oyunculu modda her oyuncu ayrı seçer (Hangar'da Oyuncu 1 / Oyuncu 2 sekmeleri). CPU ve menü arkasındaki demo, kilitliler dahil rastgele bir tankla gelir.
- **Takım işaretleri:** Takım rengi her tankta korunur (yerdeki nişangah, taret bandı, flama). Böylece iki oyuncu aynı tankı seçse de ayırt edilir.
- **Kendi sitemiz:** Reklamsız build'de (`npm run build`) tüm tanklar ücretsiz açıktır.
- **GD şartı:** GD'de ödüllü reklamların çalışması için geliştirici panelinde oyunun **Rewarded Ads** seçeneği açık olmalıdır.
- **Yerel test:** Geliştirme modunda `http://localhost:5173/?ads=mock` sahte reklam gösterir. Kilit açma akışı SDK olmadan denenebilir. Bu kod üretim build'lerine girmez.
- **Tasarımlar** [src/skins.js](src/skins.js), **dokular** [src/art.js](src/art.js), **panel** [src/garage.js](src/garage.js) dosyasındadır.

## Portallar ve reklamlar (GameDistribution, Y8, Playgama)

Her portal kendi SDK'sıyla ayrı derlenir. Build yalnızca o portalın SDK'sını içerir.

```bash
npm run build:gd    # GameDistribution → dist-gd/  (zip'leyip GD'ye yükle)
npm run build:y8    # Y8               → dist-y8/  (zip'leyip Y8'e yükle)
npm run build:playgama # Playgama Bridge → dist-playgama/
npm run build       # kendi sitemiz, reklamsız → dist/
npm run build:all   # dördü birden
npm run dev:gd      # GD SDK'sıyla yerel geliştirme
npm run dev:y8      # Y8 SDK'sıyla yerel geliştirme
npm run dev:playgama # Bridge'in "mock" platformuyla yerel geliştirme
```

- **Kimlikler** [src/ads.js](src/ads.js) dosyasındadır: GD oyun kimliği, Y8 App ID ve Y8 Game ID.
- **Reklam yerleşimi** (GD inceleme şartlarına göre):
  - Preroll: menüdeki oynat butonu (Deploy), maç başlamadan önce. Y8'de `type: 'start'`.
  - Midroll: maç sonu ekranındaki "Tekrar savaş" ve duraklatma menüsündeki "Yeniden konuşlan" (Y8'de `next`); iki ekrandaki "Karargâha dön" (Y8'de `browse`).
  - Reklamlar yalnızca kullanıcı tıklamasıyla, oyun oynanmıyorken çağrılır. Reklam sıklığını SDK'lar kendisi sınırlar (GD bu oyun için midroll aralığını 120 sn olarak döndürüyor, Y8 yaklaşık 180 sn).
- **Reklam sırasında:** Oyun döngüsü tamamen durur. Ses bağlamı askıya alınır, kullanıcı reklama tıklasa bile ses açılmaz. Klavye ve gamepad yok sayılır.
- **Reklam gelmezse** (engelleyici, frekans sınırı, dolgu yok, SDK hatası) oyun beklemeden devam eder. Reklam 8 sn içinde başlamazsa da devam edilir.
- **Portal build'lerinde "More Games" yoktur.** GD ve Y8 oyun içinde dışarı giden bağlantıya izin vermez. Butonlar, metinleri ve stilleri [src/moregames.js](src/moregames.js) modülündedir. Bu modül yalnızca kendi site build'inde dinamik olarak yüklenir, portal build'lerine hiçbir izi girmez.
- **Yazı tipleri oyuna gömülüdür** ([src/fonts.css](src/fonts.css), [src/fonts/](src/fonts)). Google Fonts'a istek yapılmaz, oyun çevrimdışı da doğru yazı tipiyle açılır. Harf aralığına göre bölünmüştür: yalnızca ekrandaki dilin dosyası indirilir (16 dosya, toplam ~300 KB). Lisanslar [src/fonts/LICENSES.md](src/fonts/LICENSES.md) dosyasındadır (SIL OFL 1.1).
- **Güvenlik kontrolü:** Portal build'inde happykidgames adresi, "more games" izi, `<a href="http…">` `window.open` ya da Google Fonts adresi kalırsa build hata verip durur (`vite.config.js` → `no-outgoing-links`).
- **Yollar göreli** (`base: './'`), çünkü portallar oyunu bir alt klasörden sunar.

### GD'ye yükledikten sonra

GD, SDK entegrasyonunu doğrulamak için yükleme panelindeki iframe içinde bir preroll reklamının **sonuna kadar izlenmesini** ister. Upload sekmesinde oyunu iframe'de açıp Deploy'a bas ve reklamı atlamadan izle, sonra "Request Activation" butonuna tıkla. Yerelde test reklamı görmek için tarayıcı konsolunda `gdsdk.openConsole()` çalıştırıp açılan araç çubuğundaki "Demo VAST tag" butonuna bas (kapatmak için localStorage'ı temizle).

### Playgama

Playgama Bridge SDK v2 kullanılır. Bridge betiği build sırasında `index.html`'e eklenir, `playgama-bridge-config.json` (varsayılanlarla `{}`) yanına konur. Bridge oyunu Playgama'nın yanı sıra ortak platformlara (Yandex, VK, CrazyGames, Facebook vb.) da dağıtır.

- **Açılış:** `bridge.initialize()` → kayıtlar Bridge storage'dan okunur → ilk kare çizilince `game_ready` gönderilir (Bridge'in kendi yükleme logosu o zaman kalkar).
- **Kayıtlar:** Playgama doğrudan `localStorage` kullanımını yasaklar. Tüm kayıtlar (dil, ayarlar, ses tercihleri, Hangar ilerlemesi) [src/store.js](src/store.js) üzerinden geçer: Playgama'da Bridge storage, diğer build'lerde localStorage.
- **Reklamlar:** Oyun başında reklam yok (Deploy reklamsız). Geçiş reklamı yalnızca molalarda: "Tekrar savaş", "Yeniden konuşlan", "Karargâha dön". Aralığı Bridge sınırlar (en az 60 sn); erken çağrı `failed` döner ve oyun beklemeden devam eder. Ödüllü reklamda ödül yalnızca `rewarded` durumunda verilir.
- **Platform olayları:** `AUDIO_STATE_CHANGED` sesi kapatır/açar, `PAUSE_STATE_CHANGED` oyunu durdurur ve maç sürüyorsa ateşkes menüsünü açar.
- **Ses düğmesi:** Ana menüde, dil düğmesinin yanında (tüm build'lerde). Sekme gizlenince ses her build'de susturulur.
- **Geniş ekran:** Masaüstünde oyun alanı en fazla 2:1 olur; daha geniş ekranlarda iki yanda koyu boşluk kalır (yalnızca Playgama build'i).
- **Dil:** Oyun `bridge.platform.language` ile oyuncunun dilinde açılır (desteklenmiyorsa İngilizce); oyuncunun kendi seçimi her zaman önceliklidir. Yandex ve VK'da bu Rusça demektir.
- **Yükleme:** `dist-playgama/` içeriği zip'lenir (`index.html` zip'in kökünde). Oyun Playgama Developer panelinden yüklenir; yerelde Bridge "mock" platformda çalışır, reklamlar desteklenmez görünür ve Hangar tankları açık gelir.

### Y8 notu

Y8'de otomatik giriş (`autoLogin`) yalnızca oyunun Y8 sayfasında çalışır. Localhost'ta konsolda görülen "The states do not match" hatası bu yüzdendir ve reklamları etkilemez.

## Diller

Oyun İngilizce, Türkçe, Rusça, Arapça, Portekizce, Almanca ve Fransızca destekler.

- Açılış dili sırasıyla: kullanıcının kayıtlı seçimi → cihaz dili (Playgama'da `bridge.platform.language`, diğer build'lerde tarayıcının dil listesi) → İngilizce. Bölge kodu yok sayılır (`pt-BR` → Portekizce). Desteklenmeyen bir cihaz dilinde oyun İngilizce açılır.
- Menünün sağ üstündeki dil butonundan seçilen dil kaydedilir (`mw.lang`, [src/store.js](src/store.js)). Sonraki açılışlarda cihaz dili yerine o dil kullanılır.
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
| `src/skins.js` | 11 tank tasarımı, ortak model üreticisi, tanka özel süsler/animasyonlar/efektler |
| `src/garage.js` | Hangar paneli, 3D döndürülebilir önizleme, ödüllü reklamla kilit açma, yerel kayıt |
| `src/ads.js` | Portal reklam katmanı: GD, Y8 ve Playgama Bridge SDK yükleme, preroll/midroll, ödüllü reklam, oyunu durdurma ve susturma |
| `src/store.js` | Kalıcı kayıtlar: localStorage ya da Playgama Bridge storage (açılışta belleğe alınır, yazmalar toplu gönderilir) |
| `vite.config.js` | Göreli yollar, portal modları (`gd`, `y8`), portal build'lerinde dış bağlantı kontrolü |
| `src/moregames.js` | "More Games" butonları; yalnızca kendi site build'inde yüklenir |
| `src/quiet.js` | Three.js konsol çıktısını susturur (hatalar yalnızca geliştirme modunda) |
| `index.html` | Satır içi yükleme ekranı (logo + ilerleme çubuğu), menü ve HUD iskeleti |
