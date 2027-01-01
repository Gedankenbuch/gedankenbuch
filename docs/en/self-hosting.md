# Host it yourself

You can run the diary and its sync server on a machine of your own, with Docker Compose.

**This guide is for people who already run containers.** You should know how to start them, read their logs and edit their settings. To open the diary on your phone too, you also need to know how to set up a domain or a private network.

You don’t need any of this to use the diary. You can open it at its usual address, and if you only want sync, a [CouchDB server](couchdb.md) is enough.

## What runs on your server

- **Caddy** is the web server for the diary’s files and the reverse proxy for CouchDB. It passes everything under `/couchdb` on to the database, so the diary and sync have the same address. With a domain of your own, it also gets the certificate.
- **CouchDB** is the database for [sync](sync.md). It can only be reached through Caddy. A third container creates the database and its login at every start, and then stops.

## What you need

- A computer that stays on, such as a home server, a NAS, a Raspberry Pi with a 64-bit system or a rented server
- Docker with Docker Compose 2.23.1 or newer
- For your phone and other devices, an address with `https://`: see [Open it on your other devices](#open-it-on-your-other-devices)

## Start it

**1. Download the setup.** This creates the folder `gedankenbuch` with `compose.yaml`, the settings and a few short scripts that you can read first.

```bash
curl -fL https://gedankenbuch.app/self-host/setup.tar.gz | tar -xz
cd gedankenbuch
cp env.example .env
```

**2. Choose two passwords** and enter them in the file `.env`. Use letters and digits only. If port 8080 is already in use on your computer, change `HTTP_PORT` there too, for example to `HTTP_PORT=127.0.0.1:8082`.

**3. Start it.** The first start also downloads the diary and creates the database.

```bash
docker compose up -d
```

**4. Open** `http://localhost:8080` on the same computer, or the port you chose. If you want to use the diary on other devices, set up the address below first. The browser stores the diary separately for each address, so what you write at `localhost` is missing at the new one.

## Open it on your other devices

On other devices, the diary needs an address with `https://`. This isn’t only about protecting the connection. At an address such as `http://192.168.1.20:8080`, browsers turn off two functions that the diary needs: the one it [encrypts your entries](encryption.md) with, and working offline.

`localhost` is an exception. On the computer itself, both work without `https://`, so you can encrypt your diary there too.

For your other devices, choose one of these ways:

| You have | What to do |
| --- | --- |
| A domain that points to this computer, with ports 80 and 443 open to the internet | Remove the `#` from the lines with `ADDRESS`, `HTTP_PORT` and `HTTPS_PORT` in `.env`, enter your domain and run `docker compose up -d`. Caddy gets the certificate and renews it. |
| A reverse proxy of your own | Let it forward your domain to `http://localhost:8080`. If it runs on another computer, set `HTTP_PORT=8080` in `.env`, without `127.0.0.1`, so that it can reach the diary. |
| Neither, or you don’t want to open ports | Install [Tailscale](https://tailscale.com/docs/features/tailscale-serve) on this computer and your devices, and run `tailscale serve --bg 8080`. It shows the address, which only your own devices can open. |

## Turn on sync

In the diary, set a [PIN](security.md). Then go to **Settings → Sync** and enter:

| Field | What to enter |
| --- | --- |
| Remote URL | The address of your diary followed by `/couchdb/diary`, such as `https://diary.example.com/couchdb/diary` |
| Username | `diary` |
| Password | The `SYNC_PASSWORD` from `.env` |

Choose **Test Connection**, then **Enable Sync**. The app sets up [encryption](turn-on-encryption.md) with you first. You [add other devices](sync.md#add-another-device) with a QR code.

## Update

When there is a newer version, the menu shows its number in green, and on a phone the menu button gets a green dot. Choose the number to see what’s new. This downloads the newest version:

```bash
docker compose exec web update
```

Open diaries then offer the new version. If the download fails, the old version stays in use. These commands update Caddy and CouchDB:

```bash
docker compose pull
docker compose up -d
```

To find out about new versions, your server asks gedankenbuch.app once a day for the newest version number and what’s new in it. The address leads to the [releases on GitHub](https://github.com/Gedankenbuch/gedankenbuch/releases), where the downloads are too. It sends nothing about your diary, and your browser isn’t involved. To turn this off, add `UPDATE_CHECK=off` to `.env` and run `docker compose up -d`.

### Stay on one version

Every [release](https://github.com/Gedankenbuch/gedankenbuch/releases) has a version number. To stay on one, make a [backup](backup.md), add its download to `.env` with that number in the address, and run `docker compose up -d` and then the update command from above:

```bash
APP_ARCHIVE=https://github.com/Gedankenbuch/gedankenbuch/releases/download/2027.01.15.0900/gedankenbuch.tar.gz
```

Remove the line to get the newest version again. While it is there, your server doesn’t tell you about newer ones.

## Back it up

Everything worth keeping is in the folder `data`, next to `compose.yaml`, and not inside the containers. Include it and the file `.env` in your server’s backup. CouchDB’s files can be [copied while it is running](https://docs.couchdb.org/en/stable/maintenance/backups.html).

Make [backups in the diary](backup.md) as well. They are encrypted and can be restored without a server.

## If others use your copy

You are responsible for the copy that you run. It therefore shows neither the legal notice nor the privacy policy of gedankenbuch.app, only a link to that policy. Depending on where you live and who uses it, you may need your own.
