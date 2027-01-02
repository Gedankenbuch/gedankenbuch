# Turn on encryption

With encryption on, nobody can read your entries without your key: not on your sync server, and not in a backup file. You don’t need it to start writing. The app sets it up with you when you first make a backup or turn on sync, which takes a few minutes.

[What encryption protects](encryption.md) explains what stays readable.

## Turn it on

> **Is your diary already synced without encryption?** Then follow [Encrypt a diary that already syncs](#encrypt-a-diary-that-already-syncs).

1. Set a [PIN](security.md) if you haven’t yet.
2. Choose **Set up** under **Settings → Backup**, **Enable Sync** under **Settings → Sync**, or **Turn on encryption** under **Settings → Lock and encryption**. All three lead to the same steps.
3. Choose a passphrase of at least 12 characters. Several random words work well.
4. Write down the **recovery key** or store it in a password manager. The app shows it only once.
5. Choose **Encrypt my entries** and wait until it has finished. If you lock or close the diary before that, continue later with **Encrypt remaining entries** under **Settings → Lock and encryption**.

![The window for encryption, asking for a passphrase and its repetition](../../src/assets/docs/encryption-en.webp "896x700")

## Passphrase, recovery key and PIN

| | What it is for |
| --- | --- |
| **Passphrase** | Opens the diary or a backup on a new device. You type it once per device. |
| **Recovery key** | Does the same if you have forgotten the passphrase. |
| **PIN** | Opens the diary every day, on this device only. |

If you know either the passphrase or the recovery key, you can always get in. On a device that is already unlocked, you can set a new passphrase and create a new recovery key under **Settings → Lock and encryption**.

> **If you lose the passphrase and the recovery key, nobody can open your entries on a new device.** There is no copy of them anywhere, and I can’t help you either.

## Turn it off

Turn off sync and automatic backups first, because they only work with encryption. **Settings → Lock and encryption → Turn off encryption** then decrypts all entries on this device.

Each of your other devices asks whether you turned it off yourself if it learns about it through sync. If you didn’t, choose **Keep encryption on**: someone may have changed data on your sync server.

## Encrypt a diary that already syncs

CouchDB keeps old versions of entries, so readable text would stay on the server after you turn on encryption. That is why you move to a new database:

1. Let every device finish syncing, then [make a backup](backup.md).
2. On one device, turn off sync, turn on encryption and let it encrypt all entries.
3. Create a new, empty [database on your server](couchdb.md), enter its address on that device and turn on sync.
4. On each other device, choose **Settings → Storage and deletion → Delete the diary on this device**, set a PIN, [connect it to the new database](sync.md#add-another-device) and enter the passphrase. Check that everything is there.
5. Reset the first device as well and connect it again. It then holds only encrypted data.
6. Delete the old database after a few days.
