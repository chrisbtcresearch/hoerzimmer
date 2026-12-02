# Hörzimmer

Eine kleine Progressive Web App für das iPhone. Sie spielt vorbereitete Hörfassungen von Buchzusammenfassungen ab, merkt sich die Stelle und lässt einzelne Bücher für unterwegs auf das Gerät laden. Installation über Safari: **Teilen → Zum Home-Bildschirm**. Kein App Store.

Die Oberfläche ist deutsch. Sieben Zusammenfassungen sind auf Deutsch (Stimme Conrad), eine auf Englisch (Emerson, Stimme Andrew).

## Lokal öffnen

```bash
npm install
npm run dev
```

Dann im Browser `http://127.0.0.1:47321` öffnen. Die Audiodateien liegen schon unter `public/audio/`. `npm run dev` erzeugt sie nicht neu.

Für die installierbare Fassung mit Service Worker:

```bash
npm run build
npm run preview
```

## Neues Buch hinzufügen

1. Eine Textdatei nach `summaries/` legen. Der Dateiname wird zur Id (ein Suffix wie `_a1b2` wird abgeschnitten). Diese beiden Namen werden absichtlich übersprungen, weil sie durch neuere Fassungen ersetzt sind:

   - `1913-emmerson.txt`
   - `steiner-esoteric-cosmology.txt`

2. Aufbau der Datei:

   ```text
   Quellenprüfung
   Werk: …
   Sprache: de
   Stimme: de-DE-ConradNeural

   Summary begins here.

   Dies ist eine Zusammenfassung von Der Titel von Die Autorin.

   Blink eins: Erstes Kapitel.

   Absatz, der gesprochen wird.

   Blink zwei: Zweites Kapitel.

   Weiterer Absatz.

   Fazit.

   …

   Die wichtigsten Erkenntnisse.

   …

   Ein Blick aus der Tradition.

   …
   ```

   Gesprochen und im Player gezeigt wird nur der Text nach der Zeile `Summary begins here.` Der Teil davor erscheint eingeklappt als **Quellenprüfung** und wird nicht vorgelesen.

   Die erste Zeile danach muss Titel und Autor tragen, genau in einer dieser Formen:

   - `Dies ist eine Zusammenfassung von {Titel} von {Autor}.`
   - `This is a summary of {Title} by {Author}.`

   Englische Dateien bekommen automatisch `en-US-AndrewNeural`. Im Kopf kann `Sprache: de` oder `Sprache: en` stehen, und optional `Stimme: …` mit einem edge-tts-Stimmnamen.

   Kapitel entstehen aus kurzen Absätzen, die für sich stehen:

   - `Blink …`
   - `Fazit.`
   - `Die wichtigsten Erkenntnisse.`
   - `Ein Blick aus der Tradition.`
   - auf Englisch: `Blink one: …`, `In closing.`, `The main ideas.`, `A look from the tradition.`

   Absätze trennt eine Leerzeile.

