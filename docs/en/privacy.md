# Privacy choices

The diary keeps your entries on your device. These are the places where other programs come into play, and what to choose if you want to keep everything to yourself.

## Where your entries are

In your browser’s storage, on your device. There is no Gedankenbuch server and no account. Your entries only go to another computer if you set up [sync](sync.md) yourself.

Maps are the exception that you may not expect: they come from OpenStreetMap, which sees the places being shown or looked up. You can turn off both, each on its own, under **Settings → Places and maps**. The [privacy policy](/privacy) lists every such connection.

## Why CouchDB for sync

- **It belongs to you.** You run the database yourself, so no company holds your diary, and nobody else can shut it down.
- **It is made for working offline.** Every device has the whole diary. They exchange what has changed as soon as they are connected.
- **It is open and proven.** CouchDB is a free project of the Apache Software Foundation, and others can check how it works.

The price is that somebody has to set it up. If you rent the server or someone else runs it for you, [turn on encryption](turn-on-encryption.md) first, so that they can’t read your entries. If one device is enough for you, you need no server at all.

## Why Immich for photos

Most people have their photos in a cloud such as Google Photos or iCloud, where the provider stores them. [Immich](https://immich.app) does the same job on a server of your own: its phone app backs up your photos, and it is open source.

The diary talks to it directly, with a key that can only look at photos. Nobody else learns which photos you pick. Immich is optional: you can always choose photos from your device.

## Dictating

The app has no dictation of its own, but you can use any program that types what you say. The question is where your voice goes.

| | Where your voice is turned into text |
| --- | --- |
| **Handy** (Windows, macOS, Linux) | On your computer |
| **iPhone and iPad** | On the device or at Apple. The keyboard settings say which applies. |
| **Android with Google’s keyboard** | At Google. On a Pixel 6 or newer, advanced voice typing works on the phone. |
| **Windows voice typing** | [At Microsoft](https://support.microsoft.com/en-us/windows/privacy/speech-voice-activation-inking-typing-and-privacy) |

**On a computer, I recommend [Handy](https://handy.computer).** It is free and open source, and it types into any program, so also into your diary. Choose the model Parakeet V3: it understands 25 European languages, including English and German. Handy downloads it once, and your voice stays on your computer. Leave the experimental post-processing off, or use it only with a model on your own computer, because a cloud service would receive your text. Handy also keeps a history of your recordings and their text. To keep none, set the history limit to 0 in its advanced settings.

**On a phone, check before you dictate something private:**

- **iPhone and iPad:** look under **Settings → General → Keyboard**. Unless it says that your device processes the dictation, your words go to [Apple](https://www.apple.com/uk/legal/privacy/data/en/ask-siri-dictation).
- **Android:** Google writes that its keyboard [sends your voice to Google](https://support.google.com/gboard/answer/9058584). [Advanced voice typing](https://support.google.com/gboard/answer/11197787) on Pixel phones is different, but its “Fix it” feature and the newer [Rambler](https://support.google.com/gboard/answer/17468539) use Google’s servers too. A keyboard with offline voice input, such as [FUTO Keyboard](https://keyboard.futo.org), avoids this.

You can also [record a voice note](writing.md#record-audio). The entry keeps it as a recording, like a photo.

## Spell checking

Chrome has two spell checkers. The basic one works on your computer. The **enhanced** one [sends what you type to Google](https://support.google.com/chrome/answer/12027911). You find the choice in Chrome’s settings under **Languages**.

Browser extensions that check your writing or translate pages can read your entries too. Turn them off for the diary, or use a browser profile without extensions.
