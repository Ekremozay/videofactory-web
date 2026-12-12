# VideoFactory

VideoFactory, LemonFox API'leriyle cok dilli sahne tabanli video paketleri hazirlamak icin kurulmus `Vite + React + Express` tabanli bir uygulamadir. Tarayicida sahneleri duzenler, backend tarafinda prompt kontrolleri ve LLM zenginlestirmesi yapar, son adimda da lokal calistirabileceginiz bir Python pipeline export eder. Export edilen script final MP4, thumbnail, SEO title/description/hashtags ve altyazilari birlikte uretir.

## Gerekenler

Asagidaki yazilimlari indirip kurmaniz gerekir:

- Node.js 20+ ve npm
- Python 3.11
- ffmpeg
- LemonFox API anahtari
- Opsiyonel: RealESRGAN CLI (`realesrgan-ncnn-vulkan`) daha guclu AI upscaling icin

Kontrol etmek icin:

```bash
node -v
npm -v
python3.11 --version
ffmpeg -version
```

## Node ve npm kurulumu

Node.js ile birlikte npm de gelir.

- Resmi indirme sayfasi: `https://nodejs.org/`
- macOS icin Homebrew kullanirsiniz:

```bash
brew install node
```

## Python 3.11 kurulumu

- Resmi indirme sayfasi: `https://www.python.org/downloads/`
- macOS icin Homebrew:

```bash
brew install python@3.11
```

Kurulumdan sonra `python3.11` komutunun calistigini dogrulayin.

## ffmpeg kurulumu

- Resmi sayfa: `https://ffmpeg.org/download.html`
- macOS icin Homebrew:

```bash
brew install ffmpeg
```

## Projeyi kurma

1. Bagimliliklari yukleyin:

```bash
npm install
```

2. Ortam degiskenlerini hazirlayin:

```bash
cp .env.example .env
```

3. `.env` dosyasi icinde en az su alanlari doldurun:

```env
PORT=3001
LEMONFOX_API_KEY=your_real_key_here
```

## Gelistirme modunda calistirma

API ve istemciyi iki ayri terminalde veya tek komutla acabilirsiniz.

Backend:

```bash
npm run server
```

Frontend:

```bash
npm run dev
```

Tek komutla birlikte:

```bash
npm run dev:all
```

Ardindan uygulamayi `http://localhost:5173` adresinden acin. Express API varsayilan olarak `http://localhost:3001` uzerinden calisir.

## Test ve build

Testleri calistirin:

```bash
npm test
```

Production build alin:

```bash
npm run build
```

## Uygulama akisi

Arayuz su sekmeleri icerir:

- `Scenes`: hikaye JSON importu ve sahne duzenleme
- `Configure`: dil, voice, format ve BGM ayarlari
- `Prompt Checks`: statik ve canli LemonFox kontrolu
- `Export`: Python pipeline onizleme ve indirme

Notlar:

- API key tarayiciya yazilmaz; sadece backend `.env` uzerinden okunur.
- Turkce TTS secenegi bilincli olarak kaldirildi.
- Turkce hikaye metni, kaynak icerik ve altyazi akislari kullanilmaya devam edebilir.

## Export edilen Python pipeline'i calistirma

Export ekranindan indirdiginiz `.py` dosyasi lokal olarak video ve altyazi uretir. Python dosyasi API anahtarini kendi icine yazmaz; calisma aninda ortam degiskeninden okur.

1. Sanal ortam olusturun:

```bash
python3.11 -m venv .venv
source .venv/bin/activate
```

2. Gerekli Python paketlerini kurun:

```bash
pip install moviepy pillow requests numpy
```

3. LemonFox anahtarini export edin:

```bash
export LEMONFOX_API_KEY=your_real_key_here
```

4. Opsiyonel olarak RealESRGAN binary yolunu tanimlayin:

```bash
export REALESRGAN_BIN=/path/to/realesrgan-ncnn-vulkan
```

5. Export edilen script'i calistirin:

```bash
python exported_pipeline.py
```

Script tamamlandiginda proje klasoru altinda sunlar uretilir:

- `images/`
- `audio/`
- `subtitles/`
- `output/`
- `thumbnail/youtube_thumbnail.png`
- `metadata/youtube_title.txt`
- `metadata/youtube_description.txt`
- `metadata/youtube_hashtags.txt`
- `metadata/youtube_package.json`
- `manifest.json`

## Prompt kontrolleri nasil calisir

- `static`: bos alanlar, prompt kisaligi, duration araligi, desteklenmeyen dil ve voice kontrolleri
- `live`: LemonFox Chat smoke test ve her sahne icin SDXL preview denemesi
- `both`: iki akis birlikte

## Backend endpointleri

- `GET /api/meta`
- `POST /api/pipeline/enhance`
- `POST /api/prompt-check`
- `POST /api/pipeline/export-script`

## Gelistirme notlari

- Export edilen Python pipeline `LEMONFOX_API_KEY` ortam degiskenini kullanir.
- Pipeline, guncel MoviePy 2.x API'si ile uyumludur.
- Script SEO paketi, thumbnail, jeneratif veya harici BGM, ve sahne bazli sinematik zoom/crossfade akislarini birlikte uretir.
- Global opsiyonel BGM yolu desteklenir ve `bgmVolume` gercek mix seviyesine uygulanir.
- Route testlerinde LemonFox cevaplari mocklanir ve export edilen Python dosyasi `py_compile` ile dogrulanir.
