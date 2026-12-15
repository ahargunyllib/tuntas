# infra

Ansible for the Tuntas VPS ([ADR-013](../docs/adr/0013-single-vps-with-ansible-and-compose.md)). `main.yml` turns a fresh Ubuntu 26.04 VPS into a hardened Docker host. `deploy.yml` runs the app on it with the images CI pushed to GHCR.

## What it does

| Playbook | Logs in as | Does |
| --- | --- | --- |
| `00-bootstrap.yml` | `root` (`bootstrap_user`) | Creates `deploy` with your SSH key and passwordless sudo. Skips once root login is off. |
| `01-hardening.yml` | `deploy` | SSH: keys only, no root, only `deploy`. UFW: deny incoming except 22 (rate-limited), 80, 443. fail2ban for SSH. Security updates every day, rebooting at 03:00 WIB when needed. UTC, journal capped at 500 MB, 2 GB swap if none. |
| `02-docker.yml` | `deploy` | Docker Engine and the Compose plugin from Docker's apt repository. Rotated container logs. `deploy` in the `docker` group. |
| `03-deploy.yml` (`deploy.yml`) | `deploy` | Copies `compose.prod.yaml` and writes `.env` to `/opt/tuntas`, pulls, starts the stack (migrations first), waits for the server, checks the site, and prunes images older than 3 days. |

## Setup

Ansible comes from the Nix flake in this folder. `pkgs.ansible` includes the community collections the playbooks use.

```bash
cd infra
nix develop              # ansible and ansible-lint, pinned by flake.lock
cp inventory/hosts.example.ini inventory/hosts.ini   # ignored by git; set the VPS IP
```

Without Nix: `pipx install --include-deps ansible && pipx install ansible-lint`.

## Provision a new VPS

1. Create the VPS with Ubuntu 26.04 and your SSH key (`~/.ssh/id_ed25519.pub`, or set `deploy_ssh_public_key_file`) on `root`. Other keys allowed to log in as `deploy` go in `keys/`. If the provider gives a sudo user such as `ubuntu`, set `bootstrap_user`.
2. In Cloudflare, add an `A` record (and `AAAA` if the VPS has IPv6) for `tuntas` pointing at the VPS. Use **DNS only**, not proxied.
3. Run:

   ```bash
   ansible-playbook main.yml
   ```

4. From now on, log in with `ssh deploy@<ip>`.

The playbooks can run again at any time. On later runs, the first task reports root as `UNREACHABLE` and is ignored. That is expected, because root login is off.

Defaults live in `vars/host.yml`. Override them per host in `inventory/hosts.ini`.

## Deploy

App secrets live in `vars/secrets.yml`, committed encrypted with ansible-vault. The vault password stays out of git, in `.vault-password` here and in the `ANSIBLE_VAULT_PASSWORD` secret.

```bash
# Once: pick a vault password, then create the encrypted secrets file and commit it.
openssl rand -base64 32 > .vault-password
cp vars/secrets.example.yml vars/secrets.yml        # fill in real values
ansible-vault encrypt --vault-password-file .vault-password vars/secrets.yml

# Deploy latest, or a given commit (also how to roll back):
ansible-playbook deploy.yml --vault-password-file .vault-password
ansible-playbook deploy.yml --vault-password-file .vault-password -e tuntas_tag=sha-<commit>
```

Edit secrets with `ansible-vault edit --vault-password-file .vault-password vars/secrets.yml`. Only `postgres_password` is required. The rest are optional, and `templates/app.env.j2` writes each one left out as empty:

| Variable in `secrets.yml` | `.env` on the host | Without it |
| --- | --- | --- |
| `postgres_password` | `POSTGRES_PASSWORD` | The deploy fails. |
| `openrouter_api_key` | `OPENROUTER_API_KEY` | The server runs without Agent runs. |
| `tool_credentials_key` | `TOOL_CREDENTIALS_KEY` | Tools can't have credentials (ADR-022). Changing it loses the stored ones. |
| `telegram_bot_token`, `telegram_channel_connection_key` | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHANNEL_CONNECTION_KEY` | The Telegram bot stays idle. |
| `discord_bot_token`, `discord_queue_channel_id`, `discord_channel_connection_key` | `DISCORD_BOT_TOKEN`, `DISCORD_QUEUE_CHANNEL_ID`, `DISCORD_CHANNEL_CONNECTION_KEY` | The Discord bot stays idle. |
| `better_auth_secret`, `google_client_id`, `google_client_secret`, `console_allowed_emails` | `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `CONSOLE_ALLOWED_EMAILS` | Nobody can sign in to the console, and it shows why. |

