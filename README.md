# Vrigo

Romancılar ve hikâye anlatıcıları için masaüstü yazı stüdyosu. Müsvedde, kurgu planı, karakterler ve dışa aktarma tek uygulamada. Rust (Tauri) motoru, React arayüzü.

*A desktop writing studio for novelists and storytellers: manuscript, story planning, characters and export in one place. Rust (Tauri) core, React interface.*

## Özellikler

- Bölüm ve sahne yapısında yazı editörü, senaryo şablonları
- Hikâye panosu, zaman çizelgesi, karakter ve evren notları, ilişki ağı
- İsim üreteci ve hikâye zarları
- Sürüm geçmişi ve ZIP yedekleme
- EPUB, DOCX, PDF ve Fountain dışa aktarma
- Temalar ve taşınabilir panel düzeni
- İsteğe bağlı yapay zekâ; Claude, Codex ve Cursor için yerel MCP bağlantısı

## Verileriniz

Kitaplar bilgisayarınızda, okunabilir klasör ve dosyalar olarak saklanır (varsayılan: `Belgeler/VRIGO`).

Yapay zekâ kapalıyken metniniz hiçbir yere gönderilmez. Açarsanız, metnin ilgili kısmı seçtiğiniz sağlayıcıya gider: bilgisayarınızdaki Ollama, kendi API anahtarınızla bir bulut servisi ya da MCP üzerinden bağladığınız bir araç. O sağlayıcının gizlilik koşulları geçerlidir. API anahtarları yalnızca yerel ayar dosyanızda tutulur.

## Geliştirme

Gerekenler: Node.js 20+, [Rust](https://rustup.rs) ve Windows'ta WebView2 (Windows 11'de hazır gelir).

```sh
npm ci
npm run dev
```

| Komut | Ne yapar |
| --- | --- |
| `npm run typecheck` | TypeScript denetimi |
| `npm test` | Arayüz testleri ve Rust testleri |
| `npm run build` | Windows kurulum dosyası (`src-tauri/target/release/bundle/`) |

Uygulama şu an yalnızca Windows'ta denendi. PDF dışa aktarma yalnızca Windows'ta çalışır.

## Klasör yapısı

```text
src-tauri/src   Rust: dosyalar, ayarlar, yedek, dışa/içe aktarma, ağ, MCP
src/renderer    React arayüzü (yapay zekâ istemleri ve cevap ayrıştırma dahil)
src/shared      Arayüzün ortak mantığı
tests           Arayüz testleri
```

## Lisans

Henüz bir lisans seçilmedi. `LICENSE` dosyası eklenene kadar kodu kopyalama, değiştirme veya dağıtma izni verilmiş sayılmaz.
