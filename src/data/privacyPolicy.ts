export interface LegalSection {
  title: string
  text: string[]
  links?: { text: string; url: string }[]
}

/** The day of the last change to the texts below */
export const policyDate = '2027-01-01'

const cloudflare = 'https://www.cloudflare.com/privacypolicy/'
const google = 'https://policies.google.com/privacy'
const osm = 'https://osmfoundation.org/wiki/Privacy_Policy'
const github =
  'https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement'

/**
 * Kept out of the locale files, so that only the page that shows it loads it.
 * Change it together with the code whenever the app stores something new or
 * contacts another service.
 */
export const privacyPolicy: Record<'en' | 'de', LegalSection[]> = {
  en: [
    {
      title: 'In short',
      text: [
        'Your diary is stored on your device. I don’t receive your entries, and I can’t see them. There is no account, no advertising and no tracking, and the app contains no analytics.',
        'Three things do cause contact with servers: opening this site, showing maps or looking up places, and any server of your own that you connect.',
      ],
    },
    {
      title: 'Your diary',
      text: [
        'Entries, photos, recordings, places, tags and settings are saved in the storage of your browser or of the installed app. This includes a name for the device, a list of entries that are still to be synced, and when you agreed to the disclaimer or began to try the app out. Until the setup is finished, it also includes which of its steps are behind you and which entries are samples. If you turn on the reminder to write, it also includes when you last wrote; your device shows the reminder itself, without a server. It also includes when you last made a backup, and when the next one is due if you want a reminder. If you chose a folder for backups, it also includes that folder. The app then saves encrypted backups in that folder; if a cloud service copies the folder, that is between you and the service. The storage is needed for the diary to work at all (section 25(2) no. 2 of the German TDDDG). The app sets no cookies.',
        'The data stays until you delete it in the app or clear the browser’s data for this site. As I have no copy, I can’t restore it: please make backups.',
        'The app asks before it uses the camera, the microphone or your location. What they deliver goes into your diary. If you use your current location, the place name is looked up as described under “Maps and places”.',
      ],
    },
    {
      title: 'Opening the site',
      text: [
        'The app at gedankenbuch.app and its product page at www.gedankenbuch.app are delivered by Cloudflare, Inc., 101 Townsend St., San Francisco, CA 94107, USA. As with every website, your IP address, the time, the file requested and details about your browser are transmitted. Cloudflare processes them on my behalf, to deliver the site and protect it from attacks. This is my legitimate interest (Article 6(1)(f) GDPR).',
        'From these requests, Cloudflare can show me totals, such as the number of requests and visitors and the countries they come from. I can’t see from them who you are or what you do in the app, and no script or cookie is used for this. I don’t keep any connection data myself. Cloudflare keeps it only for as long as it needs it to deliver and protect the site.',
        'The data can be processed in the USA. Cloudflare is certified under the EU-US Data Privacy Framework.',
        'If you download the files for hosting the diary yourself, gedankenbuch.app leads you or your server to GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, USA, where the releases are. GitHub then receives the same kind of data, can process it in the USA and is responsible for that itself. Offering the files there is my legitimate interest (Article 6(1)(f) GDPR).',
      ],
      links: [
        { text: 'Cloudflare’s privacy policy', url: cloudflare },
        { text: 'GitHub’s privacy statement', url: github },
      ],
    },
    {
      title: 'Maps and places',
      text: [
        'Maps and place names come from OpenStreetMap, run by the OpenStreetMap Foundation in the United Kingdom. It receives your IP address and details about your browser, and also the section of the map being shown, whenever the app shows a map, for example in an entry with a place; what you type into the place search; and the coordinates when you add a photo that contains a location, use your current location or pick a point on the map.',
        'You can turn off maps and place names, each on its own, in the setup and at any time in the settings. The app then no longer contacts OpenStreetMap for them. The text of your entries is not sent. Maps and place names are part of what the app offers, which is my legitimate interest (Article 6(1)(f) GDPR).',
      ],
      links: [{ text: 'The OpenStreetMap Foundation’s privacy policy', url: osm }],
    },
    {
      title: 'Servers that you connect',
      text: [
        'Sync and photos from Immich are off until you enter a server yourself. The app then exchanges data directly with that server, and whoever runs it is responsible for it. I am not involved. Before sync starts, the app sets up end-to-end encryption with you, so your texts, photos, recordings, places and tag names reach the sync server only in encrypted form. It can still see the date, time and time zone of an entry, when it was written and last changed, the app it was imported from, your home time zone, the word count of an entry and the size of its files, whether it is marked as a favorite, a milestone, restricted or short on purpose, which entries share a tag, when each device last synced, and that you confirmed the notes on first use.',
      ],
    },
    {
      title: 'If you contact me',
      text: [
        'I use your message and your address only to answer you, which is my legitimate interest (Article 6(1)(f) GDPR). I keep messages in my mailbox so that I can look up what we wrote, and delete yours if you ask me to. Emails to mail@gedankenbuch.app go through Cloudflare, which forwards them to my mailbox. My mailbox is with Gmail, a service of Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Ireland. Google can also process the data in the USA and is certified under the EU-US Data Privacy Framework.',
        'If you call me, sipgate GmbH, Gladbacher Str. 74, 40219 Düsseldorf, Germany, connects the call and processes your phone number for it. I use your number only to call you back.',
      ],
      links: [{ text: 'Google’s privacy policy', url: google }],
    },
    {
      title: 'What I promise, and how to check it',
      text: [
        'The app does not send your entries, or anything about how you use it, to me. If that ever changes, it will be described here first, and nothing will be sent unless you agree.',
        'You can check this. Open the developer tools of your browser, choose “Network” and write an entry: every contact with a server is listed there. The app also works without a connection once it has been opened, apart from maps, place names and sync. The source code is public too, so anyone can read what the app does.',
      ],
    },
    {
      title: 'Your rights',
      text: [
        'Where I process personal data about you, you have the right to information, correction, deletion, restriction of processing and data portability. You can also complain to a data protection authority, for example the one where you live.',
      ],
    },
    {
      title: 'Your right to object',
      text: [
        'You can object at any time, on grounds relating to your particular situation, to processing that is based on a legitimate interest (Article 21 GDPR). An email to me is enough.',
      ],
    },
  ],
  de: [
    {
      title: 'Kurz gesagt',
      text: [
        'Dein Tagebuch liegt auf deinem Gerät. Ich bekomme deine Einträge nicht und kann sie nicht sehen. Es gibt kein Konto, keine Werbung und kein Tracking, und die App enthält keine Analyse-Software.',
        'Kontakt zu Servern entsteht in drei Fällen: beim Öffnen dieser Seite, beim Anzeigen von Karten und Suchen von Orten und durch eigene Server, die du verbindest.',
      ],
    },
    {
      title: 'Dein Tagebuch',
      text: [
        'Einträge, Fotos, Aufnahmen, Orte, Tags und Einstellungen werden im Speicher deines Browsers oder der installierten App abgelegt. Dazu gehören auch ein Name für das Gerät, eine Liste der Einträge, die noch synchronisiert werden müssen, und wann du dem Haftungsausschluss zugestimmt oder mit dem Ausprobieren begonnen hast. Bis die Einrichtung fertig ist, gehört auch dazu, welche Schritte hinter dir liegen und welche Einträge Beispiele sind. Wenn du die Erinnerung ans Schreiben einschaltest, gehört auch dazu, wann du zuletzt geschrieben hast; dein Gerät zeigt die Erinnerung selbst an, ohne Server. Auch wann du zuletzt ein Backup gemacht hast, gehört dazu, und wann das nächste fällig ist, wenn du daran erinnert werden möchtest. Hast du einen Ordner für Backups gewählt, gehört auch dieser dazu. Die App speichert dann verschlüsselte Backups in diesen Ordner; kopiert ein Cloud-Dienst den Ordner, ist das eine Sache zwischen dir und dem Dienst. Ohne diesen Speicher kann das Tagebuch nicht funktionieren (§ 25 Abs. 2 Nr. 2 TDDDG). Die App setzt keine Cookies.',
        'Die Daten bleiben, bis du sie in der App löschst oder die Browserdaten für diese Seite entfernst. Da ich keine Kopie habe, kann ich nichts wiederherstellen: Mach bitte Backups.',
        'Die App fragt, bevor sie Kamera, Mikrofon oder deinen Standort verwendet. Was dabei entsteht, landet in deinem Tagebuch. Wenn du deinen aktuellen Standort verwendest, wird der Ortsname nachgeschlagen, wie unter „Karten und Orte“ beschrieben.',
      ],
    },
    {
      title: 'Öffnen der Seite',
      text: [
        'Die App unter gedankenbuch.app und ihre Produktseite unter www.gedankenbuch.app werden von Cloudflare, Inc., 101 Townsend St., San Francisco, CA 94107, USA, ausgeliefert. Wie bei jeder Website werden dabei deine IP-Adresse, die Uhrzeit, die angeforderte Datei und Angaben zu deinem Browser übertragen. Cloudflare verarbeitet sie in meinem Auftrag, um die Seite auszuliefern und vor Angriffen zu schützen. Das ist mein berechtigtes Interesse (Art. 6 Abs. 1 lit. f DSGVO).',
        'Aus diesen Anfragen kann Cloudflare mir Gesamtzahlen anzeigen, zum Beispiel die Zahl der Anfragen und Besucher und ihre Herkunftsländer. Ich kann daraus nicht erkennen, wer du bist oder was du in der App machst. Dafür werden weder Skripte noch Cookies verwendet. Ich selbst bewahre keine Verbindungsdaten auf. Cloudflare bewahrt sie nur so lange auf, wie es sie braucht, um die Seite auszuliefern und zu schützen.',
        'Die Daten können in den USA verarbeitet werden. Cloudflare ist nach dem EU-US Data Privacy Framework zertifiziert.',
        'Lädst du die Dateien herunter, um das Tagebuch selbst zu hosten, leitet gedankenbuch.app dich oder deinen Server zu GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, USA, weiter, wo die Veröffentlichungen liegen. GitHub erhält dann dieselbe Art von Daten, kann sie in den USA verarbeiten und ist dafür selbst verantwortlich. Die Dateien dort anzubieten, ist mein berechtigtes Interesse (Art. 6 Abs. 1 lit. f DSGVO).',
      ],
      links: [
        { text: 'Datenschutzerklärung von Cloudflare', url: cloudflare },
        { text: 'Datenschutzerklärung von GitHub', url: github },
      ],
    },
    {
      title: 'Karten und Orte',
      text: [
        'Karten und Ortsnamen kommen von OpenStreetMap, betrieben von der OpenStreetMap Foundation im Vereinigten Königreich. Sie erhält deine IP-Adresse und Angaben zu deinem Browser und außerdem den gezeigten Kartenausschnitt, sobald die App eine Karte anzeigt, zum Beispiel in einem Eintrag mit Ort; was du in die Ortssuche eingibst; und die Koordinaten, wenn du ein Foto mit Standortangabe hinzufügst, deinen aktuellen Standort verwendest oder einen Punkt auf der Karte wählst.',
        'Karten und Ortsnamen kannst du einzeln ausschalten, bei der Einrichtung und jederzeit in den Einstellungen. Die App wendet sich dafür dann nicht mehr an OpenStreetMap. Der Text deiner Einträge wird nicht übertragen. Karten und Ortsnamen gehören zum Angebot der App, das ist mein berechtigtes Interesse (Art. 6 Abs. 1 lit. f DSGVO).',
      ],
      links: [{ text: 'Datenschutzerklärung der OpenStreetMap Foundation', url: osm }],
    },
    {
      title: 'Server, die du verbindest',
      text: [
        'Sync und Fotos aus Immich sind aus, bis du selbst einen Server einträgst. Die App tauscht die Daten dann direkt mit diesem Server aus, und verantwortlich ist, wer ihn betreibt. Ich bin daran nicht beteiligt. Bevor die Synchronisation startet, richtet die App die Ende-zu-Ende-Verschlüsselung mit dir ein. Der Sync-Server erhält deine Texte, Fotos, Aufnahmen, Orte und Tag-Namen deshalb nur verschlüsselt. Er sieht weiterhin Datum, Uhrzeit und Zeitzone eines Eintrags, wann er geschrieben und zuletzt geändert wurde, aus welcher App er importiert wurde, deine Heimat-Zeitzone, die Anzahl der Wörter und die Größe der Dateien, ob er als Favorit, Meilenstein, geschützt oder absichtlich kurz markiert ist, welche Einträge ein Tag gemeinsam haben, wann jedes Gerät zuletzt synchronisiert hat und dass du die Hinweise vor der ersten Nutzung bestätigt hast.',
      ],
    },
    {
      title: 'Wenn du mich kontaktierst',
      text: [
        'Ich verwende deine Nachricht und deine Adresse nur, um dir zu antworten. Das ist mein berechtigtes Interesse (Art. 6 Abs. 1 lit. f DSGVO). Ich bewahre Nachrichten in meinem Postfach auf, damit ich nachlesen kann, was wir geschrieben haben, und lösche deine, wenn du mich darum bittest. E-Mails an mail@gedankenbuch.app laufen über Cloudflare, das sie an mein Postfach weiterleitet. Mein Postfach liegt bei Gmail, einem Dienst der Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland. Google kann die Daten auch in den USA verarbeiten und ist nach dem EU-US Data Privacy Framework zertifiziert.',
        'Wenn du mich anrufst, verbindet die sipgate GmbH, Gladbacher Str. 74, 40219 Düsseldorf, den Anruf und verarbeitet dafür deine Telefonnummer. Ich nutze deine Nummer nur, um dich zurückzurufen.',
      ],
      links: [{ text: 'Datenschutzerklärung von Google', url: google }],
    },
    {
      title: 'Was ich verspreche, und wie du es prüfst',
      text: [
        'Die App schickt mir weder deine Einträge noch Angaben darüber, wie du sie benutzt. Sollte sich das je ändern, steht es zuerst hier, und nichts wird ohne deine Zustimmung übertragen.',
        'Du kannst das prüfen. Öffne die Entwicklertools deines Browsers, wähle „Netzwerk“ und schreib einen Eintrag: Dort erscheint jeder Kontakt zu einem Server. Nach dem ersten Öffnen funktioniert die App auch ohne Verbindung, bis auf Karten, Ortsnamen und Sync. Auch der Quellcode ist öffentlich, sodass jeder nachlesen kann, was die App tut.',
      ],
    },
    {
      title: 'Deine Rechte',
      text: [
        'Soweit ich personenbezogene Daten von dir verarbeite, hast du das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und Datenübertragbarkeit. Du kannst dich außerdem bei einer Datenschutzbehörde beschweren, zum Beispiel an deinem Wohnort.',
      ],
    },
    {
      title: 'Dein Widerspruchsrecht',
      text: [
        'Aus Gründen, die sich aus deiner besonderen Situation ergeben, kannst du jederzeit einer Verarbeitung widersprechen, die auf einem berechtigten Interesse beruht (Art. 21 DSGVO). Eine E-Mail an mich genügt.',
      ],
    },
  ],
}
