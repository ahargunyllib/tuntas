# ADR-013: One VPS, provisioned with Ansible, running Docker Compose

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

- ADR-002 chose long-running processes in containers, deployed with Docker Compose. It left the host, reverse proxy, and TLS open.
- The processes: `server` (runs migrations as a one-off step before it starts), `discord-bot`, `telegram-bot`, `console` (a static SPA), and PostgreSQL 18. The server runs as one replica (ADR-003).
- Only the server and the console need to be reachable over HTTPS. The bots only open outbound connections.
- Traffic is a demo's worth. One person runs it, and learning basic DevOps is a goal.
- The domain is `ahargunyllib.dev`, with DNS on Cloudflare, managed by hand.

## Decision

- **One VPS running Ubuntu 26.04 LTS** hosts every process and the database.
- **Ansible in `infra/` provisions the host:** a `deploy` user, SSH hardening, firewall, fail2ban, automatic security updates, and Docker Engine with the Compose plugin. Deploying the app is a separate step, added with the Dockerfiles.
- **CI builds the images and pushes them to GHCR.** The host only pulls. It never builds.
- **Caddy runs as a container in the app's Compose file** and is the only service that publishes ports (80 and 443). It gets TLS certificates from Let's Encrypt automatically.
- **One origin: `tuntas.ahargunyllib.dev`.** Caddy serves the console and proxies `/rpc` to the server, the same as the console's dev proxy.
- **DNS records point straight at the VPS**, without the Cloudflare proxy.

## Reasons

- **One VPS is enough** for one server replica, two bots, and a small database. It is also the cheapest setup that still teaches the whole path: host, network, TLS, and containers.
- **Ansible makes the host reproducible.** A fresh VPS becomes ready with one command, and the playbooks document every change made to it. It needs nothing on the host beyond SSH and Python.
- **Ubuntu 26.04 LTS** has support until 2031, Docker publishes packages for it, and VPS providers offer it.
- **Images from CI** keep builds off a small host, where a pnpm monorepo build is slow and can run out of memory. Every deploy runs the image CI built, and a rollback is a tag change.
- **Caddy** handles HTTPS with a few lines of config. Running it in Compose versions it with the app, and it reaches services by name on the Compose network.
- **One origin** means no CORS and one certificate, and production matches development.

## Consequences

- **Docker-published ports bypass the host firewall.** Only Caddy publishes ports. PostgreSQL and the apps stay on the Compose network.
- **The `deploy` user has passwordless sudo and is in the `docker` group**, so its SSH key is equivalent to root. Login is SSH-key only, and root login is disabled.
- **Automatic security updates can reboot the host** at a fixed time (03:00 WIB). The bots reconnect after the reboot, and work in progress resumes from the database (ADR-008).
- **Docker itself does not update automatically.** Its packages come from Docker's repository, not Ubuntu's security pocket. Updating Docker restarts every container, so it is done by hand.
- **Logs stay on the host** (ADR-011): each container's stdout goes to Docker's `local` log driver, rotated, and is read with `docker compose logs`. There is no drain yet.
- **Everything shares one machine.** Losing the VPS loses the database, so backups are needed before real data lives there.
- **Without the Cloudflare proxy, the VPS IP is public.** There is no CDN or DDoS layer.

## Alternatives considered

- **A managed platform** (Fly.io, Railway, Render): less to run, but most of the DevOps learning goes away. Persistent bot processes and PostgreSQL also cost more there.
- **Kubernetes** (k3s): far more moving parts than one host needs.
- **Shell scripts or cloud-init instead of Ansible:** cloud-init runs once at first boot, and scripts are hard to make safe to run again. Ansible checks state before it changes it, so the same playbook can run again later.
- **Building images on the host:** no registry, but slow, memory-hungry, and builds can differ between runs.
- **Traefik:** configuration through container labels, more than one site needs. **nginx with certbot:** teaches the most, but adds a renewal job and more config to maintain.
- **Debian 13:** leaner, but most tutorials and provider images target Ubuntu. **Ubuntu 24.04:** two years older, with shorter remaining support.
- **The Cloudflare proxy in front:** hides the IP and adds caching. It also adds a second TLS hop and a dependency on Cloudflare for the core path, which the project avoids.

## Not decided here

The production Compose file, Dockerfiles, the deploy playbook and CI workflow, how secrets reach the host, database backups, and monitoring.
