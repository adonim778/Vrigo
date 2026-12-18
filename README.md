# Vrigo

Romancılar ve hikâye anlatıcıları için masaüstü yazı stüdyosu. Müsvedde, kurgu planı, karakterler ve dışa aktarma tek uygulamada.

*A desktop writing studio for novelists and storytellers: manuscript, story planning, characters and export in one place.*

## Özellikler

- Bölüm ve sahne yapısında yazı editörü, senaryo şablonları
- Hikâye panosu, zaman çizelgesi, karakter ve evren notları, ilişki ağı
- İsim üreteci ve hikâye zarları
- Sürüm geçmişi ve ZIP yedekleme
- EPUB, DOCX ve PDF dışa aktarma
- Temalar ve taşınabilir panel düzeni
- İsteğe bağlı yapay zekâ

## Verileriniz

Kitaplar bilgisayarınızda, okunabilir klasör ve dosyalar olarak saklanır (varsayılan: `Belgeler/VRIGO`).

Yapay zekâ kapalıyken metniniz hiçbir yere gönderilmez. Açarsanız, metnin ilgili kısmı seçtiğiniz sağlayıcıya gider: bilgisayarınızdaki Ollama, kendi API anahtarınızla bir bulut servisi ya da MCP üzerinden bağladığınız bir araç. O sağlayıcının gizlilik koşulları geçerlidir. API anahtarları yalnızca yerel ayar dosyanızda tutulur.

## Geliştirme

Node.js 20 veya üzeri gerekir.

```sh
npm ci
npm run dev
```

| Komut | Ne yapar |
| --- | --- |
| `npm run typecheck` | TypeScript denetimi |
| `npm test` | Testler |
| `npm run test:live` | Yerel Ollama modelleri isteyen testler (`qwen3.5:9b`, `gemma4:12b`) |
| `npm run build:win` | Windows kurulum dosyası (`dist/`) |

Linux ve macOS için `build:linux` ve `build:mac` komutları da tanımlıdır, ancak henüz denenmedi.

## Klasör yapısı

```text
src/main       Electron ana süreci: dosyalar, dışa aktarma, yapay zekâ, MCP
src/preload    Arayüz ile ana süreç arasındaki köprü
src/renderer   React arayüzü
src/shared     Ortak kod
tests          Testler
build          Simge ve Windows kurulum betiği
resources      Uygulama simgeleri
```

## Lisans

Henüz bir lisans seçilmedi. `LICENSE` dosyası eklenene kadar kodu kopyalama, değiştirme veya dağıtma izni verilmiş sayılmaz.
