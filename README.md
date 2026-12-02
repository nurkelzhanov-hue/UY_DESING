# UYDESIGN

**Design Your Dream Home.**

Úy dizaynı hám remont platforması: 2D plan (DXF), 3D redaktor, fasad, garaj hám mashinalar, qurılıs smetası, chertejler, klientler, PDF usınıs. Tiller: QR · UZ · RUS.

**BY KELJANOV NURMUXAMMEDDIN**

---

## 1. GitHub-qa qoyıw (GitHub Pages)

1. github.com saytına kiriń → oń joqarıda **+** → **New repository**.
2. Repository name: `UYDESIGN`, **Public** dep belgileń → **Create repository**.
3. **uploading an existing file** siltemesin basıń → `index.html` hám `README.md` fayllarınıń ekewin de súyrep taslań → **Commit changes**.
4. **Settings** → shep tárepte **Pages**.
5. **Source**: *Deploy from a branch*. **Branch**: `main`, papka `/ (root)` → **Save**.
6. 1–2 minuttan keyin sayt ashıladı:
   **https://nurkelzhanov-hue.github.io/UYDESIGN/**

## 2. Telegram mini app etiw

1. Telegramda **@BotFather** ashıń.
2. Botıńız joq bolsa: `/newbot` → bot atın hám username-ın jazıń.
3. `/mybots` → botıńızdı tańlań → **Bot Settings** → **Menu Button** → **Configure menu button**.
4. Joqarıdaǵı sayt siltemesin jiberiń: `https://nurkelzhanov-hue.github.io/UYDESIGN/`
5. Túyme atın jazıń: `UYDESIGN`.
6. Bottı ashıń → tómendegi **UYDESIGN** túymesin basıń — mini app ashıladı.

Qosımsha (bólek siltemeli mini app): BotFather-de `/newapp` → botıńızdı tańlań → atı, súwreti, siltemesi (joqarıdaǵı URL) hám qısqa atı (mısalı `studio`). Siltemesi: `t.me/BOT_USERNAME/studio`.

## 3. Jańalaw

Ózgertilgen `index.html` faylın repoǵa qaytadan júklesańiz (**Add file → Upload files**), sayt hám mini app 1–2 minutta avtomat jańalanadı.

## Bilip qoyıw kerek

- Joba, klient hám bahalar **usı qurılmanıń brauzerinde** saqlanadı (Telegramda da). Basqa telefonda ashılsa, ol jerde bólek boladı. Kóshiriw ushın: **Joblarım → Eksport (JSON)** hám **Import**.
- **AI dizayner** bólimi server (API kilti) qosılǵannan keyin isleydi; házir ol bólimde eskertiw kórinedi.
- 3D, PDF hám shriftler internetten júklenedi — internet kerek.
- iPhone Telegramında PDF/DXF faylların júklep alıw sheklengen bolıwı múmkin; onda sayttı Safari arqalı ashıń.

## 4. 3D render jańalawı — 1-basqısh

- WebGL renderer joqarı ónimlilik rejiminde, piksel tıǵızlıǵı 1.75 penen sheklengen (telefonda tez isleydi).
- ACES filmic tonlaw hám sRGB reńler.
- Jıllı kún nurı + aspannan jumsaq qosımsha jaqtılıq (fill light).
- Sayalar jumsaǵıraq, sayadaǵı «jolaqlar» (artefaktlar) azaytılǵan (normalBias).
- Saqlanatuǵın render súwretleri 2200 px-ge shekem, sapası 92%.

`physicallyCorrectLights` sazlaması qosılmadı: three.js r128-de ol barlıq jaqtılıq birliklerin ózgertedi, nátiyjede kúndizgi kórinis qarańǵılanıp, túngi bólme hám fasad shıraqları derlik óship qaladı. Onı qosıw ushın barlıq shıraqlardıń kúshin qaytadan esaplaw kerek — bul keyingi basqısh.

Fotoreal render ushın keyin: PBR materiallar kitapxanası, GLB/GLTF mebel modelleri hám bólek render rejimi kerek. Joba maǵlıwmatları házirshe brauzerde (`localStorage`) saqlanadı.
