# Wie es gebaut ist

Gedankenbuch ist ein Programm, das vollständig in deinem Browser läuft. Diese Seite beschreibt seine Teile und die Projekte, auf denen es aufbaut, für alle, die wissen wollen, worauf sie sich verlassen.

## Die App macht die Arbeit

Ein Webserver liefert nur die Dateien der App aus. Nach dem ersten Besuch behält dein Browser sie, deshalb startet die App auch ohne Verbindung. Alles andere geschieht auf deinem Gerät: schreiben, suchen, verschlüsseln und Fotos verkleinern.

Es gibt also kein Programm von uns auf einem Server, das deine Einträge verarbeitet. Deshalb kannst du das Tagebuch auch [selbst hosten](self-hosting.md), mit wenig mehr als einem Ordner voller Dateien.

## Der Weg eines Eintrags

1. **Du schreibst.** Der Editor macht aus deinem Text einfaches HTML.
2. **Die App verschlüsselt ihn,** wenn die [Verschlüsselung](encryption.md) eingeschaltet ist, samt Fotos und Aufnahmen. Der Schlüssel verlässt dein Gerät nie in lesbarer Form.
3. **Die App speichert ihn auf deinem Gerät,** in der Datenbank deines Browsers (IndexedDB). Von dort liest sie ihn, mit oder ohne Verbindung.
4. **Die App synchronisiert ihn,** wenn du die [Synchronisation](sync.md) eingerichtet hast. Dein Gerät und dein Sync-Server tauschen in beide Richtungen aus, was sich seit dem letzten Mal geändert hat.
5. **Andere Geräte tun dasselbe** mit diesem Server, sodass am Ende jedes das ganze Tagebuch hat.

Auch die Suche arbeitet auf deinem Gerät. Sie liest die Einträge in den Arbeitsspeicher, solange das Tagebuch entsperrt ist. Die App behält diese Kopie nur im Arbeitsspeicher und sendet sie nirgendwohin.

## Worauf es aufbaut

| | Was es hier tut |
| --- | --- |
| **[PouchDB](https://pouchdb.apache.org)** | Speichert das Tagebuch im Browser und synchronisiert es |
| **[CouchDB](https://couchdb.apache.org)** | Die Datenbank auf deinem Sync-Server, wenn du einen benutzt |
| **[Web Crypto](https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API)** | Die Verschlüsselung des Browsers, sodass die App keine eigenen Verfahren mitbringt |
| **[Vue](https://vuejs.org)** | Die Oberfläche |
| **[Tiptap](https://tiptap.dev)** | Der Editor |
| **[Leaflet](https://leafletjs.com)** und **[OpenStreetMap](https://www.openstreetmap.org)** | Karten und Ortsnamen |

Alle sind offen oder öffentliche Standards. Die [Danksagungen](credits.md) nennen jedes weitere Projekt in der App, mit seiner Lizenz.

## Warum PouchDB und CouchDB

Die beiden sprechen dieselbe Sprache: PouchDB bringt die Synchronisation von CouchDB in den Browser. Sie wurde für Geräte gemacht, die oft keine Verbindung haben, und überträgt Fotos und Aufnahmen genauso wie Text.

CouchDB ist seit Langem ein Projekt der Apache Software Foundation. PouchDB ist 2025 in den [Inkubator](https://incubator.apache.org/projects/pouchdb.html) der Stiftung gekommen, in dem sich Projekte auf die volle Aufnahme vorbereiten. Für ein Tagebuch, das Jahrzehnte halten soll, ist es wichtig, dass keines der beiden einer einzelnen Firma gehört.

Was das für dich bedeutet, steht unter [Privatsphäre](privacy.md#warum-couchdb-für-die-synchronisation).

## Andere Verbindungen

Die App wendet sich nur für bestimmte Funktionen an andere Dienste: an OpenStreetMap für Karten und Orte, und an [Immich](immich.md), wenn du es verbindest. Die [Datenschutzerklärung](/privacy) nennt jede Verbindung.
