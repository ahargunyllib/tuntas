# keys

Public SSH keys, besides your own, that may log in as the `deploy` user. `main.yml` installs every `*.pub` file here and removes keys that aren't listed.

- `github-actions.pub`: the key the release workflow deploys with. Its private half is the `DEPLOY_SSH_KEY` secret.