3. Ein Befehl erzeugt die MP3s und schreibt `public/library.json`:

   ```bash
   npm run books
   ```

   Das legt bei Bedarf ein `.venv` an und installiert [edge-tts](https://github.com/rany2/edge-tts). Es ist kein API-Schlüssel nötig. Unveränderte Kapitel werden übersprungen. Neu bauen erzwingt `npm run books -- --force`, nur eine Datei prüft `npm run books -- --check`, eine einzelne Id baut `npm run books -- --only steiner-theosophie`.

   Voraussetzung ist Python 3, `ffmpeg`/`ffprobe` und ein Netz für die Sprachausgabe. Unter Windows, ohne die Shell-Datei: `py -3 -m venv .venv`, dann `.venv\Scripts\pip install -r scripts/requirements.txt` und `.venv\Scripts\python scripts/build_library.py`.

## Veröffentlichen, sodass das iPhone sie öffnen kann

Die App ist eine statische Seite. Der Build braucht nur Node, nicht Python, weil die MP3s schon im Ordner `public/` liegen.

```bash
npm install
npm run build
```

Ergebnis: der Ordner `dist/`. Er muss über **HTTPS** erreichbar sein, sonst verweigert Safari Service Worker und „Zum Home-Bildschirm“ die Offline-Funktion.

Am einfachsten, auch wenn das Repo bei Origin liegt und nicht bei GitHub:

1. **Vercel-Kommandozeile** (kein Git-Anschluss nötig)

   ```bash
   npx vercel deploy dist --prod
   ```

   Die angezeigte `https://…vercel.app`-Adresse auf dem iPhone in Safari öffnen.

2. **Netlify Drop**: [app.netlify.com/drop](https://app.netlify.com/drop) öffnen und den Ordner `dist` hineinziehen. `public/_redirects` sorgt dafür, dass direkte Links auf ein Buch funktionieren.

3. **Cloudflare Pages**: Create → Direct Upload, denselben Ordner hochladen.

Wer die Seite an ein Git-Repo hängen will: Build-Befehl `npm run build`, Ausgabeverzeichnis `dist`, Framework Vite. Vercel verbindet sich mit GitHub, GitLab oder Bitbucket, nicht direkt mit Origin. Dafür das Repo dorthin spiegeln, oder bei der Kommandozeile aus Schritt 1 bleiben. In `vercel.json` stehen Cache-Header für den Service Worker und die Audiodateien.

Auf dem iPhone: Safari, Teilen, **Zum Home-Bildschirm**, Hörzimmer öffnen. Die Karte „Zum Home-Bildschirm“ in der App beschreibt denselben Schritt.

## Bedienung

- Bibliothek mit Titel, Autor, Dauer, Fortschritt und dem Vermerk, ob das Buch auf dem Gerät liegt.
- Player: Play und Pause, 15 Sekunden zurück, 30 Sekunden vor, Kapitel, Geschwindigkeit. Der Text läuft mit: der gerade gesprochene Satz ist markiert, rückt ins Bild und springt beim Antippen an diese Stelle. Die Satzzeiten stammen aus derselben Sprachausgabe wie die MP3s und liegen in `library.json`, also auch offline.
- Die Stelle wird pro Buch in `localStorage` gespeichert und beim nächsten Öffnen weitergespielt, sobald man auf Play tippt. Automatisch starten blockiert iOS.
- Sperrbildschirm: die Media Session API meldet Titel, Play, Pause, Vor und Zurück. Am zuverlässigsten, nachdem die Seite auf dem Home-Bildschirm liegt.
- **Herunterladen** legt die MP3s im Cache `book-audio` ab. Der Service Worker spielt sie daraus, auch ohne Netz, und beantwortet die Bereichsabfragen, die Safari zum Spulen schickt. Die App-Hülle (HTML, Skripte, Bibliothek) wird beim ersten Besuch zwischengespeichert.

## Stimmen

| Sprache | Stimme | Tempo |
| --- | --- | --- |
| Deutsch | `de-DE-ConradNeural` | −6 % |
| Englisch | `en-US-AndrewNeural` | −6 % |

Das sind die neuronalen Stimmen aus dem kostenlosen Edge-Vorlesedienst, nicht die Systemstimme des Browsers. Der Dienst ist nicht als bezahlte API gedacht. Wenn er ausfällt, später `npm run books` erneut ausführen. Eine andere Stimme trägt man als `Stimme:` in den Kopf der Textdatei ein. Verfügbare Namen zeigt `.venv/bin/edge-tts --list-voices`.

## Grenzen auf dem iPhone

- Sinnvoll ab iOS 16.4. Dort laufen Service Worker in einer App vom Home-Bildschirm, und die Medientasten sind brauchbar.
- Die App muss einmal online geöffnet worden sein, damit die Hülle im Cache liegt. Bücher sind offline nur nach **Herunterladen**.
- iOS gibt Web-Apps nur einen begrenzten Speicher und kann ihn bei Platzmangel wieder leeren. Die acht Hörfassungen sind zusammen etwa 64 Minuten und 23 MB. Pro Buch zeigt die App die ungefähre Größe. Trotzdem kann iOS den Cache verwerfen. Dann das Buch erneut laden.
- Der Stummschalter des iPhones kann die Wiedergabe im Browser stummschalten. Lautstärke hoch, Stummschalter aus, wenn nichts zu hören ist.
- Im Hintergrund spielt das Kapitel weiter, solange die Audio-Wiedergabe läuft. iOS kann die App danach einfrieren. Die Stelle ist dann gespeichert.
- edge-tts klingt nah an einer Vorlesestimme und ist keine Studioaufnahme. Satzgrenzen können hörbar sein, weil lange Texte in Abschnitten erzeugt und aneinandergesetzt werden.

## Hinweis zu den Texten

Die ursprünglich angehängten Zusammenfassungen waren in dieser Arbeitsumgebung nicht als Dateien erreichbar. Die Texte in `summaries/` sind deshalb eigenständige Hörfassungen der genannten gemeinfreien Werke, im verlangten Aufbau geschrieben. Steiners Schriften und Emersons Essays sind gemeinfrei. Die Dateien sind keine Vorlesung der Originale.

Liegen die ursprünglichen `.txt`-Dateien vor, ersetzen sie die Dateien in `summaries/` (der kurze Hash im Dateinamen darf bleiben) und `npm run books` spricht sie neu.

## Technik

Vite, React, TypeScript, Tailwind, Komponenten im Stil von shadcn/ui (Button, Slider, Dialog, Progress). Kein Konto, keine Datenbank. Fortschritt und Tempo liegen lokal auf dem Gerät.
