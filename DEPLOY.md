# Deploying to home display

The display runs on `ssh home` in a detached screen session, served at http://home.lan/display/ via nginx reverse proxy to port 20200.

## Commands

```bash
./build.sh              # Full deploy (sync, install deps, restart server)
./build.sh frontend     # Frontend-only deploy (no restart needed)
./build.sh serve        # Local test server on port 20201
./build.sh status       # Check remote server status
```

## Rollback

See `DOWNGRADE.md` on the remote host at `/home/sam/Code/home_display/DOWNGRADE.md`.
