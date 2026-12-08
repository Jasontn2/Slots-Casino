# ELEMENTAL RUSH

Browser-Slot mit **Spielgeld** im Stil der modernen „Scatter Pays + Tumble"-Titel, mit einem eigenen Thema aus chemischen Elementen.
Grafiken und Sounds werden **komplett prozedural** erzeugt: Es gibt keine Bild- oder Audiodateien.

> Nur Spielgeld – kein echtes Glücksspiel. Das Guthaben hat keinen Geldwert, es gibt keine Zahlungen.

## Start

```bash
npm install
npm run dev        # Entwicklungsserver → http://localhost:5173
npm run build      # Typprüfung (tsc) + Produktions-Build nach dist/
npm test           # Vitest-Unit-Tests der Spiellogik
npm run simulate   # 10 Mio. Spins + 100k Bonus-Käufe, gibt RTP & Verteilung aus
npm run simulate -- --spins 2000000 --seed 42 --buys 20000
```

## Online spielen

Live-Version: **https://jasontn2.github.io/Slots-Casino/**

Nach Änderungen neu veröffentlichen:

```bash
npm run deploy     # baut das Spiel und lädt dist/ auf den Branch gh-pages hoch
```

Bedienung:
- **Leertaste / Spin-Button:** drehen. Während eines Spins löst die Taste einen **Slam Stop** aus, dann läuft alles im Zeitraffer.
- **Tippen aufs Spielfeld:** Hochzählen überspringen bzw. Overlays weiterschalten.

## Aufbau

```
src/
  config/   math.ts (alle Gewichte, Auszahlungen, Schwellen), symbols.ts (Farben/Partikelstil)
  core/     rng.ts (mulberry32, seedbar), engine.ts (Kaskaden, Scatter, Orbs, Freispiele, Max-Win), types.ts
  game/     Game.ts (Ablaufsteuerung), Session.ts (Guthaben, Statistik, Tagesbonus – localStorage)
  render/   textures.ts (alle Grafiken → einmalig in Texturen gebacken), SymbolView, Board, Particles (gepoolt),
            Background (Labor + Freispiel-Labor, Parallax), Mascot, Panels, Overlays (Big Wins, FS-Screens), Scene
  audio/    synth.ts (Web-Audio-Bausteine, OfflineAudioContext → WAV), sfx.ts, music.ts, AudioManager.ts (Howler)
  ui/       Hud.ts + hud.css (Steuerleiste), Modals.ts (Info, Statistik, Einstellungen, Bonus-Kauf, Tagesbonus)
scripts/simulate.ts
tests/engine.test.ts
```

**Logik und Darstellung sind strikt getrennt.** `SlotEngine.playRound()` berechnet die komplette Runde vorab:
Basis-Spin mit allen Kaskaden, Scatter-Gewinn, ggf. alle Freispiele inkl. Retrigger, Summenmultiplikator und Max-Win-Deckel.
`Game` spielt dieses Ergebnis nur ab. Die Darstellung kann am Ergebnis nichts ändern.

## Mathematik

- Feld 6×5. Jede Zelle wird unabhängig nach Gewicht gezogen (`BASE_WEIGHTS` bzw. `FREE_WEIGHTS`), auch beim Nachfallen.
- **Scatter Pays:** 8+ gleiche Symbole irgendwo gewinnen; Stufen 8–9 / 10–11 / 12+ (`PAYTABLE`, in × Einsatz).
- **Tumble:** Gewinnsymbole werden entfernt, der Rest fällt, oben wird nachgezogen, bis kein Gewinn mehr entsteht.
- **Scatter (Reaktor-Kolben):** zählt auf dem Endfeld. 4+ ergibt 10 Freispiele plus 3× / 5× / 100× (4 / 5 / 6+). In den Freispielen bringen 3+ Kolben +5 Freispiele (dort zahlen sie nicht).
- **Katalysator-Orbs** (nur Freispiele, Werte 2×–100×): Endet eine Kaskadenkette mit Gewinn, werden alle Orbs auf dem Feld zum Summenmultiplikator addiert. Der Gewinn dieses Spins wird dann mit dem Summenmultiplikator multipliziert. Spins ohne Orb oder ohne Gewinn werden nicht multipliziert.
- **Max-Win:** 5'000× Einsatz pro Runde. Wird er erreicht, endet die Runde.
- **Bonus Buy (100×):** Es werden so lange *echte* Basis-Spins gezogen, bis einer die Freispiele auslöst. Das Auslöser-Feld folgt also exakt der Verteilung des normalen Spiels.

