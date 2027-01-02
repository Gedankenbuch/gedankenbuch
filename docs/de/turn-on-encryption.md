# Verschlüsselung einschalten

Mit der Verschlüsselung kann niemand deine Einträge ohne deinen Schlüssel lesen, weder auf deinem Sync-Server noch in einer Backup-Datei. Zum Schreiben brauchst du sie noch nicht. Die App richtet sie mit dir ein, wenn du das erste Backup machst oder die Synchronisation einschaltest. Das dauert ein paar Minuten.

[Was die Verschlüsselung schützt](encryption.md) erklärt, was lesbar bleibt.

## Einschalten

> **Wird dein Tagebuch schon ohne Verschlüsselung synchronisiert?** Dann folge [Ein Tagebuch verschlüsseln, das schon synchronisiert wird](#ein-tagebuch-verschlüsseln-das-schon-synchronisiert-wird).

1. Lege eine [PIN](security.md) fest, falls du noch keine hast.
2. Wähle **Einrichten** unter **Einstellungen → Backup**, **Synchronisation einschalten** unter **Einstellungen → Synchronisation** oder **Verschlüsselung einschalten** unter **Einstellungen → Sperre und Verschlüsselung**. Alle drei führen zu denselben Schritten.
3. Wähle eine Passphrase mit mindestens 12 Zeichen. Mehrere zufällige Wörter eignen sich gut.
4. Schreib den **Wiederherstellungsschlüssel** auf oder speichere ihn in einem Passwortmanager. Die App zeigt ihn nur einmal.
5. Wähle **Einträge verschlüsseln** und warte, bis alles fertig ist. Wenn du das Tagebuch vorher sperrst oder schließt, machst du später mit **Restliche Einträge verschlüsseln** unter **Einstellungen → Sperre und Verschlüsselung** weiter.

![Das Fenster für die Verschlüsselung fragt nach einer Passphrase und ihrer Wiederholung](../../src/assets/docs/encryption-de.webp "892x696")

## Passphrase, Wiederherstellungsschlüssel und PIN

| | Wofür |
| --- | --- |
| **Passphrase** | Öffnet das Tagebuch oder ein Backup auf einem neuen Gerät. Du gibst sie pro Gerät einmal ein. |
| **Wiederherstellungsschlüssel** | Tut dasselbe, falls du die Passphrase vergessen hast. |
| **PIN** | Öffnet das Tagebuch im Alltag, nur auf diesem Gerät. |

Solange du die Passphrase oder den Wiederherstellungsschlüssel hast, kommst du immer an dein Tagebuch. Auf einem Gerät, das schon entsperrt ist, kannst du unter **Einstellungen → Sperre und Verschlüsselung** eine neue Passphrase festlegen und einen neuen Wiederherstellungsschlüssel erstellen.

> **Wenn du beides verlierst, kann niemand deine Einträge auf einem neuen Gerät öffnen.** Es gibt nirgends eine Kopie, und auch ich kann dir dann nicht helfen.

## Ausschalten

Schalte zuerst die Synchronisation und automatische Backups aus, denn sie funktionieren nur mit Verschlüsselung. **Einstellungen → Sperre und Verschlüsselung → Verschlüsselung ausschalten** entschlüsselt dann alle Einträge auf diesem Gerät.

Erfährt eines deiner anderen Geräte über die Synchronisation davon, fragt es, ob du sie selbst ausgeschaltet hast. Wenn nicht, wähle **Verschlüsselung anlassen**: Vielleicht hat jemand Daten auf deinem Sync-Server geändert.

## Ein Tagebuch verschlüsseln, das schon synchronisiert wird

CouchDB behält alte Fassungen von Einträgen. Nach dem Einschalten der Verschlüsselung bliebe also lesbarer Text auf dem Server. Deshalb ziehst du in eine neue Datenbank um:

1. Lass alle Geräte fertig synchronisieren und [mach ein Backup](backup.md).
2. Schalte auf einem Gerät die Synchronisation aus und die Verschlüsselung ein, und lass es alle Einträge verschlüsseln.
3. Lege eine neue, leere [Datenbank auf deinem Server](couchdb.md) an, trage ihre Adresse auf diesem Gerät ein und schalte die Synchronisation ein.
4. Wähle auf jedem anderen Gerät **Einstellungen → Speicher und Löschen → Tagebuch auf diesem Gerät löschen**, lege eine PIN fest, [verbinde es mit der neuen Datenbank](sync.md#ein-weiteres-gerät-hinzufügen) und gib die Passphrase ein. Prüfe, ob alles da ist.
5. Setze auch das erste Gerät zurück und verbinde es neu. Danach enthält es nur noch verschlüsselte Daten.
6. Lösche die alte Datenbank nach ein paar Tagen.
