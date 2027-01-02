# What encryption protects

With end-to-end encryption, your device encrypts your entries before it syncs them. The server you sync with stores them without being able to read them.

That server is always one [you have chosen yourself](sync.md). Gedankenbuch has none, and without sync your diary is on no server at all. Encryption then still protects the entries stored on your device.

## What is encrypted, and what isn’t

If you sync, your server needs a few facts for it, and the app needs them to sort and count entries quickly. Everything you write stays encrypted.

| | Encrypted | Readable on your sync server |
| --- | --- | --- |
| **Entries** | Title, text, place, details imported from Journey such as mood and weather | Date and time, time zone or distance from UTC, when it was written and last changed, the app it was imported from, number of words |
| **Home time zone** | Nothing | Its name, such as “Europe/Berlin” |
| **Photos and recordings** | The files, their names, types, titles and captions, and how they are cropped | How many there are and how large they are |
| **Tags** | Their names | Which entries share a tag, but not which tag it is |
| **Marks** | Nothing | Whether an entry is a favorite, a milestone, restricted or “fine as it is” |
| **Merged entries** | Their content | That an entry was merged from others |
| **Collections** | Everything, including name, tag and picture | How many there are and how large they are |
| **Your devices** | Name, browser and system | When each was added and, to the hour, when it last synced |

So someone with access to your sync server can tell that you wrote 300 words on a Tuesday evening and added two photos. They can’t tell what you wrote, where you were or who was with you. The time zone only gives away the rough part of the world.

As with any server, it also sees the IP addresses of your devices and when they connect.

## What it can’t protect

- **An unlocked diary.** Whoever holds your unlocked device can read it, and with the browser’s developer tools also the restricted entries. That is what the PIN and the automatic lock are for.
- **A very short PIN.** The encryption key on your device is protected by the PIN. Someone who copies the device’s data could try out a four-digit PIN. Use a longer one if this worries you.
- **Settings on the device.** Your saved places, the address of your sync server and settings such as the font are stored on the device without encryption. The login for the server is encrypted with your PIN.
- **Maps.** Maps and place names come from OpenStreetMap, which sees the places being shown or looked up, but nothing else from your entries. The [privacy policy](/privacy) has the details.
- **Files you export.** [E-books, web pages and Markdown files](backup.md#export-your-diary) are not encrypted, so that other programs can open them. Backups are.

## How it works

For those who want to check: the app encrypts entries, files and collections with AES-256-GCM. The key comes from a random 256-bit secret that your device creates. The server stores this secret only in encrypted form, once locked with your passphrase (PBKDF2-SHA256 with 600,000 iterations) and once with the recovery key. Keyed fingerprints (HMAC-SHA256) replace the tags. Each device keeps a copy of the secret, encrypted with a key made from its PIN. A backup file carries the secret locked in the same two ways, and has an encryption key of its own that comes from it.

## Turn it on

Under **Settings → Lock and encryption**. [Turn on encryption](turn-on-encryption.md) has the steps, also for a diary that already syncs.
