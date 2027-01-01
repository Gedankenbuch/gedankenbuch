#!/bin/sh
# Downloads the newest version of the diary: docker compose exec web update
#
# It is unpacked next to the old version and the two are swapped at the end, so
# a download that fails changes nothing.
set -e
echo "Downloading $APP_ARCHIVE"
curl -fsSL --retry 3 -o /srv/new.tar.gz "$APP_ARCHIVE"
rm -rf /srv/new /srv/old
mkdir /srv/new
tar -xzf /srv/new.tar.gz -C /srv/new
rm /srv/new.tar.gz
[ -f /srv/new/index.html ] && [ -f /srv/new/headers.caddy ]
[ ! -d /srv/app ] || mv /srv/app /srv/old
mv /srv/new /srv/app

if [ "$1" != --first ] && ! caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile 2>/tmp/reload.log; then
  cat /tmp/reload.log
  mv /srv/app /srv/new
  mv /srv/old /srv/app
  echo "The new version could not be started. The old one is still in use."
  exit 1
fi
echo "The diary is up to date."
