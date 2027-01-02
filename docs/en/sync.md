# Sync between devices

With sync, you write on your phone on the way and go on at your computer at home, in the same diary. This takes a server that you or someone you trust runs. On just one device, [backups](backup.md) are enough for you.

## What you need

The address of a database, a user name and a password. You get them from the person who runs the server. If that is you, start with [Your own sync server](couchdb.md).

There is no Gedankenbuch server that you could use instead. [Why it works this way](privacy.md#why-couchdb-for-sync).

## Connect the first device

1. Set a [PIN](security.md). It protects the login on this device.
2. Go to **Settings → Sync** and enter the address of the database, such as `https://couch.example.com/diary`, with the user name and password.
3. Choose **Test Connection**, then **Enable Sync**.
4. If your diary isn’t encrypted yet, choose a passphrase and save the recovery key. Sync then starts by itself. See [Turn on encryption](turn-on-encryption.md).

The app contacts the server only after you choose one of these two buttons.

If the server is in your home network or reached through a VPN, Chrome and some other browsers then ask whether the diary may connect to devices on your local network. **Allow** it, or the diary can’t reach the server. This also applies to a normal internet address such as `couch.example.com` if it points to an address in your local network, such as `192.168.1.20`. Each device asks for itself.

![The sync settings with the address of the database, user name and password](../../src/assets/docs/sync-en.webp "1248x616")

## Add another device

1. Open the diary on the new device, choose **Start your diary**, agree to the disclaimer and choose **Connect an existing diary**. Set a PIN.
2. On the device that already syncs, go to **Settings → Sync** and choose **Show QR code**.
3. On the new device, in **Settings → Sync**, choose **Scan QR code** and point the camera at the code.
4. Choose **Enable Sync** on the new device. If the diary is encrypted, enter the passphrase when the app asks for it.

The code contains the address and login of your server, so don’t let anyone photograph it. It doesn’t contain your encryption passphrase.

If the new device already has entries of its own, it asks for the passphrase before it syncs and encrypts them first.

## Your devices

**Settings → Sync** lists the devices that sync the diary and when each last did. You can name them. Removing one only takes it off the list. If you lose a device, change the password on your server to shut it out.

## Before you lock the diary

The app syncs only while the diary is open and unlocked. If you lock it in the middle of an upload, it covers your entries at once and still uploads the rest. Then it locks by itself. You see how many changes are left, and can choose:

- **Back to the diary** takes you back to where you were.
- **Lock now** waits no longer. The changes are saved on this device, and the app uploads them after the next unlock.

The same happens if your sync server is out of reach, if the upload is stuck for five minutes or if the diary [locks itself](security.md#set-a-pin): it loses nothing and uploads the rest later.

## Offline and conflicts

You can write without a connection, for example on a train or in a tent. The app syncs everything as soon as it reaches the server again.

> **Let a device finish syncing before you change the same entry on another one.** Otherwise there are two versions, and the diary shows only one of them afterwards.

If you delete an entry, it disappears from all devices. So make [backups](backup.md) as well.

## If it doesn’t work

| What you see | What to do |
| --- | --- |
| `Failed to fetch`, `Load failed` or `NetworkError` | The browser got no answer that it may use. If you just set up the server, it probably [doesn’t allow the diary’s address](couchdb.md#1-allow-the-diarys-address) yet (CORS). Otherwise check the address and that the server is running. |
| The browser asks about devices on your local network | Allow it. That is how it sees a server in your home network or a VPN. If you once said no, it doesn’t ask again and you see `Failed to fetch`: click the icon to the left of the address, allow the local network there and test again. More about [permissions](security.md#permissions). |
| `Name or password is incorrect` | Check the user name and password. |
| `Account is temporarily locked` | There were several wrong attempts. Wait a few minutes, then try again with the right password. |
| `You are not allowed to access this db` | The user has [no access to this database](couchdb.md#3-give-the-user-this-one-database). |
| `Database does not exist` | Check the end of the address, after the last slash. If the name is right, [create the database](couchdb.md#2-create-a-database-and-a-user). |
| `offline` | Sync is on, but the server doesn’t answer at the moment. It goes on by itself once the server can be reached. |
| A message that the diary on the server has a different key | You turned on encryption on two devices separately, and each now has a key of its own. So the app has synced nothing. If the server has the right diary, back up what is only on this device, reset it under **Settings → Storage and deletion** and connect it again. |
| A question whether to merge two diaries | This device and the server have entries, but none in common. Choose **Cancel** if the address is wrong. **Merge both diaries** puts all entries into one diary on every device. |
| Entries seem to be missing | Choose **Check sync** under **Settings → Sync**. It compares every document with the server. |
