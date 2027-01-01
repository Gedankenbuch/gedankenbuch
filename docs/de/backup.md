# Backup, Export und Import

Mit einem Backup stellst du dein Tagebuch wieder her, einen Export liest du ohne die App. Du findest sie unter **Einstellungen → Backup** und **Einstellungen → Daten**.

## Ein Backup machen

![Die Einstellungen für ein Backup: Ordner, wie oft, und die Knöpfe](../../src/assets/docs/backup-de.webp "1152x634")

Ein Backup ist eine verschlüsselte Datei mit allen Einträgen, Fotos, Aufnahmen und Sammlungen. Einstellungen, gespeicherte Orte, PIN und Anmeldungen sind nicht enthalten.

Beim ersten Mal bittet dich die App, eine PIN festzulegen und die [Verschlüsselung einzuschalten](turn-on-encryption.md). Das machst du einmal, für Tagebuch, Backups und Synchronisation zusammen. Danach gibt es zwei Wege:

- **In einen Ordner**, in Chrome und Edge. Wähle **Ordner auswählen** und wie oft: jeden Tag, jede Woche, jeden Monat oder nur, wenn du es willst. Die App sichert dann von selbst, wenn sich etwas geändert hat.
- **Als Download**, in jedem Browser, mit **Backup herunterladen**. Danach bietet dir die App jeden Monat in der Timeline das nächste an, wenn sich etwas geändert hat. Du kannst das auch auf jeden Tag, jede Woche oder nie stellen.

In der App, die du über Chrome oder Edge installiert hast, kannst du dich **auch mit einer Benachrichtigung erinnern** lassen. Sie kommt einmal und lautlos, wenn ein Backup dich braucht.

> **Bewahre Passphrase oder Wiederherstellungsschlüssel außerhalb der App auf.** Ohne eines von beiden kann niemand ein Backup auf einem anderen Gerät öffnen.

Änderst du die Passphrase oder den Wiederherstellungsschlüssel, öffnen sich frühere Backups weiter mit dem alten.

> **Mach auch dann Backups, wenn du synchronisierst.** Ein Eintrag, den du aus Versehen löschst, verschwindet auf allen Geräten. Im Backup ist er noch da. Der Sicherheitscheck erinnert dich nach 90 Tagen.

## Einen guten Ordner wählen

Ein Ordner auf demselben Gerät hilft nicht, wenn das Gerät verloren geht. Wähle deshalb einen, der auch anderswo landet:

- **Computer:** ein Ordner, den Google Drive, OneDrive, Dropbox oder iCloud Drive synchronisiert, oder einer auf einem NAS.
- **Android:** ein Ordner auf dem Handy. Die App von Google Drive lädt Ordner nicht von selbst hoch, dafür brauchst du eine weitere App.

> **Android meldet „Dieser Ordner kann nicht verwendet werden“?** Zum Schutz deiner Daten sperrt Android den Ordner **Download** selbst und die oberste Ebene des Speichers. Ein Ordner darin funktioniert. Tippe auf **Neuen Ordner erstellen**, gib ihm einen Namen, zum Beispiel „Gedankenbuch“, und tippe dann auf **Diesen Ordner verwenden**. Android fragt danach, ob Chrome darauf zugreifen darf.

## Während ein Backup läuft

Die App sichert, solange das Tagebuch offen und entsperrt ist.

- **Lass die App offen und im Vordergrund,** bis der Hinweis verschwindet. Bei vielen Fotos kann das einige Minuten dauern.
- **Du willst das Tagebuch sperren?** Es wartet auf das Backup und sperrt sich dann von selbst. **Jetzt sperren** bricht das Backup ab.
- **Etwas kam dazwischen?** Ein Backup in den Ordner beginnt die App später von vorn.
- **Auf Android** fragt Chrome nach jedem Start der App noch einmal, ob sie in den Ordner schreiben darf. Tippe dann in der Timeline auf **Jetzt im Ordner sichern**.

Jede Datei enthält das ganze Tagebuch. Alte Backups löscht die App nie, das kannst du selbst tun, wenn sie zu viel Platz brauchen.

## Ein Backup wiederherstellen

Wähle unter **Backup wiederherstellen** die Option **Backups im Ordner anzeigen** und dann **Wiederherstellen** neben dem gewünschten, oder **Datei auswählen**. Stammt das Backup von einem anderen Tagebuch oder Gerät, fragt die App nach dessen Passphrase oder Wiederherstellungsschlüssel. Sie fügt die fehlenden Einträge hinzu und lässt vorhandene unverändert.

So ziehst du auch ohne Server auf ein anderes Gerät um. Das neue Gerät fragt zuerst nach einer PIN und übernimmt dann den Schlüssel aus dem Backup. Passphrase und Wiederherstellungsschlüssel bleiben also gleich.