### Simulationsergebnis (aktuelle Gewichte)

4 unabhängige Läufe × 10 Mio. Spins:

| Kennzahl | Wert |
|---|---|
| RTP gesamt | **96,05 %** (Läufe: 95,83 / 96,05 / 96,12 / 96,18 %) |
| davon Basisspiel / Freispiele | 72,7 % / 23,4 % |
| Freispiele | ca. 1 von 375 Spins |
| Ø Bonusgewinn | ca. 88× |
| Trefferquote | 30,8 % |
| Volatilität | mittel–hoch (σ ≈ 9–10× Einsatz pro Spin) |
| Bonus-Buy-RTP | ca. 93,6 % (300k Käufe) |

Hinweis zur Genauigkeit: Bei 10 Mio. Spins liegt das 95-%-Konfidenzintervall des geschätzten RTP bei etwa ±0,6 %, weil die seltenen großen Bonusgewinne stark streuen. Deshalb wurde über 40 Mio. Spins gemittelt (±0,3 %).

**Abstimmung:** Das Basisspiel wird über die Auszahlungstabelle und die Symbolgewichte gesteuert. Die Bonus-Häufigkeit hängt am Scatter-Gewicht, die Bonushöhe an Orb-Gewicht und Orb-Wertverteilung.

## Gestaltung von Spannung und Belohnung

Alle Ergebnisse kommen ausschließlich aus dem RNG und stehen vor der Animation fest. Inszeniert wird nur die Darstellung:

- **Anticipation:** Liegt bereits ein Scatter weniger als nötig auf dem Feld, fallen die restlichen Spalten verlangsamt ein, mit Glow-Rahmen, Riser, Herzschlag, leichtem Zoom und nervösem Maskottchen.
- **Kaskaden als Serie:** „KETTE ×n"; jede weitere Kaskade klingt höher und lauter und erzeugt mehr Partikel.
- **Eskalierendes Feedback:** kleine Gewinne dezent; ab 10× / 25× / 50× / 100× BIG / MEGA / EPIC / ELEMENTAL WIN, die sich während des Hochzählens nacheinander aufbauen.
- **Ehrliche Anzeige:** Ist der Rundengewinn kleiner als der Einsatz, wird er neutral (weiß, ohne Jubel-Sound und Feier) angezeigt.
- **Sichtbarer Fortschritt:** Die Reaktor-Energie-Röhre spiegelt die tatsächlich gelandeten Scatter. In den Freispielen gibt es Zähler und Summenmultiplikator.
- **Kontrolle:** Einsatz, Turbo, Slam Stop und Autoplay (10/25/50/100, jederzeit stoppbar).
- **Tagesbonus:** einmal pro Kalendertag Gratis-Spielgeld.
- **Sinnliches Feedback:** Partikel je Element, Screen Shake, Vibration (Handy), Sounds.

Die Statistik zeigt den Sitzungs-RTP und das Netto-Ergebnis offen an.

## Technik & Performance

- PixiJS v8 (WebGL), GSAP für alle Animationen. Turbo und Slam Stop skalieren `gsap.globalTimeline`, dadurch werden alle Abläufe konsistent schneller.
- Alle Symbolgrafiken (inkl. Animationsframes wie Gold-Glanzlicht, Diamant-Regenbogen und Kolben-Flüssigkeit) werden beim Start einmalig in Texturen gebacken.
- Symbol-Views und Partikel-Sprites werden gepoolt, im laufenden Spiel entstehen keine neuen Objekte.
- Sounds werden beim Start per `OfflineAudioContext` gerendert, als WAV-Blob an Howler übergeben und erst nach der ersten Interaktion abgespielt (Autoplay-Policy).
