# Caddy + CrowdSec bouncer (HTTP + AppSec). Same Caddy version as the base compose file.
FROM caddy:2.11.9-builder-alpine AS build
RUN xcaddy build --with github.com/hslatman/caddy-crowdsec-bouncer/http --with github.com/hslatman/caddy-crowdsec-bouncer/appsec
FROM caddy:2.11.9-alpine
COPY --from=build /usr/bin/caddy /usr/bin/caddy
