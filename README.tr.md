[English](README.md)

# Vrigo

Romancılar ve hikâye anlatıcıları için masaüstü yazı stüdyosu. Metin, kurgu planı, karakterler ve
biten kitap tek yerde, kendi bilgisayarında sıradan dosyalar olarak durur. Yapay zekâ isteğe
bağlıdır; istersen de içeri nasıl gireceğine sen karar verirsin.

![Yazı sayfası: kâğıt görünümünde bir bölüm, solda bölüm ve sahne ağacı](docs/screenshots/tr/editor.jpg)

Tauri 2 ile yazıldı: Rust motoru, React arayüzü. GPL-3.0-or-later lisanslı, ücretsiz ve açık kaynak.

## İndirme

[Sürümler sayfasından](../../releases/latest) birini seç:

| Dosya | Kime göre |
| --- | --- |
| `Vrigo_…_x64-setup.exe` | Çoğu kişi için. Kendi kullanıcı hesabına kurar, yönetici izni istemez. |
| `Vrigo_…_x64_en-US.msi` | Yönetilen bilgisayarlar ya da tüm kullanıcılar için kurulum. |
| `Vrigo_…_x64-portable.zip` | Kurulumsuz: aç ve `vrigo.exe` dosyasını çalıştır. WebView2 gerekir (Windows 11'de hazır gelir). Kitaplar ve ayarlar kurulu sürümle aynı yerlerde durur. |

[Scoop](https://scoop.sh) ile (taşınabilir paketi kurar):

```powershell
scoop bucket add vrigo https://github.com/adonim778/Vrigo
```

```powershell
scoop install vrigo
```

`.exe` ya da `.msi`den yalnızca birini kullan. İstersen [kendin de derleyebilirsin](#kaynaktan-derleme).
 Vrigo bir Windows uygulaması; Windows 11'de geliştirildi ve denendi,
Windows 10'da henüz denenmedi. Kurulum dosyası imzalı değil; SmartScreen ilk açılışta uyarabilir.

## İçindekiler

- [Yazmak](#yazmak)
- [Hikâyeyi planlamak](#hikâyeyi-planlamak)
- [Gidişatı izlemek](#gidişatı-izlemek)
- [Kitaplık](#kitaplık)
- [Hiçbir şeyi kaybetmemek](#hiçbir-şeyi-kaybetmemek)
- [Kendine göre ayarlamak](#kendine-göre-ayarlamak)
- [Kendi yapay zekânı getir](#kendi-yapay-zekânı-getir)
- [Verilerin](#verilerin)
- [Kaynaktan derleme](#kaynaktan-derleme)
- [Nasıl çalışıyor](#nasıl-çalışıyor)
- [Katkı](#katkı)
- [Lisans](#lisans)

## Yazmak

- Boş roman, üç perdelik kurgu, uzun metraj senaryo ya da dizi bölümü şablonuyla başla.
- Bölüm açılışları ve roman paragraflarıyla kâğıt görünümü ya da düz, geniş sayfa.
- Sürükleyip sıralanan bölüm ve sahne ağacı; her sahnede kelime sayısı ve durum.
- Üstte duran ya da süzülen araç çubuğu: istediğin yere sürükle, dikey yap, katla.
- Odak modu, paragraf odağı ve isteğe bağlı daktilo sesi.
- Metinde karakter adları vurgulanır; üzerine gelince kartı açılır.
- Seçili metni tek tıkla diyaloğa çevirme ve kendi ekleme kısayolların.
- Karşılıklı sayfa görünümü ve senaryo modu.
- Kitabın tamamında arama. Bul ve değiştir, ek almış Türkçe biçimlere sen seçmedikçe dokunmaz.
- Fazla boş satır ve çift boşluk temizliği.
- `Ctrl+K` ile komut paleti.

![Sayfanın yanında dikey duran süzülen araç çubuğu ve yerleşim menüsü](docs/screenshots/tr/toolbar.jpg)

## Hikâyeyi planlamak

**Hikâye panosu.** Her sahne, bölümünün altında bir kart: özet, karakterler, mekân ve durum.

![Üç bölüm sütunlu hikâye panosu](docs/screenshots/tr/board.jpg)

**Karakterler ve ilişkiler.** Ayrıntılı karakter kartları ve kimin kime ne olduğunu gösteren ağ.

| | |
| --- | --- |
| ![Karakter kartı](docs/screenshots/tr/characters.jpg) | ![İlişki ağı](docs/screenshots/tr/relationships.jpg) |

**Zaman çizelgesi ve kartlar.** Kesin, yaklaşık ya da göreli tarihli olaylar. Not, fikir,
yapılacak, sonradan karşılığı verilecek ipucu, mekân ve evren kuralı kartları.

| | |
| --- | --- |
| ![Zaman çizelgesi](docs/screenshots/tr/timeline.jpg) | ![Kartlar](docs/screenshots/tr/cards.jpg) |

Ayrıca kendi listelerini ekleyebildiğin bir isim üreteci ve tıkandığında atabileceğin hikâye zarları
var.

## Gidişatı izlemek

- Günlük kelime hedefi, seri ve yazma takvimi.
- İstatistikler: okuma süresi, cümle uzunluğu, diyalog oranı, sık tekrarlanan kelimeler, cümle
  başlangıçları.
- Karakter kartındaki göz rengi, saç rengi ve yaşı metinle karşılaştıran tutarlılık denetimi.
- Kimin hangi sahnede olduğunu gösteren harita.
- Taslak işaretleri: metne `[[bunu kontrol et]]` ya da `TODO:` yaz, hepsi tek listede toplansın.

Bunların hepsi kural tabanlıdır ve internetsiz çalışır.

![Günlük hedef, seri, son yedi gün ve yazma takvimi](docs/screenshots/tr/progress.jpg)

## Kitaplık

Birden çok raf, seriler, klasörler ve sürükleyerek düzenlenen kapaklar. Hazır bir kapak stili seç,
kendi görselini yükle ya da bağlı bir yapay zekâya SVG ile çizdir. Bir kitabı parolayla kilitleyebilirsin
([bunun neyi koruyup neyi korumadığı](SECURITY.md)).

![Dört kitaplı kitaplık](docs/screenshots/tr/library.jpg)

## Hiçbir şeyi kaybetmemek

- Yazdıkça kaydeder; dosyalar yarım yazılmaz.
- Kitabın tamamının anlık görüntüleri ve şimdiki metinle paragraf paragraf karşılaştırma.
- ZIP yedekleri.
- TXT, Markdown ve DOCX içe aktarma.
- PDF, EPUB 3, DOCX ve Fountain dışa aktarma.

![Anlık görüntü ile şimdiki metnin karşılaştırması](docs/screenshots/tr/history.jpg)

## Kendine göre ayarlamak

- Otuz tema, dört arayüz stili (sade, minimal, teknik, eğlenceli) ve beş hareket paketi.
- İki yanda boyutlandırılan, taşınan, eklenip çıkarılan paneller.
- Arayüz ve metin için ayrı yazı tipi seçimi.
- Sekiz arayüz dili: Türkçe, İngilizce, Almanca, İspanyolca, Fransızca, Portekizce, Rusça ve Arapça
  (sağdan sola). En çok Türkçe ve İngilizce kullanılıyor; diğerleri için düzeltmeler makbule geçer.

| | |
| --- | --- |
| ![Daktilo teması](docs/screenshots/tr/theme-typewriter.jpg) | ![Gece Kütüphanesi teması](docs/screenshots/tr/theme-library.jpg) |

![Tema seçimi](docs/screenshots/tr/themes.jpg)

## Kendi yapay zekânı getir

Vrigo ilk açılışta yapay zekâyı nasıl kullanmak istediğini sorar; cevabını istediğin zaman
değiştirebilirsin.

- **Hiç kullanma.** Yapay zekâya dair düğme ve panel görünmez, hiçbir metin bilgisayarından çıkmaz.
- **Vrigo'nun içinde.** Kitabın üzerinde çalışan bir yan panel: yeniden yazma, devam ettirme,
  düzelti, özet, zaman çizelgesi çıkarma. Ollama ile yerel model ya da kendi anahtarınla Gemini,
  OpenAI, Anthropic, OpenRouter veya OpenAI uyumlu bir adres kullanır.
- **Zaten kullandığın yapay zekâ ile.** Yerel bir [MCP](https://modelcontextprotocol.io) sunucusu
  sayesinde Claude Code, Claude Desktop, Codex, Cursor ve diğer MCP istemcileri kitaplığında
  çalışabilir. Değişiklikler pencerede anında görünür.

![Yapay zekâ kullanım seçimi ve MCP istemcileri için tek tıkla kurulum](docs/screenshots/tr/ai-connections.jpg)

MCP sunucusu 75 araç sunar: okuma, yazma, silme ve geri döndürme. Varsayılan olarak kapalıdır,
yalnızca kendi bilgisayarında dinler, gizli bir anahtar ister, bir şey silinmeden ya da eski hâle
dönülmeden önce sana sorar, kilitli kitapları açamaz ve API anahtarlarını okuyamaz.

Kurulum [docs/mcp.md](docs/mcp.md) dosyasında, güvenliğin tam sınırları [SECURITY.md](SECURITY.md)
dosyasında.

## Verilerin

Kitaplar `Belgeler/VRIGO` içinde okunabilir klasör ve dosyalar olarak saklanır. Hesap yok, bize ait
bir sunucu yok, izleme yok.

Yapay zekâ kapalıyken metnin hiçbir yere gitmez. Açıksa, metnin ilgili kısmı seçtiğin sağlayıcıya
gider ve o sağlayıcının koşulları geçerlidir. API anahtarları yalnızca yerel ayar dosyasında tutulur.

## Kaynaktan derleme

Gerekenler: WebView2 bulunan bir Windows (Windows 11'de hazır gelir), [Node.js](https://nodejs.org)
22 ya da üstü ve [Rust](https://rustup.rs).

```sh
npm ci
npm run dev
```

| Komut | Ne yapar |
| --- | --- |
| `npm run typecheck` | TypeScript denetimi |
| `npm test` | Arayüz testleri ve Rust testleri |
| `npm run build` | `src-tauri/target/release/bundle/` içinde Windows kurulum dosyası |

## Nasıl çalışıyor

```mermaid
flowchart LR
  UI["React arayüzü<br/>TipTap editör, zustand depoları"]
  Core["Rust motoru (Tauri 2)<br/>dosyalar, anlık görüntüler, içe ve dışa aktarma"]
  Disk[("Belgeler/VRIGO")]
  MCP["Yerel MCP sunucusu<br/>127.0.0.1 ve gizli anahtar"]
  Client["Claude, Codex, Cursor"]
  AI["Ollama ya da bulut yapay zekâ<br/>(isteğe bağlı)"]

  UI <--> Core
  Core <--> Disk
  Client <--> MCP
  MCP <--> UI
  Core <--> AI
```

- Uygulama içi asistan ve MCP sunucusu aynı araç tanımlarını paylaşır; ikisi de aynı davranır.
- Yapay zekâ bağlantısı, yazarın kullandığı depolar ve editör üzerinden çalışır; değişiklikler anında
  görünür ve aynı yolla kaydedilir.
- Silen işlemler önce sorar; yapay zekâ bir sahnenin metnini değiştirmeden önce anlık görüntü alınır.

| Klasör | İçinde ne var |
| --- | --- |
| `src-tauri/src` | Rust: dosyalar, ayarlar, yedek, içe ve dışa aktarma, ağ, MCP |
| `src/renderer/src` | React arayüzü |
| `src/shared` | Ortak mantık: yapay zekâ araçları, arama, temalar, şablonlar |
| `tests` | Testler |

## Sonrası için fikirler

Bunlar henüz yapılmadı.

- **İz haritası:** hangi cümleyi senin, hangisini yapay zekânın yazdığını sayfada görmek.
- **Yol ayrımı:** bir sahnenin ya da sonun farklı hâllerini yan yana tutmak.
- **Karakterin sesi:** bir karakterin bütün repliklerini tek sayfada okumak.

## Katkı

Hata bildirimi, fikir, çeviri ve pull request hoş gelir. [CONTRIBUTING.md](CONTRIBUTING.md) ile
başla. Değişiklikler [CHANGELOG.md](CHANGELOG.md) dosyasında.

## Lisans

Telif hakkı © 2026 Adnan Efe Yavuz.

Vrigo, [GNU Genel Kamu Lisansı 3 veya sonrası](LICENSE) altında özgür yazılımdır. Kullanabilir,
inceleyebilir, değiştirebilir ve paylaşabilirsin. Değiştirilmiş bir sürümü dağıtırsan kaynağını aynı
lisansla yayınlaman gerekir.

Lisans kodu kapsar; Vrigo adı ve logosu üzerinde hak vermez (GPLv3, 7(e) maddesi). Değiştirilmiş bir
sürüme lütfen kendi adını ve logosunu ver.

Birlikte gelen yazı tipleri SIL Open Font License, diğer bağımlılıklar kendi lisansları altındadır.
Ekran görüntülerindeki kitaplar ve kişiler uydurmadır.
