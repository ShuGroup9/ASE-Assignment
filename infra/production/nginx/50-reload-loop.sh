#!/bin/sh
# Reloads nginx every 6 hours to pick up renewed certificates.
(
  while sleep 21600; do
    /docker-entrypoint.d/40-certs.sh && nginx -s reload
  done
) &
