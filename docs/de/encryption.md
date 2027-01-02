# Was die Verschlüsselung schützt

Mit der Ende-zu-Ende-Verschlüsselung verschlüsselt dein Gerät deine Einträge, bevor es sie synchronisiert. Der Server, mit dem du synchronisierst, speichert sie, ohne sie lesen zu können.

Diesen Server hast du immer [selbst gewählt](sync.md). Gedankenbuch hat keinen, und ohne Synchronisation liegt dein Tagebuch auf gar keinem Server. Die Verschlüsselung schützt dann trotzdem die Einträge, die auf deinem Gerät gespeichert sind.

## Was verschlüsselt ist und was nicht

Wenn du synchronisierst, braucht dein Server dafür ein paar Angaben, und die App braucht sie, um Einträge schnell zu sortieren und zu zählen. Alles, was du schreibst, bleibt verschlüsselt.

| | Verschlüsselt | Auf deinem Sync-Server lesbar |
| --- | --- | --- |
| **Einträge** | Titel, Text, Ort, aus Journey importierte Angaben wie Stimmung und Wetter | Datum und Uhrzeit, Zeitzone oder Abstand zu UTC, wann er geschrieben und zuletzt geändert wurde, aus welcher App er importiert wurde, Anzahl der Wörter |
| **Heimat-Zeitzone** | Nichts | Ihr Name, zum Beispiel „Europe/Berlin“ |
| **Fotos und Aufnahmen** | Die Dateien, ihre Namen, Typen, Titel und Bildunterschriften und ihr Bildausschnitt | Wie viele es sind und wie groß |
| **Tags** | Ihre Namen | Welche Einträge ein Tag gemeinsam haben, aber nicht, welches |
| **Markierungen** | Nichts | Ob ein Eintrag Favorit, Meilenstein, gesperrt oder mit „Passt so“ markiert ist |
| **Zusammengeführte Einträge** | Ihr Inhalt | Dass ein Eintrag aus anderen entstanden ist |
| **Sammlungen** | Alles, auch Name, Tag und Bild | Wie viele es sind und wie groß |
| **Deine Geräte** | Name, Browser und System | Wann jedes hinzukam und, auf die Stunde genau, wann es zuletzt synchronisiert hat |

Wer Zugriff auf deinen Sync-Server hat, kann also sehen, dass du an einem Dienstagabend 300 Wörter geschrieben und zwei Fotos hinzugefügt hast. Was du geschrieben hast, wo du warst und wer dabei war, kann er nicht sehen. Die Zeitzone verrät nur die ungefähre Weltgegend.

Wie jeder Server sieht er außerdem die IP-Adressen deiner Geräte und wann sie sich verbinden.

## Was sie nicht schützen kann

- **Ein entsperrtes Tagebuch.** Wer dein entsperrtes Gerät in der Hand hat, kann es lesen, mit den Entwicklerwerkzeugen des Browsers auch die gesperrten Einträge. Dafür gibt es die PIN und die automatische Sperre.
- **Eine sehr kurze PIN.** Der Schlüssel auf deinem Gerät ist mit der PIN geschützt. Wer die Daten des Geräts kopiert, könnte eine vierstellige PIN durch Ausprobieren finden. Nimm eine längere, wenn dir das Sorgen macht.
- **Einstellungen auf dem Gerät.** Deine gespeicherten Orte, die Adresse deines Sync-Servers und Einstellungen wie die Schriftart liegen unverschlüsselt auf dem Gerät. Die Anmeldung für den Server ist mit deiner PIN verschlüsselt.
- **Karten.** Karten und Ortsnamen kommen von OpenStreetMap. Dort ist sichtbar, welche Orte angezeigt oder gesucht werden, aber sonst nichts aus deinen Einträgen. Einzelheiten stehen in der [Datenschutzerklärung](/privacy).
- **Exportierte Dateien.** [E-Books, Webseiten und Markdown-Dateien](backup.md#dein-tagebuch-exportieren) sind nicht verschlüsselt, damit andere Programme sie öffnen können. Backups sind es.

## So funktioniert es

Für alle, die es nachprüfen wollen: Die App verschlüsselt Einträge, Dateien und Sammlungen mit AES-256-GCM. Der Schlüssel entsteht aus einem zufälligen 256-Bit-Geheimnis, das dein Gerät erzeugt. Der Server speichert dieses Geheimnis nur verschlüsselt, einmal mit deiner Passphrase (PBKDF2-SHA256 mit 600.000 Durchläufen) und einmal mit dem Wiederherstellungsschlüssel. Fingerabdrücke mit Schlüssel (HMAC-SHA256) ersetzen die Tags. Jedes Gerät behält eine Kopie des Geheimnisses, verschlüsselt mit einem Schlüssel aus seiner PIN. Eine Backup-Datei enthält das Geheimnis auf dieselben zwei Arten verschlossen und ist mit einem eigenen, daraus abgeleiteten Schlüssel verschlüsselt.

## Einschalten

Unter **Einstellungen → Sperre und Verschlüsselung**. Die Schritte stehen unter [Verschlüsselung einschalten](turn-on-encryption.md), auch für ein Tagebuch, das schon synchronisiert wird.
