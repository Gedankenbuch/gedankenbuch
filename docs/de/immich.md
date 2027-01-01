# Fotos aus Immich

[Immich](https://immich.app) ist eine Fotosammlung, die du auf deinem eigenen Server betreibst. Wenn du sie verbindest, kannst du die Fotos eines Tages ins Tagebuch übernehmen, ohne sie auf dem Handy zu suchen.

## Immich verbinden

1. Lege im Tagebuch eine [PIN](security.md) fest. Sie schützt den Schlüssel auf diesem Gerät.
2. Öffne in Immich **Kontoeinstellungen → API-Schlüssel** und erstelle einen Schlüssel nur mit den Berechtigungen `asset.read` und `asset.view`. Damit kann das Tagebuch deine Fotos nur ansehen.
3. Öffne im Tagebuch **Einstellungen → Synchronisation → Immich-Fotos** und gib die Adresse deines Servers und den Schlüssel ein.
4. Wähle **Speichern und testen**. Du siehst deine neuesten Fotos oder eine Meldung, was noch fehlt.

Der Schlüssel bleibt auf diesem Gerät. Wiederhole die Schritte 3 und 4 also auf deinen anderen Geräten.

## Fotos in einen Eintrag übernehmen

Benutze das Immich-Symbol eines Eintrags. [Einträge schreiben](writing.md#fotos-aus-immich-hinzufügen) zeigt, wie das geht.

## Mit einem Foto beginnen

Wenn du das Tagebuch öffnest, zeigt dir die Timeline oben Fotos aus der letzten Woche, von bis zu drei Tagen, über die du noch nicht geschrieben hast. Diese Reihe heißt **Tage ohne Eintrag**. Wähle ein Foto, und das Tagebuch legt für diesen Tag einen Eintrag mit dem Foto, seiner Zeit und seinem Ort an, in dem du gleich schreiben kannst. Die Zahl am Ende eines Tages öffnet alle seine Fotos, um mehrere auszuwählen.

Das Kreuz blendet die Vorschläge bis morgen aus. Ganz ausschalten kannst du sie in den Einstellungen mit **Tage ohne Eintrag vorschlagen**. Solange sie an sind, fragt das Tagebuch deinen Immich-Server beim Öffnen nach den Fotos dieser Tage.

## Wenn der Test sagt, dass die Adresse nicht erlaubt ist

Die App spricht direkt aus deinem Browser mit Immich. Der Server muss deshalb Anfragen von der Adresse des Tagebuchs erlauben (CORS). Das stellst du im Reverse Proxy vor Immich ein.

Für nginx ergänzt du das im `location`-Block mit dem `proxy_pass` zu Immich. Ersetze `https://diary.example.com` durch die Adresse des Tagebuchs, ohne Schrägstrich am Ende.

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

Ein `location`-Block mit eigenen `add_header`-Zeilen übernimmt die des `server`-Blocks nicht mehr. Wiederhole dort also alle, die du brauchst.

Für Caddy:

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
