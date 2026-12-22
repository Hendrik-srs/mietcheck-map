# MietCheck Map

[English](README.md) · **Deutsch**

> **Ist deine Miete fair?** Adresse in Berlin oder Regensburg eingeben und sehen, wie
> die Miete zum amtlichen Mietspiegel und zum Markt steht. Gebaut ausschließlich aus
> offiziellen, frei nutzbaren Daten — kein Scraping, jeder Wert mit Quelle.

**Live:** [mietcheck-map.vercel.app](https://mietcheck-map.vercel.app) ·
[So funktioniert es](https://mietcheck-map.vercel.app/projekt) ·
[Video, 35 s](public/demo.mp4)

![Demo: Berliner Mieten von 2012 bis 2025, der Fairness-Check, die Karte und Regensburgs 100-Meter-Raster](docs/demo.gif)

## Was die App kann

| | |
|---|---|
| **Fairness-Check** | Adresse, Fläche und Kaltmiete eingeben, Urteil bekommen. Die App bestimmt Bezirk und amtliche Wohnlage, rechnet mit dem Mietspiegel 2026, auf Wunsch samt Ausstattung, und zeigt jeden Rechenschritt. Ein Klick füllt ein Beispiel aus, ein weiterer speichert das Ergebnis als PDF. |
| **Berlin, 2012–2025** | Animierte Zeitreise der Angebotsmieten in allen 12 Bezirken, mit einem Ranking, das sich mit den Jahren neu sortiert, und einer Seite je Bezirk. |
| **Regensburg im 100-Meter-Raster** | Was Mieter wirklich zahlen, gezeichnet aus 2.065 Zensus-Zellen, dazu der Mietspiegel als Modell mit Schiebereglern. |
| **Interaktive Karte** | Von der Deutschlandansicht bis zum einzelnen Bezirk, mit Zeitregler, Ranking, Tooltips und Detailpanel. |
| **Quellen** | Jeder Datensatz mit Lizenz, Stand und Link, direkt aus der Datenbank gelistet. |

<table>
  <tr>
    <td><img src="docs/screenshots/regensburg.jpg" alt="Regensburg-Seite im Dunkelmodus mit Zensus-Raster" /></td>
    <td><img src="docs/screenshots/check.jpg" alt="Ergebnis des Fairness-Checks" /></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/karte.jpg" alt="Interaktive Karte mit Ranking und Detailpanel" /></td>
    <td><img src="docs/screenshots/labor.jpg" alt="Interaktiver Mietspiegel mit Schiebereglern" /></td>
  </tr>
</table>

## Technische Entscheidungen

**Zwei Städte, zwei Verfahren, eine Schnittstelle.** Berlin veröffentlicht eine Tabelle
(Wohnlage × Baujahr × Fläche, 189 Zeilen), Regensburg ein Regressionsmodell (Basismiete
plus Prozentwerte). Beide sind reine Funktionen mit demselben Ergebnistyp. Bewertung und
Ergebnisseite wissen nichts von der Stadt. Die Tests rechnen die in beiden Broschüren
abgedruckten Beispiele auf den Cent nach.

**PDF-Tabellen, die nicht still falsch werden.** Skripte lesen die Tabellen aus und
verweigern das Ergebnis, wenn eine Zeile fehlt, Größenklassen nicht aneinander anschließen
oder ein Mittelwert außerhalb seiner Spanne liegt. Das Ergebnis ist eingecheckt, jede
geänderte Zahl erscheint im Diff.

**Prüfungen, die sich selbst prüfen.** Ein täglicher Job sucht nach neuen Ausgaben der
Quellen. Die erste Fassung riet Adressen, bekam jeden Tag einen 404 und meldete „nichts
Neues“, während Berlin seinen Mietspiegel ablöste. Jetzt muss jede Prüfung zuerst die
Ausgabe finden, die schon genutzt wird, und schlägt sonst Alarm.

**Kein Raten bei Adressen.** Eine Adresssuche liefert immer ihren besten Tipp: Ein
Tippfehler in der Straße machte aus Nummer 100 die 255. Jetzt müssen Straße und Hausnummer
stimmen, und bei Adressen, die es mehrmals gibt, fragt der Check nach. Mit Postleitzahl
nutzt er Berlins amtliche Adressliste aus der eigenen Datenbank, ganz ohne fremden Dienst.

**PostGIS, wo es hingehört.** Punkt-in-Polygon für den Bezirk, Nächster-Nachbar-Suche über
einen GiST-Index für die nächste von über 400.000 klassifizierten Adressen, vereinfachte
Geometrien für die Karte.

**Kleine Datenmengen.** Die Kartendaten für Berlin sind von 250 KB in der Seite auf eine
statische Datei von 18 KB geschrumpft. Die 2.065 Zensus-Zellen sind ein einziges SVG mit
einem Pfad je Farbe.

**Animation ohne Neuzeichnen.** Der Zeitregler schreibt Zwischenwerte in den *feature
state* von MapLibre, die Grafikkarte färbt um. React rendert einmal pro Jahr, nicht
einmal pro Bild.

**Läuft weiter, wenn etwas ausfällt.** Ist der Kartendienst gesperrt, zeichnet die Karte
ihre Bezirke ohne Straßen. Ohne WebGL verweist sie auf die Seiten mit denselben Daten. Das
Beispiel im Check braucht keinen Adressdienst. Was man tippt, bevor die Skripte geladen sind,
geht nicht verloren. Für jeden dieser Fälle gibt es einen Test.

**Datenschutz.** Die Adresssuche läuft über den eigenen Server, die IP der Besucher
erreicht keinen Drittanbieter. Adressen werden nicht gespeichert.

### Qualität

109 Unit-Tests, 51 Browser-Szenarien in Chrome, die meisten davon auch in Firefox, Safari
und auf dem Handy, Barrierefreiheit jeder Seite nach WCAG 2.1 AA in Hell und Dunkel. Lighthouse auf dem
Handy-Profil (7. Dezember 2026, Median aus drei Läufen): 100 für Barrierefreiheit, Best
Practices und SEO auf jeder Seite, Performance 92 bis 99, auf der WebGL-Karte 63, weil
GitHubs Rechner keine Grafikkarte haben. Browser-Tests und Lighthouse laufen nach jedem
Deployment gegen die Live-Seite:
[letzte Läufe](https://github.com/Hendrik-srs/mietcheck-map/actions/workflows/live.yml).

Architektur, Datenquellen mit Lizenzen und Befehle stehen in der
[englischen Fassung](README.md). Entscheidungen und Sackgassen im Detail:
[docs/BUILD_EXPLANATION.md](docs/BUILD_EXPLANATION.md), Ausblick:
[docs/ROADMAP.md](docs/ROADMAP.md).

## Hinweis

MietCheck gibt Orientierung nach amtlichen Daten und ersetzt keine Rechtsberatung.

## Lizenz

[MIT](LICENSE) für den Code, Daten unter ihren jeweiligen Lizenzen.
