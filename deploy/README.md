# VPS deployment

This example uses rootless Podman Quadlet. The container publishes only `127.0.0.1:3117` on the VPS. Keep SSH as the only route to the dashboard.

## Install

From the project checkout on the VPS:

```bash
mkdir -p "$HOME/.local/share/rolekit/private" "$HOME/.config/containers/systemd"
chmod 700 "$HOME/.local/share/rolekit/private"
podman build -t localhost/rolekit:latest -f Containerfile .
cp deploy/rolekit.container "$HOME/.config/containers/systemd/rolekit.container"
systemctl --user daemon-reload
systemctl --user enable --now rolekit.service
```

The service runs as the SSH user's UID through `UserNS=keep-id`. If that UID is not `1000`, update `User=` in the Quadlet file before enabling it. Ensure rootless Podman user services start after reboot; on systemd hosts this may require enabling user lingering.

## Access

On the user's computer, keep this tunnel open:

```bash
ssh -N -L 3117:127.0.0.1:3117 your-ssh-alias
```

Then open `http://127.0.0.1:3117`.

## Resource note

Next.js builds and Node dependencies need temporary disk space. Check free space before building or pulling images. Do not remove images or caches to make room unless you have identified which services still use them.
