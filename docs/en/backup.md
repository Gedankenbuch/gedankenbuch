# Backup, export and import

A backup is for restoring your diary, and an export is for reading it without the app. You find them under **Settings → Backup** and **Settings → Export**.

## Make a backup

![The settings for a backup: folder, how often, and the buttons](../../src/assets/docs/backup-en.webp "1152x594")

A backup is one encrypted file with all entries, photos, recordings and collections. It doesn’t contain your settings, saved places, PIN or logins.

The first time, the app asks you to set a PIN and to [turn on encryption](turn-on-encryption.md). It does this once, for your diary, backups and sync together. Then there are two ways:

- **Into a folder**, in Chrome and Edge. Select **Choose folder**, and how often: every day, week or month, or only when you choose to. The app then saves by itself if something has changed.
- **As a download**, in every browser, with **Download backup**. The app then offers the next one in the timeline every month if something has changed. You can also set this to every day, every week or never.

In the app installed from Chrome or Edge, you can choose **Also remind me with a notification**. It comes once and without a sound when a backup needs you.

> **Keep your passphrase or recovery key outside the app.** Without one of them, nobody can open a backup on another device.

If you change the passphrase or the recovery key, earlier backups still open with the old one.

> **Make backups even if you sync.** An entry you delete by mistake disappears from all devices. The backup still has it. The safety check reminds you after 90 days.

## Choose a good folder

A folder on the same device doesn’t help if the device is lost. So choose one that is copied elsewhere:

- **Computer:** a folder that Google Drive, OneDrive, Dropbox or iCloud Drive keeps in sync, or one on a NAS.
- **Android:** a folder on the phone. The Google Drive app doesn’t upload folders by itself, so you need a separate app that does.

> **Android says “Can’t use this folder”?** To protect your privacy, Android blocks the **Download** folder itself and the top level of the phone’s storage. A folder inside them works. Tap **Create new folder**, name it “Gedankenbuch”, for example, and then tap **Use this folder**. Android then asks whether Chrome may access it.

## While a backup is running

The app makes backups while the diary is open and unlocked.

- **Keep the app open and in front** until the notice is gone. With many photos, this can take some minutes.
- **You want to lock the diary?** It waits for the backup and then locks by itself. **Lock now** cancels the backup.
- **Something got in the way?** The app starts a backup into the folder again later.
- **On Android,** Chrome asks after each start of the app whether it may write to the folder. Tap **Save to folder now** in the timeline then.

Each file holds the whole diary. The app never deletes old backups, so you can do that yourself when they take up too much space.

## Restore a backup

Under **Restore backup**, select **Show backups in folder** and then **Restore** next to the one you want, or select **Choose file**. If the backup comes from another diary or device, the app asks for its passphrase or recovery key. It adds the entries that are missing and leaves the existing ones as they are.

This is also how you move your diary to another device without a server. The new device asks for a PIN first and then takes over the key from the backup, so your passphrase and recovery key stay the same.

Older backups have a password of their own, and the app asks for that instead.

## Export your diary

![The settings for exporting: period, format and title](../../src/assets/docs/export-en.webp "1168x824")

A book has one chapter per month and is made for reading. With Markdown files, every entry gets a file of its own, which you can change and sort in other programs. Choose the format:

- **E-book (.epub)** opens on e-readers and in apps such as Apple Books. It has no audio recordings.
- **Web pages (.zip)** open in any browser, with recordings. Unpack the file and open `index.html`.
- **Markdown files (.zip)** open in Obsidian and in any text editor. See [Open your diary in Obsidian](#open-your-diary-in-obsidian).

> **The exported file is not encrypted.** Anyone who has the file can read it. Locked entries and collections are only included if you tick them.

The app can’t read a book back in. It can [import Markdown files](#import-notes), but only a backup holds everything.

## Open your diary in Obsidian

Export it as **Markdown files (.zip)** and unpack the file. In Obsidian, select **Open folder as vault** and choose the unpacked folder. It contains:

- **Entries**, one file each, in a folder per year. The name starts with the day, such as `2026-09-03 Rain in Bergen.md`.
- **Collections**, such as journeys and people. Each entry links to its collections, so Obsidian lists the entries of a journey as its backlinks.
- **Files**, with photos and recordings. They appear below the text of their entry.

Date, time, tags, place and other details are at the top of each file, where Obsidian shows them as properties.

Obsidian doesn’t allow spaces in tags. The tag “Jonas Weber” becomes `Jonas-Weber` there, and the file also keeps the original name.

## Import notes

If you have kept a diary in Obsidian or another program that saves Markdown files, you can bring it along. You find this under **Settings → Import**.

1. Select **Choose folder** for a vault on this device, or **Choose ZIP files** for one or more packed ones.
2. The app shows how many new entries it found, and from which years. If your notes are in several folders, choose the ones that belong in your diary.
3. Select **Import**. Keep the app open until it is done.

Everything happens on your device. The app uploads nothing.

- **Date:** a note needs a day, as the property `date` or in its name, such as `2026-09-03 Tea with Anna.md`. The app lists notes without one and leaves them out.
- **Title and tags:** the title comes from the name of the file, and tags from the properties and the text.
- **Photos and recordings** in the note are added to the entry. The app makes large photos smaller.
- **What the diary doesn’t have,** changes its form: tables become lines of text, and links to other notes become their names. Other properties are left out.

You can import the same files again, for example after adding new notes. Entries your diary already has stay as they are.

An export of this app also brings back its collections, places and favorites.

## Keep the browser from deleting your diary

Browsers may delete the data of websites if the device runs out of space. Under **Settings → Safety** you can ask yours to keep the diary. It usually agrees once the app is installed.

Clearing the browser’s data yourself always deletes the diary on this device. So does **Delete the diary on this device**, but it leaves the copy on your sync server alone.
