# How it is built

Gedankenbuch is a program that runs entirely in your browser. This page describes its parts and the projects it is built on, for those who want to know what they rely on.

## The app does the work

A web server only delivers the app’s files. After the first visit, your browser keeps them, so the app also starts without a connection. Everything else happens on your device: writing, searching, encrypting and reducing the size of photos.

So there is no program of ours on a server that handles your entries. That is also why you can [host the diary yourself](self-hosting.md) with little more than a folder of files.

## The way of an entry

1. **You write.** The editor turns your text into simple HTML.
2. **The app encrypts it,** if [encryption](encryption.md) is on, along with its photos and recordings. The key never leaves your device in readable form.
3. **The app saves it on your device,** in your browser’s database (IndexedDB). That is where the app reads it from, with or without a connection.
4. **The app syncs it,** if you have set up [sync](sync.md). Your device and your sync server exchange what has changed since the last time, in both directions.
5. **Other devices do the same** with that server, so in the end each has the whole diary.

The search works on your device too. It reads the entries into memory while the diary is unlocked. The app keeps that copy in memory only and sends it nowhere.

## What it is built on

| | What it does here |
| --- | --- |
| **[PouchDB](https://pouchdb.apache.org)** | Stores the diary in the browser and syncs it |
| **[CouchDB](https://couchdb.apache.org)** | The database on your sync server, if you use one |
| **[Web Crypto](https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API)** | The browser’s own encryption, so the app brings no ciphers of its own |
| **[Vue](https://vuejs.org)** | The user interface |
| **[Tiptap](https://tiptap.dev)** | The editor |
| **[Leaflet](https://leafletjs.com)** and **[OpenStreetMap](https://www.openstreetmap.org)** | Maps and place names |

All of them are open or public standards. The [credits](credits.md) list every other project in the app, with its license.

## Why PouchDB and CouchDB

The two speak the same language: PouchDB brings CouchDB’s way of syncing into the browser. It was made for devices that are often offline, and it carries photos and recordings as well as text.

CouchDB is a long-standing project of the Apache Software Foundation. PouchDB joined the foundation’s [incubator](https://incubator.apache.org/projects/pouchdb.html) in 2025, where projects prepare to become full Apache projects. For a diary that should last for decades, it matters that neither belongs to a single company.

[Privacy choices](privacy.md#why-couchdb-for-sync) explains what this means for you.

## Other connections

The app only contacts other services for certain features: OpenStreetMap for maps and places, and [Immich](immich.md) if you connect it. The [privacy policy](/privacy) lists every connection.
