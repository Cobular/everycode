# everycode.cobular.com: Caddy with the exported web app baked in. Export first, then build with
# the export passed in as the `site` context:
#
#   bun run export:web
#   docker build --build-context site=dist -t everycode-web web
#
# The context is `web/`, so nothing else in the repository can reach the image.
#
# Pinned by digest because nothing updates it for us. Same Caddy as streetcrypt.id's image.
FROM docker.io/library/caddy:2.11.4-alpine@sha256:6aeddd44c3078b0f9a35206472a11420648a79c184603ef95957d0a20044cb2b

# Caddy writes to its XDG dirs even with the admin API off. Owned by the uid the chart runs as, so
# `docker run` works without volumes; Kubernetes mounts emptyDirs over both anyway.
RUN mkdir -p /data /config && chown 1000:1000 /data /config

COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=site . /srv/

# A typo in the Caddyfile fails the build, not the rollout.
RUN caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile

USER 1000:1000
EXPOSE 8080
