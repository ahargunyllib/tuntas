# Builds and tags every production image in one BuildKit session, so the shared build
# stage of the Dockerfile runs once. CI pushes them to GHCR (.github/workflows/release.yml).
#   docker buildx bake -f docker-bake.hcl --load   # build locally
variable "REGISTRY" {
  default = "ghcr.io/ahargunyllib"
}

variable "TAG" {
  default = "dev"
}

# Set by GitHub Actions. The GitHub Actions cache only works there.
variable "GITHUB_ACTIONS" {
  default = ""
}

group "default" {
  targets = ["app"]
}

target "app" {
  name     = app
  matrix   = { app = ["server", "discord-bot", "telegram-bot", "mock-api", "web"] }
  target   = app
  context  = "."
  tags     = ["${REGISTRY}/tuntas-${app}:${TAG}", "${REGISTRY}/tuntas-${app}:latest"]
  labels = {
    "org.opencontainers.image.source" = "https://github.com/ahargunyllib/tuntas"
  }
  cache-from = GITHUB_ACTIONS == "true" ? ["type=gha,scope=${app}"] : []
  cache-to   = GITHUB_ACTIONS == "true" ? ["type=gha,scope=${app},mode=max"] : []
}
