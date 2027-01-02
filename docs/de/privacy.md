# Privatsphäre

Das Tagebuch bewahrt deine Einträge auf deinem Gerät auf. Hier steht, wo andere Programme ins Spiel kommen und was du wählst, wenn alles bei dir bleiben soll.

## Wo deine Einträge sind

Im Speicher deines Browsers, auf deinem Gerät. Es gibt keinen Gedankenbuch-Server und kein Konto. Deine Einträge gelangen nur dann auf einen anderen Computer, wenn du selbst die [Synchronisation](sync.md) einrichtest.

Eine Ausnahme, mit der du vielleicht nicht rechnest, sind Karten: Sie kommen von OpenStreetMap, und dort sieht man, welche Orte du anzeigst oder suchst. Karten und Ortsnamen kannst du unter **Einstellungen → Orte und Karten** einzeln ausschalten. Die [Datenschutzerklärung](/privacy) nennt alle solchen Verbindungen.

## Warum CouchDB für die Synchronisation

- **Sie gehört dir.** Du betreibst die Datenbank selbst. Keine Firma hat dein Tagebuch, und niemand sonst kann sie abschalten.
- **Sie ist für die Arbeit ohne Verbindung gemacht.** Jedes Gerät hat das ganze Tagebuch. Was sich geändert hat, tauschen sie aus, sobald sie verbunden sind.
- **Sie ist offen und bewährt.** CouchDB ist ein freies Projekt der Apache Software Foundation, und jeder kann nachsehen, wie es funktioniert.

Der Preis ist, dass jemand sie einrichten muss. Wenn du den Server mietest oder jemand anderes ihn für dich betreibt, [schalte zuerst die Verschlüsselung ein](turn-on-encryption.md), damit niemand dort deine Einträge lesen kann. Wenn dir ein Gerät genügt, brauchst du gar keinen Server.

## Warum Immich für Fotos

Die meisten haben ihre Fotos in einer Cloud wie Google Fotos oder iCloud, wo der Anbieter sie speichert. [Immich](https://immich.app) leistet dasselbe auf deinem eigenen Server: Seine App sichert die Fotos vom Telefon, und es ist Open Source.

Das Tagebuch spricht direkt mit Immich, mit einem Schlüssel, der Fotos nur ansehen darf. Niemand sonst erfährt, welche Fotos du auswählst. Immich ist freiwillig: Du kannst Fotos immer auch von deinem Gerät nehmen.

## Diktieren

Die App hat kein eigenes Diktat, aber du kannst jedes Programm benutzen, das tippt, was du sagst. Die Frage ist, wohin deine Stimme dabei geht.

| | Wo deine Stimme zu Text wird |
| --- | --- |
| **Handy** (Windows, macOS, Linux) | Auf deinem Computer |
| **iPhone und iPad** | Auf dem Gerät oder bei Apple. Was gilt, steht in den Tastatureinstellungen. |
| **Android mit Googles Tastatur** | Bei Google. Ab dem Pixel 6 arbeitet die erweiterte Spracheingabe auf dem Telefon. |
| **Windows-Spracheingabe** | [Bei Microsoft](https://support.microsoft.com/en-us/windows/privacy/speech-voice-activation-inking-typing-and-privacy) |

**Am Computer empfehle ich [Handy](https://handy.computer).** So heißt das Programm, mit einem Mobiltelefon hat es nichts zu tun. Es ist kostenlos und Open Source und tippt in jedes Programm, also auch in dein Tagebuch. Wähle das Modell Parakeet V3: Es versteht 25 europäische Sprachen, darunter Deutsch und Englisch. Handy lädt es einmal herunter, und deine Stimme bleibt auf deinem Computer. Lass die experimentelle Nachbearbeitung aus oder benutze sie nur mit einem Modell auf deinem eigenen Computer, denn ein Cloud-Dienst bekäme deinen Text. Handy hebt außerdem deine Aufnahmen und ihren Text in einem Verlauf auf. Soll nichts davon bleiben, setze das Limit für den Verlauf in den erweiterten Einstellungen auf 0.

**Auf dem Telefon sieh nach, bevor du etwas Privates diktierst:**

- **iPhone und iPad:** Öffne **Einstellungen → Allgemein → Tastatur**. Nur wenn dort steht, dass dein Gerät das Diktat verarbeitet, bleibt das Gesagte bei dir. Sonst geht es an [Apple](https://www.apple.com/uk/legal/privacy/data/en/ask-siri-dictation).
- **Android:** Google schreibt, dass seine Tastatur [deine Stimme an Google sendet](https://support.google.com/gboard/answer/9058584). Die [erweiterte Spracheingabe](https://support.google.com/gboard/answer/11197787) auf Pixel-Telefonen macht das anders, aber ihre Funktion „Fix it“ und das neuere [Rambler](https://support.google.com/gboard/answer/17468539) benutzen ebenfalls Googles Server. Eine Tastatur mit Offline-Spracheingabe wie [FUTO Keyboard](https://keyboard.futo.org) vermeidet das.

Du kannst auch [eine Sprachnotiz aufnehmen](writing.md#audio-aufnehmen). Der Eintrag behält sie als Aufnahme, wie ein Foto.

## Rechtschreibprüfung

Chrome hat zwei Rechtschreibprüfungen. Die einfache arbeitet auf deinem Computer. Die **erweiterte** [sendet an Google, was du tippst](https://support.google.com/chrome/answer/12027911). Du findest die Auswahl in den Einstellungen von Chrome unter **Sprachen**.

Auch Browser-Erweiterungen, die deine Texte prüfen oder Seiten übersetzen, können deine Einträge lesen. Schalte sie für das Tagebuch aus oder benutze ein Browserprofil ohne Erweiterungen.
