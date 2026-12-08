# infra

Ansible that turns a fresh Ubuntu 26.04 VPS into a hardened Docker host for Tuntas ([ADR-013](../docs/adr/0013-single-vps-with-ansible-and-compose.md)). It provisions the host only. It does not deploy the app.

## What it does

| Playbook | Logs in as | Does |
| --- | --- | --- |
| `00-bootstrap.yml` | `root` (`bootstrap_user`) | Creates `deploy` with your SSH key and passwordless sudo. Skips once root login is off. |
| `01-hardening.yml` | `deploy` | SSH: keys only, no root, only `deploy`. UFW: deny incoming except 22 (rate-limited), 80, 443. fail2ban for SSH. Security updates every day, rebooting at 03:00 WIB when needed. UTC, journal capped at 500 MB, 2 GB swap if none. |
| `02-docker.yml` | `deploy` | Docker Engine and the Compose plugin from Docker's apt repository. Rotated container logs. `deploy` in the `docker` group. |

## Setup

Ansible comes from the Nix flake in this folder. `pkgs.ansible` includes the community collections the playbooks use.

```bash
cd infra
nix develop              # ansible and ansible-lint, pinned by flake.lock
cp inventory/hosts.example.ini inventory/hosts.ini   # ignored by git; set the VPS IP
```

Without Nix: `pipx install --include-deps ansible && pipx install ansible-lint`.

## Provision a new VPS

1. Create the VPS with Ubuntu 26.04 and your SSH key (`~/.ssh/id_ed25519.pub`, or set `deploy_ssh_public_key_file`) on `root`. If the provider gives a sudo user such as `ubuntu`, set `bootstrap_user`.
2. In Cloudflare, add an `A` record (and `AAAA` if the VPS has IPv6) for `tuntas` pointing at the VPS. Use **DNS only**, not proxied.
3. Run:

   ```bash
   ansible-playbook main.yml
   ```

4. From now on, log in with `ssh deploy@<ip>`.

The playbooks can run again at any time. On later runs, the first task reports root as `UNREACHABLE` and is ignored. That is expected, because root login is off.

Defaults live in `vars/host.yml`. Override them per host in `inventory/hosts.ini`.

## Things to know

- **Docker-published ports bypass UFW.** Only Caddy may publish ports (80 and 443). Other services stay on the Compose network. Never publish PostgreSQL.
- **`deploy` is root-equivalent** (passwordless sudo and the `docker` group). Guard its key.
- **Docker doesn't update automatically.** Its packages are outside Ubuntu's security pocket, and an update restarts every container. Run `sudo apt upgrade` by hand.
- **Lost the key?** Use the provider's web console to log in and fix `~deploy/.ssh/authorized_keys`.

## Test locally

An OrbStack machine stands in for a VPS:

```bash
orb create ubuntu:resolute tuntas-test
orb -m tuntas-test -u root bash -c 'apt-get update && apt-get install -y openssh-server && mkdir -p /root/.ssh'
cat ~/.ssh/id_ed25519.pub | orb -m tuntas-test -u root tee /root/.ssh/authorized_keys
orb list   # put the machine's IP in inventory/hosts.ini
ansible-playbook main.yml
```

OrbStack machines share the host's kernel and already have swap, so the swap step is skipped there. Delete the machine with `orb delete tuntas-test`.

CI runs the syntax check and `ansible-lint` when `infra/` changes (`.github/workflows/infra.yml`).
