default:
    @just --list

# Create .env and approve .envrc, after cloning
setup:
    [ -f .env ] || cp .env.example .env
    direnv allow .

install:
    npm ci

# Everything CI runs
check: install
    nixfmt --check flake.nix
    npm run typecheck
