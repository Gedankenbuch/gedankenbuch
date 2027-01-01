# Selbst hosten

Du kannst das Tagebuch und seinen Sync-Server auf einem eigenen Rechner betreiben, mit Docker Compose.

**Diese Anleitung ist für alle, die schon Container betreiben.** Du solltest wissen, wie du sie startest, ihre Logs liest und ihre Einstellungen änderst. Um das Tagebuch auch auf dem Handy zu öffnen, musst du außerdem eine Domain oder ein privates Netzwerk einrichten können.

Um das Tagebuch zu benutzen, brauchst du nichts davon. Du kannst es unter seiner üblichen Adresse öffnen, und wenn du nur synchronisieren willst, genügt ein [CouchDB-Server](couchdb.md).

## Was auf deinem Server läuft

- **Caddy** ist der Webserver für die Dateien des Tagebuchs und der Reverse Proxy für CouchDB. Es leitet alles unter `/couchdb` an die Datenbank weiter, sodass Tagebuch und Synchronisation dieselbe Adresse haben. Mit einer eigenen Domain holt es auch das Zertifikat.
- **CouchDB** ist die Datenbank für die [Synchronisation](sync.md). Sie ist nur über Caddy erreichbar. Ein dritter Container legt bei jedem Start die Datenbank und ihren Zugang an und beendet sich dann.

## Was du brauchst

