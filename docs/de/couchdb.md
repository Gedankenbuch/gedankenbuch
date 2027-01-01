# Dein eigener Sync-Server

Für alle, die den Server betreiben: So richtest du CouchDB ein, damit sich das Tagebuch damit synchronisieren kann. Das ist eine kostenlose Datenbank, die auf einem Heimserver, einem NAS oder einem gemieteten Server läuft.

Wenn du noch keine CouchDB betreibst, ist es einfacher, [das Tagebuch und CouchDB zusammen zu hosten](self-hosting.md). Das erledigt alles auf dieser Seite für dich.

## Was du brauchst

- CouchDB 3.2 oder neuer
- Eine Adresse mit `https://`, unter der deine Geräte sie erreichen

In den Beispielen liegt das Tagebuch unter `https://diary.example.com` und der Server unter `https://couch.example.com`. Setze jeweils deine eigene Adresse ein.

## 1. Die Adresse des Tagebuchs erlauben

Ergänze das in der Konfiguration von CouchDB (`local.ini`) und starte CouchDB neu. Bei `origins` steht die Adresse, die du bei geöffnetem Tagebuch siehst, bis zum ersten Schrägstrich.

```ini
[chttpd]
enable_cors = true

[cors]
origins = https://diary.example.com
credentials = true
methods = GET, PUT, POST, HEAD, DELETE
headers = accept, authorization, content-type, origin, referer
```

Zum Prüfen kannst du den Server in einem Terminal fragen. Enthält die Antwort `access-control-allow-origin` mit der Adresse deines Tagebuchs, ist alles richtig eingestellt.

```bash
curl -i -H 'Origin: https://diary.example.com' https://couch.example.com/
```

## 2. Datenbank und Benutzer anlegen

Ersetze `admin` durch deinen CouchDB-Administrator. `curl` fragt nach dem Passwort.

```bash
curl -u admin -X PUT https://couch.example.com/diary

curl -u admin -X PUT https://couch.example.com/_users/org.couchdb.user:anna \
  -H 'Content-Type: application/json' \
  -d '{"name": "anna", "password": "ein-langes-passwort", "roles": [], "type": "user"}'
```

## 3. Dem Benutzer diese eine Datenbank geben

Er muss dort Admin sein, weil die App auch ihre Indizes in der Datenbank ablegt. Auf dem übrigen Server bekommt er dadurch keine Rechte.

```bash
curl -u admin -X PUT https://couch.example.com/diary/_security \
  -H 'Content-Type: application/json' \
  -d '{"admins": {"names": ["anna"], "roles": []}, "members": {"names": ["anna"], "roles": []}}'
```

Die Dokumentation von CouchDB erklärt [CORS](https://docs.couchdb.org/en/stable/config/http.html) und [Benutzer und Rechte](https://docs.couchdb.org/en/stable/intro/security.html) ausführlich (auf Englisch).

## Geräte verbinden

Die Adresse der Datenbank ist `https://couch.example.com/diary`. Gib sie mit Benutzername und Passwort auf dem ersten Gerät ein, wie unter [Geräte synchronisieren](sync.md#das-erste-gerät-verbinden) beschrieben.

Hat noch jemand Zugriff auf den Server, dann [schalte vorher die Verschlüsselung ein](turn-on-encryption.md).

## Mehrere Personen

Jede Person braucht eine eigene Datenbank und einen eigenen Benutzer. Wiederhole dafür jeweils die Schritte 2 und 3. Dann kann niemand die Tagebücher der anderen lesen. Wer den Server verwaltet, kann alle lesen, die nicht verschlüsselt sind.