The connection keys come from the server's `connection-keys` command. Run it in `/opt/tuntas`:

```bash
docker compose run --rm migrate node dist/main.mjs connection-keys "<business name>"
```

It creates the Business with that name only when none exists; otherwise it uses the Business the console shows and ignores the name. It prints new Telegram and Discord keys once, and the old keys stop working, so put both in the vault and deploy. Running it again is safe, but every run replaces the keys the bots use. Quote `discord_queue_channel_id` in YAML. A Discord queue channel ID that is set but isn't a Discord ID stops the Discord bot from starting.

CI fails if `vars/secrets.yml` is ever committed unencrypted. If that happens, rotate every value in it.

### Console sign-in

The console signs Business admins in with Google ([ADR-019](../docs/adr/0019-console-sign-in-with-better-auth.md)). The template writes `BETTER_AUTH_URL=https://<site_address>` itself. To turn sign-in on:

1. In [Google Cloud Console](https://console.cloud.google.com/), pick or create a project. Under **Google Auth Platform → Branding**, set the app name and support email. Under **Audience**, choose **External** and publish the app, or keep it in testing and add each Business admin as a test user.
2. Under **Clients**, create an OAuth client of type **Web application** with these **Authorized redirect URIs**:
   - `https://tuntas.ahargunyllib.dev/api/auth/callback/google` (production, `https://<site_address>/...`)
   - `http://localhost:5173/api/auth/callback/google` (local dev through the console's Vite server)
3. Put the values in the vault (`ansible-vault edit --vault-password-file .vault-password vars/secrets.yml`):

   ```yaml
   better_auth_secret: <output of `openssl rand -base64 32`>
   google_client_id: <client ID>
   google_client_secret: <client secret>
   console_allowed_emails: "you@example.com,teammate@example.com"
   ```

4. Deploy (`ansible-playbook deploy.yml ...`, or let the next release do it). `/rpc/signIn/status` then answers `signed_out` instead of `unavailable`.

Changing who may sign in is an edit to `console_allowed_emails` and a deploy. Someone taken off the list loses access on their next request. Rotating `better_auth_secret` signs everyone out.

For local dev, set the same five values as environment variables for `vp run dev`, in their upper-case names, with `BETTER_AUTH_URL=http://localhost:5173`.

### Deploy from GitHub Actions

After CI passes on `main`, `release.yml` pushes the images and runs `deploy.yml` with that commit's tag. The deploy job is skipped until `DEPLOY_HOST` is set. One-time setup:

```bash
ssh-keygen -t ed25519 -N '' -C github-actions -f /tmp/tuntas-ci   # a key only CI uses
cp /tmp/tuntas-ci.pub keys/github-actions.pub                     # commit it, then:
ansible-playbook main.yml                                         # installs it on the host

gh secret set DEPLOY_SSH_KEY --env production < /tmp/tuntas-ci
ssh-keyscan -t ed25519 <ip> | gh secret set DEPLOY_KNOWN_HOSTS --env production
gh secret set ANSIBLE_VAULT_PASSWORD --env production < .vault-password
gh variable set DEPLOY_HOST --body <ip>
rm /tmp/tuntas-ci /tmp/tuntas-ci.pub
```

Check the `ssh-keyscan` output against `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` on the host, so CI trusts the right key. Revoke CI by deleting `keys/github-actions.pub` and running `main.yml`.

## Take down and bring back

The VPS IP is the `DEPLOY_HOST` variable (`gh variable list`). Everything on the host comes from this repo and GHCR, except the database. The database is only in the `postgres-data` volume, so back it up before you delete anything.

Keep `.vault-password` safe. GitHub keeps a copy in `ANSIBLE_VAULT_PASSWORD`, but a secret can't be read back.

### Back up and restore the database

```bash
ssh deploy@<ip> 'cd /opt/tuntas && docker compose exec -T postgres pg_dump -U tuntas -Fc tuntas' > tuntas.dump
```

The dump holds customer messages, so keep it out of git and delete it once you no longer need it. To restore it into a running stack, stop the apps, restore over the schema `migrate` made, then start them again:

```bash
scp tuntas.dump deploy@<ip>:/opt/tuntas/
ssh deploy@<ip>
cd /opt/tuntas
docker compose stop web server discord-bot telegram-bot
docker compose exec -T postgres pg_restore -U tuntas -d tuntas --clean --if-exists --no-owner < tuntas.dump
docker compose up --detach
rm tuntas.dump
```

`up` runs `migrate` again, which applies any migration newer than the dump. Restore with the same `tool_credentials_key` the dump was made with, or every Tool loses its credentials (ADR-022).

### Stop the app but keep the host

```bash
gh variable delete DEPLOY_HOST                       # or the next merge to main starts it again
ssh deploy@<ip> 'cd /opt/tuntas && docker compose down'
```

Never add `-v`: it deletes the volumes, and the database with them. To bring the app back, run `deploy.yml` and set `DEPLOY_HOST` again.

While the app is down, the firewall still opens only 22, 80, and 443. For anything else on the host, add its ports to `firewall_open_ports` and run `main.yml`, so a rebuilt host opens them too. A port a container publishes skips the firewall either way.

### Rebuild on a new VPS

1. Back up the database, as above.
2. Follow [Provision a new VPS](#provision-a-new-vps) with the new IP in `inventory/hosts.ini` and in the Cloudflare `A` record.
3. Run `deploy.yml`. Caddy gets a new certificate by itself.
4. Restore the dump, as above. Without a dump, the database starts empty: run `connection-keys`, put the new keys in the vault, and deploy again, or the bots stay idle.
5. Point CI at the new host:

   ```bash
   gh variable set DEPLOY_HOST --body <new-ip>
   ssh-keyscan -t ed25519 <new-ip> | gh secret set DEPLOY_KNOWN_HOSTS --env production
   ```

Google sign-in keeps working, because the domain stays the same.

## Things to know

- **Docker-published ports bypass UFW.** Only Caddy publishes public ports (80 and 443). Jaeger's UI binds to `127.0.0.1:16686` only (ADR-017). Other services stay on the Compose network. Never publish PostgreSQL.
- **`deploy` is root-equivalent** (passwordless sudo and the `docker` group). Guard every key in `keys/`, including the CI key in GitHub.
- **GHCR packages start private.** After the first release, make each `tuntas-*` package public, or the pull fails.
- **Docker doesn't update automatically.** Its packages are outside Ubuntu's security pocket, and an update restarts every container. Run `sudo apt upgrade` by hand.
- **Lost the key?** Use the provider's web console to log in and fix `~deploy/.ssh/authorized_keys`.

## Traces

The server sends traces to Jaeger on the host (ADR-017). Its UI isn't public. Open it through an SSH tunnel, then browse to http://localhost:16686:

```bash
ssh -N -L 16686:localhost:16686 deploy@<ip>
```

Traces are kept for 7 days (`docker/jaeger/config.yaml`), in the `jaeger-data` volume. They aren't backed up.

Jaeger is capped at 384 MiB of memory (`compose.prod.yaml`). `Refusing data` in `docker logs tuntas-jaeger-1`, or `OOMKilled: true` from `docker inspect`, means traces are being lost. The server is unaffected.

## Test locally

An OrbStack machine stands in for a VPS:

```bash
orb create ubuntu:resolute tuntas-test
orb -m tuntas-test -u root bash -c 'apt-get update && apt-get install -y openssh-server && mkdir -p /root/.ssh'
cat ~/.ssh/id_ed25519.pub | orb -m tuntas-test -u root tee /root/.ssh/authorized_keys
orb list   # put the machine's IP in inventory/hosts.ini
ansible-playbook main.yml
```

OrbStack machines share the host's kernel and already have swap, so the swap step is skipped there. To deploy images built locally instead of pulling them, load them with `docker save … | ssh deploy@<ip> docker load` and run `deploy.yml -e deploy_pull=false -e site_address=localhost -e deploy_check_site=false`. Delete the machine with `orb delete tuntas-test`.

CI runs the syntax check and `ansible-lint` when `infra/` changes (`.github/workflows/infra.yml`).
