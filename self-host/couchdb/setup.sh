#!/bin/bash
# Creates in CouchDB what the diary needs to sync: a database, and a login that
# may use this one database only. What is there already stays.
set -euo pipefail
server=http://couchdb:5984

# The login goes in through a file, so it doesn't show up in the process list
printf 'user = "admin:%s"\n' "$ADMIN_PASSWORD" > /tmp/login
call() { curl -sS -K /tmp/login -H 'Content-Type: application/json' "$@"; }

# expect "allowed status codes" "what it does" curl arguments...
expect() {
  local wanted=" $1 " what=$2 status
  shift 2
  status=$(call -o /tmp/answer -w '%{http_code}' "$@")
  if [[ "$wanted" != *" $status "* ]]; then
    echo "Could not $what ($status): $(cat /tmp/answer)"
    exit 1
  fi
}

# 1. The database. 412 means that it exists.
expect '201 202 412' 'create the database' -X PUT "$server/$DATABASE"

# 2. The login, or its new password if it exists
user="$server/_users/org.couchdb.user:$SYNC_USER"
rev=$(call "$user" | sed -n 's/.*"_rev":"\([^"]*\)".*/\1/p')
printf '{"name":"%s","password":"%s","roles":[],"type":"user"}' "$SYNC_USER" "$SYNC_PASSWORD" > /tmp/user
expect '201 202' 'create the login' -X PUT "$user${rev:+?rev=$rev}" -d @/tmp/user

# 3. Its rights: admin of this database, because the diary stores its indexes there
printf '{"admins":{"names":["%s"],"roles":[]},"members":{"names":["%s"],"roles":[]}}' "$SYNC_USER" "$SYNC_USER" > /tmp/rights
expect '200' 'set the rights' -X PUT "$server/$DATABASE/_security" -d @/tmp/rights

echo "The database \"$DATABASE\" and the login \"$SYNC_USER\" are ready."