Ältere Backups haben ein eigenes Passwort, nach dem die App dann stattdessen fragt.

## Dein Tagebuch exportieren

![Die Einstellungen für den Export: Zeitraum, Format und Titel](../../src/assets/docs/export-de.webp "1168x824")

Ein Buch hat ein Kapitel pro Monat und ist zum Lesen gedacht. Bei Markdown-Dateien bekommt jeder Eintrag eine eigene Datei, die du in anderen Programmen ändern und ordnen kannst. Wähle das Format:

- **E-Book (.epub)** öffnet sich auf E-Readern und in Apps wie Apple Books. Aufnahmen sind nicht enthalten.
- **Webseiten (.zip)** öffnen sich in jedem Browser, samt Aufnahmen. Entpacke die Datei und öffne `index.html`.
- **Markdown-Dateien (.zip)** öffnen sich in Obsidian und in jedem Texteditor. Siehe [Dein Tagebuch in Obsidian öffnen](#dein-tagebuch-in-obsidian-öffnen).

> **Die exportierte Datei ist nicht verschlüsselt.** Wer sie hat, kann sie lesen. Gesperrte Einträge und Sammlungen sind nur dabei, wenn du sie ankreuzt.

Ein Buch kann die App nicht wieder einlesen. [Markdown-Dateien kann sie importieren](#notizen-importieren), aber nur ein Backup enthält alles.

## Dein Tagebuch in Obsidian öffnen

Exportiere es als **Markdown-Dateien (.zip)** und entpacke die Datei. Wähle in Obsidian **Ordner als Vault öffnen** und dann den entpackten Ordner. Darin liegen:

- **Einträge**, je eine Datei, in einem Ordner pro Jahr. Der Name beginnt mit dem Tag, zum Beispiel `2026-09-03 Regen in Bergen.md`.
- **Sammlungen**, etwa Reisen und Personen. Jeder Eintrag verlinkt seine Sammlungen, deshalb zeigt Obsidian die Einträge einer Reise als deren Backlinks.
- **Dateien** mit Fotos und Aufnahmen. Sie erscheinen unter dem Text ihres Eintrags.

Datum, Uhrzeit, Tags, Ort und weitere Angaben stehen oben in jeder Datei. Obsidian zeigt sie als Eigenschaften.

Obsidian erlaubt keine Leerzeichen in Tags. Aus „Jonas Weber“ wird dort `Jonas-Weber`, den ursprünglichen Namen behält die Datei zusätzlich.

## Notizen importieren

Hast du dein Tagebuch bisher in Obsidian oder einem anderen Programm geführt, das Markdown-Dateien speichert? Dann kannst du es mitnehmen. Du findest **Importieren** unter **Einstellungen → Daten**.

1. Wähle **Ordner auswählen** für einen Vault auf diesem Gerät oder **ZIP-Dateien auswählen** für einen oder mehrere gepackte.
2. Die App zeigt, wie viele neue Einträge sie gefunden hat und aus welchen Jahren. Liegen deine Notizen in mehreren Ordnern, wähle die aus, die ins Tagebuch gehören.
3. Wähle **Importieren**. Lass die App offen, bis sie fertig ist.

Alles geschieht auf deinem Gerät. Die App lädt nichts hoch.

- **Datum:** Eine Notiz braucht einen Tag, als Eigenschaft `date` oder im Namen, zum Beispiel `2026-09-03 Tee mit Anna.md`. Notizen ohne Datum listet die App auf und lässt sie aus.
- **Titel und Tags:** Der Titel kommt aus dem Dateinamen, die Tags aus den Eigenschaften und dem Text.
- **Fotos und Aufnahmen** in der Notiz kommen zum Eintrag. Große Fotos verkleinert die App.
- **Was es im Tagebuch nicht gibt,** ändert seine Form: Aus Tabellen werden Textzeilen, aus Links zu anderen Notizen deren Namen. Andere Eigenschaften lässt die App weg.

Du kannst dieselben Dateien noch einmal importieren, etwa wenn neue Notizen dazugekommen sind. Einträge, die dein Tagebuch schon hat, bleiben, wie sie sind.

Ein Export dieser App bringt auch Sammlungen, Orte und Favoriten zurück.

## Verhindern, dass der Browser das Tagebuch löscht

Browser dürfen Daten von Websites löschen, wenn der Speicherplatz knapp wird. Unter **Einstellungen → Schutz** kannst du deinen bitten, das Tagebuch zu behalten. Meist stimmt er zu, sobald die App installiert ist.

Wenn du selbst die Browserdaten löschst, ist das Tagebuch auf diesem Gerät immer weg. Das gilt auch für **Lokale Datenbank zurücksetzen**, die Kopie auf deinem Sync-Server bleibt dabei aber erhalten.
