# Geräte synchronisieren

Mit der Synchronisation schreibst du unterwegs auf dem Handy und zu Hause am Computer weiter, im selben Tagebuch. Dafür braucht es einen Server, den du oder jemand betreibt, dem du vertraust. Auf nur einem Gerät genügen dir [Backups](backup.md).

## Was du brauchst

Die Adresse einer Datenbank, einen Benutzernamen und ein Passwort. Du bekommst sie von der Person, die den Server betreibt. Bist du das selbst, dann beginne mit [Dein eigener Sync-Server](couchdb.md).

Einen Gedankenbuch-Server, den du stattdessen benutzen könntest, gibt es nicht. [Warum das so ist](privacy.md#warum-couchdb-für-die-synchronisation).

## Das erste Gerät verbinden

1. Lege eine [PIN](security.md) fest. Sie schützt die Anmeldung auf diesem Gerät.
2. Öffne **Einstellungen → Synchronisation** und gib die Adresse der Datenbank ein, zum Beispiel `https://couch.example.com/diary`, dazu Benutzername und Passwort.
3. Wähle **Verbindung testen** und dann **Synchronisation einschalten**.
4. Ist dein Tagebuch noch nicht verschlüsselt, wähle eine Passphrase und sichere den Wiederherstellungsschlüssel. Danach startet die Synchronisation von selbst. Siehe [Verschlüsselung einschalten](turn-on-encryption.md).

Die App wendet sich erst an den Server, wenn du einen dieser beiden Knöpfe drückst.

Steht der Server in deinem Heimnetz oder erreichst du ihn über ein VPN, fragen Chrome und einige andere Browser danach, ob sich das Tagebuch mit Geräten in deinem lokalen Netzwerk verbinden darf. **Erlaube** es, sonst erreicht das Tagebuch den Server nicht. Das gilt auch für eine normale Internetadresse wie `couch.example.com`, wenn sie auf eine Adresse in deinem lokalen Netzwerk zeigt, zum Beispiel `192.168.1.20`. Jedes Gerät fragt für sich.

![Die Einstellungen für die Synchronisation mit Adresse der Datenbank, Benutzername und Passwort](../../src/assets/docs/sync-de.webp "1120x642")

## Ein weiteres Gerät hinzufügen

1. Öffne das Tagebuch auf dem neuen Gerät, wähle **Tagebuch beginnen**, stimme dem Haftungsausschluss zu und wähle **Mit vorhandenem Tagebuch verbinden**. Lege eine PIN fest.
2. Öffne auf dem Gerät, das schon synchronisiert, **Einstellungen → Synchronisation** und wähle **QR-Code anzeigen**.
3. Wähle auf dem neuen Gerät unter **Einstellungen → Synchronisation** **QR-Code scannen** und richte die Kamera auf den Code.
4. Wähle auf dem neuen Gerät **Synchronisation einschalten**. Ist das Tagebuch verschlüsselt, gib die Passphrase ein, sobald die App danach fragt.

Der Code enthält die Adresse und die Anmeldung für deinen Server, lass ihn also niemanden fotografieren. Deine Passphrase für die Verschlüsselung enthält er nicht.

Hat das neue Gerät schon eigene Einträge, fragt es vor dem Synchronisieren nach der Passphrase und verschlüsselt sie zuerst.

## Deine Geräte

**Einstellungen → Synchronisation** listet die Geräte auf, die das Tagebuch synchronisieren, und wann sie das zuletzt getan haben. Du kannst ihnen Namen geben. Entfernst du eines, verschwindet es nur aus der Liste. Wenn du ein Gerät verlierst, ändere das Passwort auf deinem Server, um es auszusperren.

## Bevor du das Tagebuch sperrst

Die App überträgt nur, solange das Tagebuch offen und entsperrt ist. Sperrst du es mitten im Hochladen, verdeckt es sofort deine Einträge und lädt den Rest noch hoch. Danach sperrt es sich von selbst. Du siehst, wie viele Änderungen noch fehlen, und kannst wählen:

- **Zurück zum Tagebuch** bringt dich dorthin zurück, wo du warst.
- **Jetzt sperren** wartet nicht länger. Die Änderungen sind auf diesem Gerät gespeichert, und die App lädt sie nach dem nächsten Entsperren hoch.

Genauso geht es weiter, wenn dein Sync-Server nicht erreichbar ist, wenn das Hochladen fünf Minuten lang stockt oder wenn sich das Tagebuch [von selbst sperrt](security.md#eine-pin-festlegen): Es verliert nichts und holt das Hochladen später nach.

## Offline und Konflikte

Du kannst ohne Verbindung schreiben, etwa im Zug oder im Zelt. Die App überträgt alles, sobald sie den Server wieder erreicht.

> **Lass ein Gerät fertig synchronisieren, bevor du denselben Eintrag auf einem anderen änderst.** Sonst entstehen zwei Fassungen, und das Tagebuch zeigt danach nur eine davon.

Löschst du einen Eintrag, verschwindet er auf allen Geräten. Mach deshalb zusätzlich [Backups](backup.md).

## Wenn es nicht funktioniert

| Was du siehst | Was du tun kannst |
| --- | --- |
| `Failed to fetch`, `Load failed` oder `NetworkError` | Der Browser hat keine Antwort bekommen, die er verwenden darf. Hast du den Server gerade erst eingerichtet, erlaubt er wahrscheinlich [die Adresse des Tagebuchs](couchdb.md#1-die-adresse-des-tagebuchs-erlauben) noch nicht (CORS). Prüfe sonst die Adresse und ob der Server läuft. |
| Der Browser fragt nach Geräten in deinem lokalen Netzwerk | Erlaube es. So sieht er einen Server in deinem Heimnetz oder einem VPN. Hast du einmal abgelehnt, fragt er nicht noch einmal und du siehst `Failed to fetch`: Klicke auf das Symbol links neben der Adresse, erlaube dort das lokale Netzwerk und teste noch einmal. Mehr über [Berechtigungen](security.md#berechtigungen). |
| `Name or password is incorrect` | Prüfe Benutzername und Passwort. |
| `Account is temporarily locked` | Es gab mehrere falsche Versuche. Warte einige Minuten und versuche es dann mit dem richtigen Passwort noch einmal. |
| `You are not allowed to access this db` | Der Benutzer hat [keinen Zugriff auf diese Datenbank](couchdb.md#3-dem-benutzer-diese-eine-datenbank-geben). |
| `Database does not exist` | Prüfe das Ende der Adresse, nach dem letzten Schrägstrich. Stimmt der Name, dann [lege die Datenbank an](couchdb.md#2-datenbank-und-benutzer-anlegen). |
| `offline` | Die Synchronisation ist eingeschaltet, aber der Server antwortet gerade nicht. Sie läuft von selbst weiter, sobald er erreichbar ist. |
| Eine Meldung, dass das Tagebuch auf dem Server einen anderen Schlüssel hat | Du hast die Verschlüsselung auf zwei Geräten getrennt eingeschaltet, und jedes hat nun einen eigenen Schlüssel. Die App hat deshalb nichts synchronisiert. Wenn das Tagebuch auf dem Server das richtige ist, sichere, was es nur auf diesem Gerät gibt, setze es unter **Einstellungen → Speicher und Löschen** zurück und verbinde es neu. |
| Die Frage, ob zwei Tagebücher zusammengeführt werden sollen | Dieses Gerät und der Server haben Einträge, aber keinen gemeinsamen. Wähle **Abbrechen**, wenn die Adresse falsch ist. **Beide zusammenführen** macht daraus ein Tagebuch auf allen Geräten. |
| Einträge scheinen zu fehlen | Wähle **Synchronisation prüfen** unter **Einstellungen → Synchronisation**. Das vergleicht jedes Dokument mit dem Server. |
