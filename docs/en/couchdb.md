# Your own sync server

For whoever runs the server: how to set up CouchDB so that the diary can sync with it. It is a free database that runs on a home server, a NAS or a rented server.

If you don’t run a CouchDB yet, it is easier to [host the diary and CouchDB together](self-hosting.md). That does all of this for you.

## What you need

- CouchDB 3.2 or newer
- An address starting with `https://` where your devices can reach it

In the examples, the diary is at `https://diary.example.com` and the server at `https://couch.example.com`. Replace both with your own.

## 1. Allow the diary’s address

Add this to the CouchDB configuration (`local.ini`) and restart CouchDB. The origin is the address you see when the diary is open, up to the first slash.

```ini
[chttpd]
enable_cors = true

[cors]
origins = https://diary.example.com
credentials = true
methods = GET, PUT, POST, HEAD, DELETE
headers = accept, authorization, content-type, origin, referer
```

To check it, ask the server from a terminal. If the answer contains `access-control-allow-origin` with the address of your diary, it is set up correctly.

```bash
curl -i -H 'Origin: https://diary.example.com' https://couch.example.com/
```

## 2. Create a database and a user

Replace `admin` with your CouchDB administrator. `curl` asks for the password.

```bash
curl -u admin -X PUT https://couch.example.com/diary

curl -u admin -X PUT https://couch.example.com/_users/org.couchdb.user:anna \
  -H 'Content-Type: application/json' \
  -d '{"name": "anna", "password": "a-long-password", "roles": [], "type": "user"}'
```

## 3. Give the user this one database

The user has to be an admin of it, because the app also stores its indexes there. This gives no rights to the rest of the server.

```bash
curl -u admin -X PUT https://couch.example.com/diary/_security \
  -H 'Content-Type: application/json' \
  -d '{"admins": {"names": ["anna"], "roles": []}, "members": {"names": ["anna"], "roles": []}}'
```

The CouchDB documentation explains [CORS](https://docs.couchdb.org/en/stable/config/http.html) and [users and permissions](https://docs.couchdb.org/en/stable/intro/security.html) in detail.

## Connect your devices

The address of the database is `https://couch.example.com/diary`. Enter it with the user name and password on the first device, as described under [Sync between devices](sync.md#connect-the-first-device).

If anyone else has access to the server, [turn on encryption](turn-on-encryption.md) before that.

## Several people

Each person needs a database and a user of their own, so repeat steps 2 and 3 for each. They can’t read each other’s diaries. The administrator of the server can read all that aren’t encrypted.
