# Lock and safety

A PIN keeps other people who use your device out of the diary. The safety check tells you what else you can do.

![The lock screen, asking for the PIN](../../src/assets/docs/lock-en.webp "780x1688")

## Set a PIN

Go to **Settings → Lock and encryption** and choose **Set PIN**. Letters are allowed too, and a longer PIN is harder to guess. The diary then locks itself after the time you choose there, and at once with `Alt` + `Shift` + `L`.

Each of your devices has its own PIN, which never leaves that device.

> **There is no way to reset a forgotten PIN.** See [If your PIN doesn’t work](#if-your-pin-doesnt-work).

A PIN locks the app, but it does not encrypt your entries. Someone with access to the files on your device could still read them, unless you also [turn on encryption](turn-on-encryption.md).

## Unlock with fingerprint or face

With a PIN set, enable **Passkey Unlock** under **Settings → Lock and encryption**. The PIN keeps working. If your browser or device doesn’t support this, the app says so.

## If your PIN doesn’t work

- Each device has its own PIN. Try the one you set on this device.
- A PIN can contain letters. Check the keyboard layout, and whether letters are upper or lower case.
- If you enabled passkey unlock on this device, choose **Back to Biometrics**.

If you have forgotten the PIN, nobody can reset it. If passkey unlock still works, [remove the PIN with your passkey](#change-or-remove-the-pin) and set a new one. Otherwise you can start over on this device and bring your entries back:

1. Make sure your entries exist elsewhere: on another device that syncs, or in a [backup](backup.md).
2. Delete the browser’s data for this site. This removes the diary from this device, including everything that was neither synced nor backed up.
3. Open the diary again and [connect it to your sync server](sync.md#add-another-device), or [restore the backup](backup.md). If your diary is encrypted and you sync, you need your passphrase or recovery key.

## Change or remove the PIN

To change the PIN, you remove it and set a new one. Your entries stay as they are.

1. Have your passphrase ready, and also the login for your sync server and the Immich key if you use them. The old PIN protects them on this device, so you enter them again afterwards.
2. Turn off sync and automatic backups.
3. Remove the PIN under **Settings → Lock and encryption**. The app asks for the current PIN or your passkey.
4. Set the new PIN and turn everything on again.

If you have forgotten the PIN, use the passkey in the third step, if you set it up on this device.

The app also asks for the PIN or passkey before you turn encryption on or off, or change the passphrase or recovery key. This way nobody can do that in your open diary.

## Cover single entries

Is someone sitting next to you, or picking up your open device? With **Restrict entry** in the “...” menu you cover the text and pictures of an entry.

- **To read them,** choose **Unlock entry**. This reveals all restricted entries until the diary locks. If you have a PIN, the app asks for it or your passkey first.
- **To cover them,** choose **Hide again** on the red button **Locked entries are visible**. It is in the menu, or above it on a phone.
- **To recognize them,** look for a small lock. It is open while you can read them.

Someone who knows the browser’s developer tools can still get at the text. What protects you from that is [an encrypted diary](encryption.md) that you lock when you walk away.

Until you unlock them, the life view and the map leave restricted entries out.

## Safety check

The shield in the menu (on a computer: at the bottom left) is green if all is well, amber if something could be better and red if something needs your attention. Choose it to see what to do:

![The safety check with a list of things to do, each with a button](../../src/assets/docs/safety-en.webp "1120x1248")

## Permissions

**Settings → Permissions** lists what your browser may let the diary use. The diary works without any of these, and your browser asks when you first need one:

| Permission | What it is for |
| --- | --- |
| Persistent storage | Your browser [keeps the diary when space runs low](backup.md#keep-the-browser-from-deleting-your-diary). Most browsers decide this themselves, without asking you. |
| Notifications | The [reminder to write](writing.md#be-reminded-to-write), if you turn it on |
| Microphone | [Voice notes](writing.md#record-audio) |
| Camera | Scanning the QR code when you [add another device](sync.md#add-another-device) |
| Location | Adding your current location to an entry |
| Local network | A sync server or Immich in your home network or a VPN. Only some browsers, such as Chrome, ask for this. |

If you once said no, the browser doesn’t ask again. Allow it in the settings for this website, or for the installed app in the settings of your phone.
