# Sperre und Schutz

Eine PIN hält andere, die dein Gerät benutzen, aus dem Tagebuch heraus. Der Sicherheitscheck zeigt dir, was du sonst noch tun kannst.

![Der Sperrbildschirm fragt nach der PIN](../../src/assets/docs/lock-de.webp "780x1688")

## Eine PIN festlegen

Öffne **Einstellungen → Sperre und Verschlüsselung** und wähle **PIN festlegen**. Auch Buchstaben sind möglich, und eine längere PIN ist schwerer zu erraten. Das Tagebuch sperrt sich dann nach der Zeit, die du dort wählst, und mit `Alt` + `Umschalt` + `L` sofort.

Jedes deiner Geräte hat seine eigene PIN, die das Gerät nie verlässt.

> **Eine vergessene PIN lässt sich nicht zurücksetzen.** Siehe [Wenn deine PIN nicht funktioniert](#wenn-deine-pin-nicht-funktioniert).

Eine PIN sperrt die App, verschlüsselt aber deine Einträge nicht. Wer an die Dateien auf deinem Gerät kommt, könnte sie trotzdem lesen, wenn du nicht auch [die Verschlüsselung einschaltest](turn-on-encryption.md).

## Mit Fingerabdruck oder Gesicht entsperren

Mit einer PIN kannst du unter **Einstellungen → Sperre und Verschlüsselung** auch die **Passkey-Entsperrung** aktivieren. Die PIN funktioniert weiterhin. Wenn dein Browser oder Gerät das nicht unterstützt, sagt dir die App das.

## Wenn deine PIN nicht funktioniert

- Jedes Gerät hat seine eigene PIN. Versuche die, die du auf diesem Gerät festgelegt hast.
- Eine PIN kann Buchstaben enthalten. Prüfe das Tastaturlayout und die Groß- und Kleinschreibung.
- Wenn du auf diesem Gerät die Passkey-Entsperrung aktiviert hast, wähle **Zurück zur Biometrie**.

Eine vergessene PIN kann niemand zurücksetzen. Funktioniert die Passkey-Entsperrung noch, dann [entferne die PIN mit deinem Passkey](#die-pin-ändern-oder-entfernen) und lege eine neue fest. Sonst kannst du auf diesem Gerät neu anfangen und deine Einträge zurückholen:

1. Stelle sicher, dass es deine Einträge noch anderswo gibt: auf einem anderen Gerät, das synchronisiert, oder in einem [Backup](backup.md).
2. Lösche die Browserdaten für diese Seite. Damit verschwindet das Tagebuch von diesem Gerät, auch alles, was weder synchronisiert noch gesichert wurde.
3. Öffne das Tagebuch wieder und [verbinde es mit deinem Sync-Server](sync.md#ein-weiteres-gerät-hinzufügen) oder [stelle das Backup wieder her](backup.md). Ist dein Tagebuch verschlüsselt und du synchronisierst, brauchst du deine Passphrase oder deinen Wiederherstellungsschlüssel.

## Die PIN ändern oder entfernen

Zum Ändern entfernst du die PIN und legst eine neue fest. Deine Einträge bleiben dabei, wie sie sind.

1. Halte deine Passphrase bereit, und auch die Anmeldung für deinen Sync-Server und den Immich-Schlüssel, wenn du sie benutzt. Die alte PIN schützt sie auf diesem Gerät, deshalb gibst du sie danach neu ein.
2. Schalte Synchronisation und automatische Backups aus.
3. Entferne die PIN unter **Einstellungen → Sperre und Verschlüsselung**. Die App fragt nach der jetzigen PIN oder deinem Passkey.
4. Lege die neue PIN fest und schalte alles wieder ein.

Hast du die PIN vergessen, nimm im dritten Schritt den Passkey, wenn du ihn auf diesem Gerät eingerichtet hast.

Nach PIN oder Passkey fragt die App auch, bevor du die Verschlüsselung ein- oder ausschaltest oder Passphrase oder Wiederherstellungsschlüssel änderst. So kann niemand das an deinem offenen Tagebuch tun.

## Einzelne Einträge verdecken

Jemand sitzt neben dir oder nimmt dein offenes Gerät in die Hand? Mit **Eintrag sperren** im Menü „...“ verdeckst du Text und Bilder eines Eintrags.

- **Zum Lesen** wähle **Eintrag entsperren**. Das deckt alle gesperrten Einträge auf, bis sich das Tagebuch sperrt. Mit einer PIN fragt die App vorher danach oder nach deinem Passkey.
- **Zum Verdecken** wähle **Verbergen** auf dem roten Knopf **Gesperrte Einträge sind sichtbar**. Er steht im Menü, auf dem Handy darüber.
- **Zu erkennen** sind gesperrte Einträge an einem kleinen Schloss. Es ist geöffnet, solange du sie lesen kannst.

Wer sich mit den Entwicklerwerkzeugen des Browsers auskennt, kommt trotzdem an den Text. Davor schützt dich [ein verschlüsseltes Tagebuch](encryption.md), das du sperrst, wenn du weggehst.

Lebensansicht und Karte lassen gesperrte Einträge weg, bis du sie entsperrst.

## Sicherheitscheck

Der Schild im Menü (am Computer: unten links) ist grün, wenn alles in Ordnung ist, gelb, wenn etwas besser sein könnte, und rot, wenn etwas deine Aufmerksamkeit braucht. Wähle ihn, um zu sehen, was zu tun ist:

![Der Sicherheitscheck mit einer Liste, was zu tun ist, jeweils mit einem Knopf](../../src/assets/docs/safety-de.webp "1120x1336")

## Berechtigungen

**Einstellungen → Berechtigungen** zeigt, was dein Browser dem Tagebuch erlaubt. Es funktioniert auch ohne diese Berechtigungen, und dein Browser fragt, wenn du eine zum ersten Mal brauchst:

| Berechtigung | Wofür |
| --- | --- |
| Dauerhafter Speicher | Dein Browser [behält das Tagebuch, wenn der Speicherplatz knapp wird](backup.md#verhindern-dass-der-browser-das-tagebuch-löscht). Die meisten Browser entscheiden das selbst, ohne dich zu fragen. |
| Benachrichtigungen | Die [Erinnerung ans Schreiben](writing.md#ans-schreiben-erinnert-werden), wenn du sie einschaltest |
| Mikrofon | [Sprachnotizen](writing.md#audio-aufnehmen) |
| Kamera | Den QR-Code scannen, wenn du [ein weiteres Gerät hinzufügst](sync.md#ein-weiteres-gerät-hinzufügen) |
| Standort | Einem Eintrag deinen aktuellen Standort geben |
| Lokales Netzwerk | Ein Sync-Server oder Immich in deinem Heimnetz oder einem VPN. Danach fragen nur manche Browser, zum Beispiel Chrome. |

Wenn du einmal abgelehnt hast, fragt der Browser nicht noch einmal. Erlaube es in den Einstellungen für diese Website oder, bei der installierten App, in den Einstellungen deines Handys.
