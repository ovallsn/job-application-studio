# VPS deployment

This example uses rootless Podman Quadlet and host networking so RoleKit can call the rootful job-search worker through host loopback. Next.js binds only to `127.0.0.1:3117`; keep SSH as the only route to the dashboard. The RoleKit process can also reach other loopback services on the VPS, so keep this service trusted and its dedicated worker token private.

## Install

From the project checkout on the VPS:

```bash
mkdir -p "$HOME/.local/share/rolekit/private" "$HOME/.config/containers/systemd"
mkdir -p "$HOME/.config/rolekit"
chmod 700 "$HOME/.local/share/rolekit/private"
chmod 700 "$HOME/.config/rolekit"
podman build -t localhost/rolekit:latest -f Containerfile .
cp deploy/rolekit.container "$HOME/.config/containers/systemd/rolekit.container"
systemctl --user daemon-reload
systemctl --user enable --now rolekit.service
```

The service runs as the SSH user's UID through `UserNS=keep-id`. If that UID is not `1000`, update `User=` in the Quadlet file before enabling it. Ensure rootless Podman user services start after reboot; on systemd hosts this may require enabling user lingering.

## Optional email bridge

The matching `job-search-vps` worker source must be rebuilt first. Its system Quadlet can publish the API only on `127.0.0.1:8000`; do not bind it to `0.0.0.0` or a public address. Add a unique 256-bit `ROLEKIT_API_TOKEN` to the worker's private environment file. Use the same value as `JOB_SEARCH_WORKER_API_TOKEN` in `$HOME/.config/rolekit/rolekit.env`:

```dotenv
JOB_SEARCH_WORKER_URL=http://127.0.0.1:8000
JOB_SEARCH_WORKER_API_TOKEN=put-the-private-token-here
```

Set that file to mode `0600`. Keep the worker token separate from `WORKER_API_TOKEN`; the dedicated token can access only `/v1/rolekit/*`. Leave the variables absent to keep the email bridge disabled. Email stays unavailable until the worker image, system Quadlet, and private environment have all been updated.

The app sends the PDF in memory and does not log the preview token or body. The worker performs the final public recipient check, uses the shared employer lock, and records delivery outcomes. Do not retry an uncertain result.

## Access

On the user's computer, keep this tunnel open:

```bash
ssh -N -L 3117:127.0.0.1:3117 your-ssh-alias
```

Then open `http://127.0.0.1:3117`.

The sample worker port is reachable only by processes on the VPS. RoleKit uses host networking to reach it, and its own Next.js server still binds only to loopback.

## Resource note

Next.js builds and Node dependencies need temporary disk space. Check free space before building or pulling images. Do not remove images or caches to make room unless you have identified which services still use them.
