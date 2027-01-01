#!/bin/sh
# Starts the web server. The first time, it downloads the diary before that.
set -e
[ -f /srv/app/index.html ] || sh /etc/caddy/update.sh --first

# Once a day, looks up the number of the newest version. It sends nothing
# about the diary, and it only installs what you tell it to.
if [ "$UPDATE_CHECK" = off ]; then
  rm -f /srv/newest.json
else
  while true; do
    if curl -fsSL --max-time 60 -o /tmp/newest.json "${APP_ARCHIVE%/*}/version.json"; then
      mv /tmp/newest.json /srv/newest.json
      sleep 86400
    else
      sleep 3600
    fi
  done &
fi

exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
