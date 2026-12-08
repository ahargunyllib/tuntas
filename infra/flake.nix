{
  description = "Tuntas infra tooling: Ansible and ansible-lint";

  inputs.nixpkgs.url = "github:nixos/nixpkgs?ref=nixos-unstable";

  outputs =
    { nixpkgs, ... }:
    let
      systems = [
        "aarch64-darwin"
        "x86_64-linux"
      ];
      forEachSystem = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      devShells = forEachSystem (pkgs: {
        default = pkgs.mkShell {
          # `ansible` is ansible-core plus the community collections (community.general, ansible.posix).
          packages = [
            pkgs.ansible
            pkgs.ansible-lint
          ];
          # ansible-lint has its own Python environment, so point it at the bundled collections.
          ANSIBLE_COLLECTIONS_PATH = "${pkgs.python3Packages.ansible}/${pkgs.python3.sitePackages}";
        };
      });
    };
}
