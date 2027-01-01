# Admin access for AJK members (zihni)

Members reach the admin pages over Tailscale at https://zihni.tail852be3.ts.net/admin
and log in with their own `editor` account.

## 1. Tailscale policy

The `grants` section of the tailnet policy needs this line, so that people who were
sent a share of zihni can reach it on port 443 only:

```json
{"src": ["autogroup:shared"], "dst": ["zihni"], "ip": ["tcp:443"]},
```

## 2. Install the account tool

The deployed app folder has no account script, so copy it and its libraries from the
repo. Run as `zdev`, after `npm ci` in the repo. Run it again if the script or Node
changes.

```bash
cd ~/solat-wise-display
T=/opt/solat-wise-display/tools
sudo mkdir -p $T/node_modules
sudo cp scripts/admin-users.mjs $T/
sudo cp -r node_modules/{better-sqlite3,bindings,file-uri-to-path,bcryptjs} $T/node_modules/
sudo chmod -R a+rX $T
```

## 3. Manage accounts

Run from `/`, as the service user, against the live database:

```bash
cd / && sudo -u surau env DATA_DIR=/var/lib/solat-wise-display /usr/local/bin/node /opt/solat-wise-display/tools/admin-users.mjs list
```

Replace `list` with:

- `add <username> editor` to create a member account
- `passwd <username>` to reset a password
- `remove <username>` to delete an account

## 4. Add a member

1. In the Tailscale admin console, open Machines, zihni, Share, and create a one-use
   invite link. Send it to that person privately.
2. The member installs Tailscale, signs in, accepts the share and switches Tailscale on.
3. Create their account (section 3) with a temporary password.
4. The member logs in, on mobile data with WiFi off, and changes the password at
   `/admin/account`.

## 5. Remove a member

Revoke their share in the Tailscale admin console, and run `remove <username>`.
