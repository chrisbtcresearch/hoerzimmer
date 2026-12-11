# Hörzimmer

Eine kleine Progressive Web App für das iPhone. Sie spielt vorbereitete Hörfassungen von Buchzusammenfassungen ab, merkt sich die Stelle und lässt einzelne Bücher für unterwegs auf das Gerät laden. Installation über Safari: **Teilen → Zum Home-Bildschirm**. Kein App Store.

Die Oberfläche ist deutsch. Sieben Zusammenfassungen sind auf Deutsch (Stimme Killian), eine auf Englisch: *1913* von Charles Emmerson (Stimme Andrew). Die gesprochenen Texte sind die Dateien in `summaries/`, Wort für Wort nach der Zeile `Summary begins here.` Die englische Datei hat diesen Vorspann nicht; sie wird vollständig gesprochen.

## Lokal öffnen

```bash
npm install
npm run dev
```

Dann im Browser `http://127.0.0.1:47321/hoerzimmer/` öffnen. Die Audiodateien liegen schon unter `public/audio/`. `npm run dev` erzeugt sie nicht neu.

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
   Stimme: de-DE-KillianNeural

   Summary begins here.

   Dies ist eine Zusammenfassung von Der Titel von Die Autorin.

   Snap eins: Erstes Kapitel.

   Absatz, der gesprochen wird.

   Snap zwei: Zweites Kapitel.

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

   - `Snap …` (ein eigener Absatz, zum Beispiel `Snap eins: …`; ältere Dateien mit `Blink …` werden ebenfalls erkannt)
   - `Was bringt mir das?`
   - `Fazit.`
   - `Die wichtigsten Erkenntnisse.`
   - `Ein Blick aus der Tradition.`
   - auf Englisch: `What's in it for me?`, `Snap one: …`, `Final summary.`, `Key takeaways.`, `A view from the tradition.`

   Absätze trennt eine Leerzeile.

3. Ein Befehl erzeugt die MP3s und schreibt `public/library.json`:

   ```bash
   npm run books
   ```

   Das legt bei Bedarf ein `.venv` an und installiert [edge-tts](https://github.com/rany2/edge-tts). Es ist kein API-Schlüssel nötig. Unveränderte Kapitel werden übersprungen. Neu bauen erzwingt `npm run books -- --force`, nur eine Datei prüft `npm run books -- --check`, eine einzelne Id baut `npm run books -- --only steiner-theosophie`.

   Voraussetzung ist Python 3, `ffmpeg`/`ffprobe` und ein Netz für die Sprachausgabe. Unter Windows, ohne die Shell-Datei: `py -3 -m venv .venv`, dann `.venv\Scripts\pip install -r scripts/requirements.txt` und `.venv\Scripts\python scripts/build_library.py`.

4. Die neuen MP3s mit committen und nach `main` schieben. GitHub Actions baut die Seite neu und veröffentlicht sie. Die Sprachausgabe läuft dabei nicht noch einmal; es werden die Dateien aus dem Repository genommen.

   Die öffentliche Adresse ist [https://chrisbtcresearch.github.io/hoerzimmer/](https://chrisbtcresearch.github.io/hoerzimmer/).

## Aufs iPhone bringen

Die Seite liegt unter [https://chrisbtcresearch.github.io/hoerzimmer/](https://chrisbtcresearch.github.io/hoerzimmer/). Sie muss über **https** laufen, sonst erlaubt Safari weder „Zum Home-Bildschirm“ mit Offline-Funktion noch den Service Worker.

1. Die Adresse auf dem iPhone in **Safari** öffnen.
2. Unten auf das Teilen-Symbol tippen, dann **Zum Home-Bildschirm**.
3. Hörzimmer wie eine App öffnen.

Ein Push auf `main` startet GitHub Actions: `npm ci` und `npm run build`, dann Veröffentlichung des Ordners `dist`. Die Hördateien werden dabei nicht neu erzeugt.

## Bedienung

- Bibliothek mit Titel, Autor, Dauer, Fortschritt und dem Vermerk, ob das Buch auf dem Gerät liegt.
- Player: Play und Pause, 15 Sekunden zurück, 30 Sekunden vor, Kapitel, Geschwindigkeit. Der Text läuft mit: der gerade gesprochene Satz ist markiert, rückt ins Bild und springt beim Antippen an diese Stelle. Die Satzzeiten stammen aus derselben Sprachausgabe wie die MP3s und liegen in `library.json`, also auch offline.
- Die Stelle wird pro Buch in `localStorage` gespeichert und beim nächsten Öffnen weitergespielt, sobald man auf Play tippt. Automatisch starten blockiert iOS.
- Sperrbildschirm: die Media Session API meldet Titel, Play, Pause, Vor und Zurück. Am zuverlässigsten, nachdem die Seite auf dem Home-Bildschirm liegt.
- **Herunterladen** legt die MP3s im Cache `book-audio-v2` ab. Der Service Worker spielt sie daraus, auch ohne Netz, und beantwortet die Bereichsabfragen, die Safari zum Spulen schickt. Die App-Hülle (HTML, Skripte, Bibliothek) wird beim ersten Besuch zwischengespeichert.

## Stimmen

| Sprache | Stimme | Tempo |
| --- | --- | --- |
| Deutsch | `de-DE-KillianNeural` | +0 % |
| Englisch | `en-US-AndrewNeural` | −6 % |

Das sind die neuronalen Stimmen aus dem kostenlosen Edge-Vorlesedienst, nicht die Systemstimme des Browsers. Der Dienst ist nicht als bezahlte API gedacht. Wenn er ausfällt, später `npm run books` erneut ausführen. Eine andere Stimme trägt man als `Stimme:` in den Kopf der Textdatei ein. Verfügbare Namen zeigt `.venv/bin/edge-tts --list-voices`.

## Grenzen auf dem iPhone

- Sinnvoll ab iOS 16.4. Dort laufen Service Worker in einer App vom Home-Bildschirm, und die Medientasten sind brauchbar.
- Die App muss einmal online geöffnet worden sein, damit die Hülle im Cache liegt. Bücher sind offline nur nach **Herunterladen**.
- iOS gibt Web-Apps nur einen begrenzten Speicher und kann ihn bei Platzmangel wieder leeren. Die acht Hörfassungen sind zusammen etwa 3,3 Stunden und 68 MB, einzeln etwa 22 bis 36 Minuten und 8 bis 13 MB. Die App zeigt die Größe vor dem Herunterladen. Lieber ein Buch nach dem anderen laden. iOS kann den Cache trotzdem verwerfen; dann das Buch erneut laden.
- Der Stummschalter des iPhones kann die Wiedergabe im Browser stummschalten. Lautstärke hoch, Stummschalter aus, wenn nichts zu hören ist.
- Im Hintergrund spielt das Kapitel weiter, solange die Audio-Wiedergabe läuft. iOS kann die App danach einfrieren. Die Stelle ist dann gespeichert.
- edge-tts klingt nah an einer Vorlesestimme und ist keine Studioaufnahme. Satzgrenzen können hörbar sein, weil lange Texte in Abschnitten erzeugt und aneinandergesetzt werden.

## Technik

Vite, React, TypeScript, Tailwind, Komponenten im Stil von shadcn/ui (Button, Slider, Dialog, Progress). Kein Konto, keine Datenbank. Fortschritt und Tempo liegen lokal auf dem Gerät.
