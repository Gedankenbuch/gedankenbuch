import type { LegalSection } from './privacyPolicy'

/** The day of the last change to the texts below */
export const disclaimerDate = '2026-12-27'

/**
 * Kept out of the locale files, like the privacy policy. German law does not
 * allow excluding all liability, and a clause that claims to can be void as a
 * whole. So keep the exceptions in the section about liability.
 */
export const disclaimer: Record<'en' | 'de', LegalSection[]> = {
  en: [
    {
      title: 'In short',
      text: [
        'Gedankenbuch is free, and you use it at your own risk. Your diary is stored on your devices and, if you set up sync, on your own server. You alone decide what is in it and how it is protected, so you are responsible for it.',
        'I have no copy of your diary and no key to it. If something is lost, I can’t bring it back.',
      ],
    },
    {
      title: 'What you are responsible for',
      text: [
        'Backups: export your diary regularly and keep the file in another place than your device. Browsers can delete stored data, devices break, and software has bugs. Sync is no substitute for a backup, because it also passes on deletions.',
        'PIN, passphrase and recovery key: keep them safe. There is no way to reset them. If you lose both the passphrase and the recovery key, nobody can open your encrypted entries on a new device. Without encryption, your entries are stored readably on your device, but I don’t restore them for you either.',
        'Your devices and your server: keep them up to date and control who has access to them. This includes the settings, the security and the backups of every server that you connect.',
        'What you write and add: respect the rights of others, for example when you save pictures of them or share something from your diary.',
      ],
      links: [
        { text: 'How to make a backup', url: '/docs/backup' },
        { text: 'What encryption protects, and what it doesn’t', url: '/docs/encryption' },
      ],
    },
    {
      title: 'No warranty',
      text: [
        'I build the app with care, but I give no guarantee that it is free of errors, that it is always available or that it suits a particular purpose. This also applies to its security: encryption lowers the risk that others read your diary, but no software can rule it out.',
        'I can change the app or stop offering it. Your diary then stays on your device, but to be independent of the app you need an export.',
      ],
    },
    {
      title: 'Liability',
      text: [
        'The app is given away for free. As far as the law allows, I am therefore not liable for damage that arises from using it or from not being able to use it. This includes lost, damaged or disclosed entries, forgotten passphrases and lost recovery keys.',
        'The law sets limits to this. I remain liable for intent and gross negligence, for injury to life, body or health, under the German Product Liability Act where it applies, and wherever else liability can’t be excluded by law.',
        'The same applies in favor of everyone who contributes to the app.',
      ],
    },
    {
      title: 'If you run the app for others',
      text: [
        'Anyone who hosts a copy of the app or a sync server for other people is responsible for that service. I have no part in it and no control over it.',
      ],
    },
  ],
  de: [
    {
      title: 'Kurz gesagt',
      text: [
        'Gedankenbuch ist kostenlos, und du nutzt es auf eigene Gefahr. Dein Tagebuch liegt auf deinen Geräten und, wenn du die Synchronisation einrichtest, auf deinem eigenen Server. Du allein entscheidest, was darin steht und wie es geschützt ist. Deshalb bist du dafür verantwortlich.',
        'Ich habe keine Kopie deines Tagebuchs und keinen Schlüssel dazu. Wenn etwas verloren geht, kann ich es nicht zurückholen.',
      ],
    },
    {
      title: 'Wofür du verantwortlich bist',
      text: [
        'Backups: Exportiere dein Tagebuch regelmäßig und bewahre die Datei an einem anderen Ort auf als auf deinem Gerät. Browser können gespeicherte Daten löschen, Geräte gehen kaputt, und Software hat Fehler. Die Synchronisation ersetzt kein Backup, denn sie überträgt auch Löschungen.',
        'PIN, Passphrase und Wiederherstellungsschlüssel: Bewahre sie sicher auf. Sie lassen sich nicht zurücksetzen. Wenn du sowohl die Passphrase als auch den Wiederherstellungsschlüssel verlierst, kann niemand deine verschlüsselten Einträge auf einem neuen Gerät öffnen. Ohne Verschlüsselung liegen deine Einträge lesbar auf deinem Gerät, aber auch dann stelle ich sie nicht für dich wieder her.',
        'Deine Geräte und dein Server: Halte sie aktuell und achte darauf, wer Zugriff hat. Dazu gehören die Einstellungen, die Sicherheit und die Backups jedes Servers, den du verbindest.',
        'Was du schreibst und hinzufügst: Achte die Rechte anderer, zum Beispiel wenn du Bilder von ihnen speicherst oder etwas aus deinem Tagebuch weitergibst.',
      ],
      links: [
        { text: 'So machst du ein Backup', url: '/docs/backup' },
        { text: 'Was die Verschlüsselung schützt und was nicht', url: '/docs/encryption' },
      ],
    },
    {
      title: 'Keine Gewährleistung',
      text: [
        'Ich entwickle die App mit Sorgfalt, garantiere aber nicht, dass sie fehlerfrei ist, immer verfügbar ist oder sich für einen bestimmten Zweck eignet. Das gilt auch für die Sicherheit: Verschlüsselung verringert das Risiko, dass andere dein Tagebuch lesen, aber keine Software kann es ausschließen.',
        'Ich kann die App ändern oder nicht mehr anbieten. Dein Tagebuch bleibt dann auf deinem Gerät, aber um von der App unabhängig zu sein, brauchst du einen Export.',
      ],
    },
    {
      title: 'Haftung',
      text: [
        'Die App wird verschenkt. Soweit das Gesetz es erlaubt, hafte ich deshalb nicht für Schäden, die durch die Nutzung der App entstehen oder dadurch, dass sie nicht nutzbar ist. Dazu gehören verlorene, beschädigte oder bekannt gewordene Einträge, vergessene Passphrasen und verlorene Wiederherstellungsschlüssel.',
        'Das Gesetz setzt dem Grenzen. Ich hafte weiterhin für Vorsatz und grobe Fahrlässigkeit, für Schäden an Leben, Körper oder Gesundheit, nach dem Produkthaftungsgesetz, soweit es anwendbar ist, und überall sonst, wo die Haftung gesetzlich nicht ausgeschlossen werden kann.',
        'Dasselbe gilt zugunsten aller, die an der App mitarbeiten.',
      ],
    },
    {
      title: 'Wenn du die App für andere betreibst',
      text: [
        'Wer eine Kopie der App oder einen Sync-Server für andere betreibt, ist für dieses Angebot selbst verantwortlich. Ich bin daran nicht beteiligt und habe darauf keinen Einfluss.',
      ],
    },
  ],
}