- Einen Rechner, der eingeschaltet bleibt, etwa einen Heimserver, ein NAS, einen Raspberry Pi mit 64-Bit-System oder einen gemieteten Server
- Docker mit Docker Compose 2.23.1 oder neuer
- Für dein Handy und andere Geräte eine Adresse mit `https://`: siehe [Auf anderen Geräten öffnen](#auf-anderen-geräten-öffnen)

## Starten

**1. Lade das Setup herunter.** Dabei entsteht der Ordner `gedankenbuch` mit `compose.yaml`, den Einstellungen und ein paar kurzen Skripten, die du vorher lesen kannst.

```bash
curl -fL https://gedankenbuch.app/self-host/setup.tar.gz | tar -xz
cd gedankenbuch
cp env.example .env
```

**2. Wähle zwei Passwörter** und trage sie in der Datei `.env` ein. Nimm nur Buchstaben und Ziffern. Ist Port 8080 auf deinem Rechner schon belegt, ändere dort auch `HTTP_PORT`, zum Beispiel zu `HTTP_PORT=127.0.0.1:8082`.

**3. Starte es.** Der erste Start lädt auch das Tagebuch herunter und legt die Datenbank an.

```bash
docker compose up -d
```

**4. Öffne** `http://localhost:8080` auf demselben Rechner, oder den Port, den du gewählt hast. Wenn du das Tagebuch auf anderen Geräten benutzen willst, richte zuerst die Adresse ein, wie unten beschrieben. Der Browser speichert das Tagebuch getrennt für jede Adresse. Was du unter `localhost` schreibst, fehlt also unter der neuen.

## Auf anderen Geräten öffnen

Auf anderen Geräten braucht das Tagebuch eine Adresse mit `https://`. Dabei geht es nicht nur um den Schutz der Verbindung. Unter einer Adresse wie `http://192.168.1.20:8080` schalten Browser zwei Funktionen ab, die das Tagebuch braucht: die, mit der es [deine Einträge verschlüsselt](encryption.md), und das Arbeiten ohne Internet.

`localhost` ist eine Ausnahme. Auf dem Rechner selbst geht beides auch ohne `https://`, du kannst dein Tagebuch dort also ebenfalls verschlüsseln.

Wähle für deine anderen Geräte einen dieser Wege:

| Du hast | Was zu tun ist |
| --- | --- |
| Eine Domain, die auf diesen Rechner zeigt, und die Ports 80 und 443 sind aus dem Internet erreichbar | Entferne das `#` vor den Zeilen mit `ADDRESS`, `HTTP_PORT` und `HTTPS_PORT` in `.env`, trage deine Domain ein und führe `docker compose up -d` aus. Caddy holt das Zertifikat und erneuert es. |
| Einen eigenen Reverse Proxy | Lass ihn deine Domain an `http://localhost:8080` weiterleiten. Läuft er auf einem anderen Rechner, setze in `.env` `HTTP_PORT=8080`, ohne `127.0.0.1`, damit er das Tagebuch erreicht. |
| Nichts davon, oder du willst keine Ports öffnen | Installiere [Tailscale](https://tailscale.com/docs/features/tailscale-serve) auf diesem Rechner und deinen Geräten und führe `tailscale serve --bg 8080` aus. Es zeigt dir die Adresse, die nur deine eigenen Geräte öffnen können. |

## Synchronisation einschalten

Lege im Tagebuch eine [PIN](security.md) fest. Gehe dann zu **Einstellungen → Synchronisation** und trage ein:

| Feld | Was einzutragen ist |
| --- | --- |
| Remote-URL | Die Adresse deines Tagebuchs, gefolgt von `/couchdb/diary`, etwa `https://diary.example.com/couchdb/diary` |
| Benutzername | `diary` |
| Passwort | Das `SYNC_PASSWORD` aus `.env` |

Wähle **Verbindung testen** und dann **Synchronisation einschalten**. Die App richtet vorher die [Verschlüsselung](turn-on-encryption.md) mit dir ein. [Weitere Geräte](sync.md#ein-weiteres-gerät-hinzufügen) verbindest du mit einem QR-Code.

## Aktualisieren

Gibt es eine neuere Version, zeigt das Menü ihre Nummer in Grün, und auf dem Handy bekommt der Menüknopf einen grünen Punkt. Wähle die Nummer, um die Neuigkeiten zu sehen. So lädst du die neueste Version:

```bash
docker compose exec web update
```

Geöffnete Tagebücher bieten dann die neue Version an. Schlägt der Download fehl, bleibt die alte in Gebrauch. Diese Befehle aktualisieren Caddy und CouchDB:

```bash
docker compose pull
docker compose up -d
```

Um von neuen Versionen zu erfahren, fragt dein Server einmal am Tag bei gedankenbuch.app nach der neuesten Versionsnummer und ihren Neuigkeiten. Die Adresse führt zu den [Veröffentlichungen auf GitHub](https://github.com/Gedankenbuch/gedankenbuch/releases), wo auch die Downloads liegen. Er schickt nichts über dein Tagebuch, und dein Browser ist nicht beteiligt. Zum Ausschalten ergänze `UPDATE_CHECK=off` in `.env` und führe `docker compose up -d` aus.

### Bei einer Version bleiben

Jede [Veröffentlichung](https://github.com/Gedankenbuch/gedankenbuch/releases) hat eine Versionsnummer. Um bei einer zu bleiben, mache ein [Backup](backup.md), ergänze in `.env` ihren Download mit dieser Nummer in der Adresse und führe `docker compose up -d` und danach den Befehl zum Aktualisieren von oben aus:

```bash
APP_ARCHIVE=https://github.com/Gedankenbuch/gedankenbuch/releases/download/2027.01.15.0900/gedankenbuch.tar.gz
```

Entferne die Zeile, um wieder die neueste Version zu bekommen. Solange sie dort steht, meldet dein Server keine neueren.

## Sichern

Alles Wichtige liegt im Ordner `data` neben `compose.yaml` und nicht in den Containern. Nimm ihn und die Datei `.env` in die Sicherung deines Servers auf. Die Dateien von CouchDB kannst du [im laufenden Betrieb kopieren](https://docs.couchdb.org/en/stable/maintenance/backups.html).

Mache auch [Backups im Tagebuch](backup.md). Sie sind verschlüsselt und lassen sich ohne Server wiederherstellen.

## Wenn andere deine Kopie benutzen

Für die Kopie, die du betreibst, bist du verantwortlich. Deshalb zeigt sie weder das Impressum noch die Datenschutzerklärung von gedankenbuch.app, sondern nur einen Link zu dieser Erklärung. Je nachdem, wo du lebst und wer sie benutzt, brauchst du vielleicht eigene.
