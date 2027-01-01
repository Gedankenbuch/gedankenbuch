# Photos from Immich

[Immich](https://immich.app) is a photo library that you run on your own server. Connect it, and you can add the photos of a day to your diary without searching for them on your phone.

## Connect Immich

1. Set a [PIN](security.md) in the diary. It protects the key on this device.
2. In Immich, open **Account settings → API keys** and create a key with only the permissions `asset.read` and `asset.view`. With these, the diary can only look at your photos.
3. In the diary, go to **Settings → Sync → Immich photos** and enter the address of your server and the key.
4. Choose **Save and test**. You see your newest photos, or a message that says what is missing.

The key stays on this device, so repeat steps 3 and 4 on your other devices.

## Add photos to an entry

Use the Immich icon of an entry. [Writing entries](writing.md#add-photos-from-immich) shows how it works.

## Start from a photo

When you open the diary, the timeline shows you photos from the last week at the top, of up to three days that you haven’t written about. This row is called **Days without an entry**. Choose a photo, and the diary makes an entry for that day with the photo, its time and its place, ready for you to write. The number at the end of a day opens all of its photos, to choose several.

The cross hides the suggestions until tomorrow. To turn them off for good, use **Suggest days without an entry** in the settings. While they are on, the diary asks your Immich server for the photos of these days when you open it.

## If the test says the address isn’t allowed

The app talks to Immich directly from your browser, so the server has to allow requests from the diary’s address (CORS). You set this up in the reverse proxy in front of Immich.

For nginx, add this inside the `location` block that has the `proxy_pass` to Immich. Replace `https://diary.example.com` with the address of the diary, without a slash at the end.

```nginx
if ($request_method = OPTIONS) {
    add_header Access-Control-Allow-Origin "https://diary.example.com";
    add_header Access-Control-Allow-Methods "GET, POST";
    add_header Access-Control-Allow-Headers "x-api-key, content-type";
    add_header Access-Control-Max-Age 86400;
    return 204;
}
add_header Access-Control-Allow-Origin "https://diary.example.com" always;
```

A `location` with its own `add_header` lines no longer takes over those of the `server` block, so repeat any you have there.

For Caddy:

```caddy
immich.example.com {
    @preflight {
        method OPTIONS
        header Origin https://diary.example.com
    }
    header Access-Control-Allow-Origin https://diary.example.com
    handle @preflight {
        header Access-Control-Allow-Methods "GET, POST"
        header Access-Control-Allow-Headers "x-api-key, content-type"
        header Access-Control-Max-Age 86400
        respond 204
    }
    handle {
        reverse_proxy immich-server:2283
    }
}
```
