# Rebuild guide: Surau Seri Tijanni prayer display

Two machines:

| Machine | What it does | OS | Users |
|---|---|---|---|
| `zihni` | Holds the code, runs the app and keeps the database | Rocky Linux 10 (x86_64) | `zdev` (code, deploy, backup), `surau` (runs the app) |
| `suraust` (Raspberry Pi 3 Model B) | Shows the display on the TV, nothing else | Raspberry Pi OS Trixie (labwc) | `sst` |

Rewritten on 2027-01-01 from the working setup. The full sequence has not been run end to end on fresh machines, so fix any step that fails and update this file.

Address: https://zihni.tail852be3.ts.net (Tailscale only, not public). Access for committee members is in `docs/ADMIN_ACCESS.md`.

Not held in git: the database (it holds the admin accounts) and uploads (private repo `zubaide/solat-wise-data`, which also holds the Hafs font because it sits in uploads), the GitHub token, the Tailscale login, and the session secret (`/etc/seritijanni.env`; a new one only logs everyone out).

Paths on zihni:

| Path | Content |
|---|---|
| `/home/zdev/solat-wise-display` | Code (git clone), where builds are made |
| `/opt/solat-wise-display/dist` | The running build (`dist.old` is the previous one) |
| `/opt/solat-wise-display/tools` | Admin account script and its packages |
| `/var/lib/solat-wise-display` | Database, uploads, prayer times, Quran text |
| `/home/zdev/solat-wise-data` | Clone of the private backup repo |

## Part A: zihni

### A1. Packages, Node 24 and the code

```bash
sudo dnf install -y git gcc-c++ make python3
```

Install Node 24 so that `/usr/local/bin/node` exists (`node -v` prints v24). On the current machine `dnf search nodejs` hangs, so do not rely on it.

```bash
git config --global user.name "zubaide"
git config --global user.email "YOUR_EMAIL"
git config --global credential.helper store
git clone https://github.com/zubaide/solat-wise-display.git ~/solat-wise-display
cd ~/solat-wise-display && npm ci
```

Use `npm ci`, not `npm install`: it installs exactly what `package-lock.json` pins and fails instead of changing it.

Check the database driver:

```bash
node -e 'const D=require("better-sqlite3");console.log(new D(":memory:").prepare("select sqlite_version() v").get())'
```

If it says "Could not locate the bindings file":

```bash
npm install-scripts approve better-sqlite3 && npm rebuild better-sqlite3
```

### A2. Service user and data

```bash
sudo useradd --system --create-home --home-dir /home/surau --shell /sbin/nologin surau
git clone https://github.com/zubaide/solat-wise-data.git ~/solat-wise-data
sudo install -d -o surau -g surau -m 750 /var/lib/solat-wise-display
sudo cp -a ~/solat-wise-display/data/prayer-times ~/solat-wise-display/data/quran /var/lib/solat-wise-display/
sudo cp -r ~/solat-wise-data/uploads /var/lib/solat-wise-display/
sudo cp ~/solat-wise-data/mosque.db /var/lib/solat-wise-display/mosque.db
sudo chown -R surau:surau /var/lib/solat-wise-display
sudo chmod 600 /var/lib/solat-wise-display/mosque.db
```

Cloning the private repo asks for a login: username `zubaide` and a GitHub token with Contents read and write on both repos.

Without a backup, skip the two copies from `~/solat-wise-data`. The first start creates an empty database with no admin account (see A7).

### A3. Session secret

```bash
sudo install -m 600 -o root -g root /dev/null /etc/seritijanni.env
echo "SESSION_SECRET=$(tr -dc 'a-f0-9' </dev/urandom | head -c 64)" | sudo tee /etc/seritijanni.env > /dev/null
sudo mkdir -p /etc/systemd/system/seritijanni.service.d
printf '[Service]\nEnvironmentFile=/etc/seritijanni.env\n' | sudo tee /etc/systemd/system/seritijanni.service.d/secret.conf > /dev/null
```

If this variable is missing, the app silently falls back to a secret stored in the database, so confirm it in Part C.

### A4. App service

```bash
sudo tee /etc/systemd/system/seritijanni.service > /dev/null << 'UNIT'
[Unit]
Description=Surau Seri Tijanni prayer display
After=network-online.target
Wants=network-online.target

[Service]
User=surau
Group=surau
WorkingDirectory=/opt/solat-wise-display
Environment=NODE_ENV=production
Environment=HOST=127.0.0.1
Environment=PORT=8080
Environment=TZ=Asia/Kuala_Lumpur
Environment=DATA_DIR=/var/lib/solat-wise-display
ExecStart=/usr/local/bin/node dist/server/index.mjs
Restart=always
RestartSec=5
UMask=0027
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=strict
ReadWritePaths=/var/lib/solat-wise-display

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload && sudo systemctl enable seritijanni.service
```

The service is started by the deploy step below.

### A5. Build and deploy

Use this for the first install and after every code change. The app runs from the built copy, so a change in `~/solat-wise-display` does nothing until it is deployed.

```bash
cd ~/solat-wise-display && npm run build \
&& sudo mkdir -p /opt/solat-wise-display \
&& sudo rm -rf /opt/solat-wise-display/dist.new \
&& sudo cp -r dist /opt/solat-wise-display/dist.new \
&& sudo chmod -R a+rX /opt/solat-wise-display/dist.new \
&& cd /opt/solat-wise-display \
&& sudo rm -rf dist.old \
&& { [ ! -d dist ] || sudo mv dist dist.old; } \
&& sudo mv dist.new dist \
&& sudo systemctl restart seritijanni.service \
&& sleep 5 && curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8080/
```

It ends with 200. Then reload the TV (see "Reload the TV" below). Avoid deploying near a prayer or iqamah time.

Roll back to the previous build:

```bash
cd /opt/solat-wise-display && sudo mv dist dist.bad && sudo mv dist.old dist && sudo systemctl restart seritijanni.service
```

The build needs `nitro: { preset: "node-server" }` in `vite.config.ts`. Without it the build makes no Node server.

### A6. Admin account tool

```bash
cd ~/solat-wise-display && sudo mkdir -p /opt/solat-wise-display/tools/node_modules \
&& sudo cp scripts/admin-users.mjs /opt/solat-wise-display/tools/ \
&& sudo cp -r node_modules/bcryptjs node_modules/better-sqlite3 node_modules/bindings node_modules/file-uri-to-path /opt/solat-wise-display/tools/node_modules/ \
&& sudo chmod -R a+rX /opt/solat-wise-display/tools
```

Run it again if `scripts/admin-users.mjs` changes.

### A7. Admin accounts

Everyone logs in at `/login` with their own username and password. Accounts are rows of the table `admin_users` in `mosque.db`, so restoring the database brings them back. There is no web page to create accounts and no default password. Passwords are typed at a hidden prompt (10 to 200 characters, typed twice).

```bash
cd /opt/solat-wise-display
sudo -u surau env DATA_DIR=/var/lib/solat-wise-display /usr/local/bin/node tools/admin-users.mjs list
sudo -u surau env DATA_DIR=/var/lib/solat-wise-display /usr/local/bin/node tools/admin-users.mjs add <username> admin
sudo -u surau env DATA_DIR=/var/lib/solat-wise-display /usr/local/bin/node tools/admin-users.mjs add <username> editor
sudo -u surau env DATA_DIR=/var/lib/solat-wise-display /usr/local/bin/node tools/admin-users.mjs passwd <username>
sudo -u surau env DATA_DIR=/var/lib/solat-wise-display /usr/local/bin/node tools/admin-users.mjs role <username> <admin|editor>
sudo -u surau env DATA_DIR=/var/lib/solat-wise-display /usr/local/bin/node tools/admin-users.mjs remove <username>
```

Roles:
- `admin`: everything, including Settings, prayer-time files and the status panel.
- `editor`: Announcements, Slides, Kuliah and Islamic Calendar, plus changing their own password at "My account".

The script refuses to remove or demote the last admin. Removing an account, resetting its password or changing its role logs that person out on their next request. Usernames are 3 to 32 characters: lowercase letters, digits, dot, dash or underscore.

The status panel reports on zihni, not on the Pi. The Restart and Shutdown buttons have not been tested on zihni, so do not use them until they are.

### A8. Tailscale

```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up --hostname=zihni
sudo tailscale serve --bg 8080
tailscale serve status
```

The status must say "tailnet only". Do not use Funnel: the app is not meant to be public. No firewalld port is needed because the app listens on 127.0.0.1 only.

In the Tailscale access policy, `tag:display` may reach only zihni on TCP 443. Do not tag zihni itself.

### A9. Block logins from the Pi

After the Pi has joined the tailnet (B3), run `tailscale ip` on it, then on zihni put both addresses in place of the placeholders:

```bash
printf '[Service]\nEnvironment=KIOSK_IPS=PI_IPV4,PI_IPV6\n' | sudo tee /etc/systemd/system/seritijanni.service.d/kiosk.conf > /dev/null
sudo systemctl daemon-reload && sudo systemctl restart seritijanni.service
```

A reflashed Pi that joins again gets new addresses, so repeat this step.

### A10. Nightly backup

```bash
sudo tee /etc/systemd/system/seritijanni-backup.service > /dev/null << 'UNIT'
[Unit]
Description=Back up Surau Seri Tijanni data to GitHub
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
User=zdev
SupplementaryGroups=surau
WorkingDirectory=/opt/solat-wise-display/dist/server
ExecStartPre=+/usr/sbin/runuser -u surau -- /usr/local/bin/node -e 'const fs=require("fs");const D=require("better-sqlite3");process.umask(0o027);const d="/var/lib/solat-wise-display";fs.mkdirSync(d+"/backup",{recursive:true});fs.rmSync(d+"/backup/mosque.db",{force:true});new D(d+"/mosque.db",{fileMustExist:true}).prepare("VACUUM INTO ?").run(d+"/backup/mosque.db")'
ExecStart=/usr/bin/bash /home/zdev/solat-wise-display/scripts/backup-data.sh

[Install]
WantedBy=multi-user.target
UNIT
sudo tee /etc/systemd/system/seritijanni-backup.timer > /dev/null << 'UNIT'
[Unit]
Description=Nightly data backup

[Timer]
OnCalendar=*-*-* 03:30:00
Persistent=true
RandomizedDelaySec=300

[Install]
WantedBy=timers.target
UNIT
sudo systemctl daemon-reload && sudo systemctl enable --now seritijanni-backup.timer
```

Test it: `sudo systemctl start seritijanni-backup.service`, then `journalctl -u seritijanni-backup.service -n 5 --no-pager` ends with "Backup pushed" or "No changes to back up".

The backup holds the database and uploads. It does not hold prayer-time files, so keep those in the code repo.

## Part B: Raspberry Pi (display only)

The Pi holds no code, database or Node.js.

### B1. System

- Flash Raspberry Pi OS with desktop (Trixie), create user `sst`, hostname `suraust`.
- Desktop autologin: `sudo raspi-config nonint do_boot_behaviour B4`
- SSH: `sudo systemctl enable --now ssh`
- Turn off rpcbind, which nothing here uses: `sudo systemctl disable --now rpcbind.service rpcbind.socket`
- Packages: `sudo apt install -y chromium fonts-noto-color-emoji wtype kanshi curl`
- Keep the case cover off or fit a heatsink. In a closed case the CPU reached about 76 C and throttled.

The emoji font draws the moon icon on the Islamic event slides. `wtype` sends the key press that hides the mouse pointer.

### B2. Stop the desktop panel

```bash
sudo cp /etc/xdg/labwc/autostart /etc/xdg/labwc/autostart.orig
echo "/usr/bin/lxsession-xdg-autostart" | sudo tee /etc/xdg/labwc/autostart
```

### B3. Tailscale

Delete the old `suraust` device in the Tailscale admin console first.

```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up --hostname=suraust --advertise-tags=tag:display
curl -s -o /dev/null -w "%{http_code}\n" https://zihni.tail852be3.ts.net/
```

The last command prints 200. Then do step A9.

### B4. Kiosk

```bash
mkdir -p ~/.config/labwc && cat > ~/.config/labwc/autostart << 'AUTOSTART'
/usr/bin/kanshi &
(until curl -sf -o /dev/null https://zihni.tail852be3.ts.net/api/data/settings; do sleep 2; done; /usr/bin/lwrespawn /usr/bin/chromium --kiosk --noerrdialogs --disable-infobars --no-first-run --disable-session-crashed-bubble --password-store=basic --ozone-platform=wayland --autoplay-policy=no-user-gesture-required https://zihni.tail852be3.ts.net/) &
(until curl -sf -o /dev/null https://zihni.tail852be3.ts.net/api/data/settings; do sleep 2; done; sleep 20; wtype -M ctrl -M alt -k h -m alt -m ctrl) &
AUTOSTART
```

### B5. Hide the mouse pointer

labwc has a `HideCursor` action but no idle-hide setting, so it is bound to Ctrl+Alt+H and the third autostart line presses that key once. A user `rc.xml` replaces the system one completely, so start from a copy:

```bash
cp /etc/xdg/labwc/rc.xml ~/.config/labwc/rc.xml
sed -i 's#</keyboard>#    <keybind key="C-A-h">\n      <action name="HideCursor" />\n    </keybind>\n  </keyboard>#' ~/.config/labwc/rc.xml
grep -c HideCursor ~/.config/labwc/rc.xml
```

The last command prints 1. Reboot.

### Reload the TV

On the Pi, also over SSH:

```bash
XDG_RUNTIME_DIR=/run/user/1000 WAYLAND_DISPLAY=wayland-0 wtype -k F5
```

## Content notes

### Quran text and font

The Quran text is in git at `data/quran/quran-uthmani.txt` (Tanzil, full Uthmani type). This must print 6236:

```bash
grep -c '^[0-9]*|[0-9]*|' /var/lib/solat-wise-display/quran/quran-uthmani.txt
```

Keep the Tanzil notice at the bottom of that file. If you ever replace the file, download the Uthmani type (not "Uthmani Minimal") from tanzil.net/download, in the text format with verse numbers. The TV shows no Tanzil credit; the admin text form keeps the link to tanzil.net.

The font comes back with the uploads as `KFGQPC-Hafs-V30.ttf`. If it is missing, download KFGQPC Uthmanic Script HAFS from fonts.qurancomplex.gov.sa and use it unmodified. A different file name needs the `FONT_URL` line in `src/components/display/QuranFontFace.tsx` edited. The font is kept out of the code repo because of its license.

### Islamic event dates

Managed at `/admin/takwim`, stored in the table `islamic_event_dates`.

- The eight events are one yearly set, from Israk dan Mikraj to Maulidur Rasul.
- The TV shows each event's next date, but only up to the next Maulidur Rasul date.
- The next set starts one calendar month after Maulidur Rasul. During that month no Islamic events show.
- With no upcoming Maulidur Rasul date, no Islamic events show.

Each year, before Maulidur Rasul, add the next set's dates from JAKIM's "Tarikh Penting" list (e-solat.gov.my). Leave Awal Ramadan, Aidilfitri and Aidiladha unconfirmed until the official announcement.

### Kuliah

Managed at `/admin/kuliah`, stored in the table `kuliah`.

- After each slideshow cycle the TV plays the active kuliah dated today or later, then the Islamic event slides.
- A kuliah dated today is hidden once the Isyak black screen has ended.

### Prayer times

The zone is Gombak. `GOMBAK-2027.json` was built from the official Mufti Selangor 2027 timetable and is in the code repo. Copy a new or changed file to the server:

```bash
sudo install -o surau -g surau -m 644 ~/solat-wise-display/data/prayer-times/<ZONE>-<YEAR>.json /var/lib/solat-wise-display/prayer-times/
```

`scripts/fetch-prayer-times.ts <ZONE> <YEAR>` downloads JAKIM zone files such as SGR01 into `data/prayer-times`. Without a file for today's date the display shows made-up fallback times.

## Part C: checks

On zihni:
- `systemctl is-active seritijanni.service` prints active.
- `sudo ss -tln | grep ':8080'` shows `127.0.0.1:8080` only.
- `tailscale serve status` says "tailnet only".
- `sudo cat /proc/$(systemctl show -p MainPID --value seritijanni.service)/environ | tr '\0' '\n' | grep -c '^SESSION_SECRET='` prints 1.
- `curl -s http://127.0.0.1:8080/api/data/display | grep -o '"source":"[a-z]*"'` prints local.
- `systemctl list-timers seritijanni-backup.timer` shows the next run.

On the TV and in a browser:
- After a reboot of the Pi the TV fills with the display without any click.
- About a minute after boot the mouse pointer is not visible.
- Logging in from a phone or PC on Tailscale works; logging in from the Pi is refused.
- Logging in as an editor lands on Announcements, with no Settings entry.
- A text slide with Al-Baqarah 255 shows the Arabic in the Hafs font.

## Gotchas learned

- Every code change needs a build and deploy (A5). Restarting the service alone runs the old build.
- `npm run dev` uses port 8080 too, so it cannot start while the service is running.
- A new admin API route must check the session and return 401 without it. Admin-only routes (`power`, `settings`, `monitor`, `prayer-times`) also call `isFullAdmin()`.
- The session cookie is `Secure`, so use the HTTPS Tailscale address to log in.
- 5 wrong passwords lock that username for 15 minutes, and 10 failures in a minute pause all logins for the rest of that minute. A restart clears both.
- `pkill chromium` on the Pi restarts the kiosk browser. Restart it after installing a font.
- JAKIM writes some months in Malay (Mac, Mei, Ogo, Okt, Dis); `src/server/prayer.server.ts` handles them. JAKIM's API ignores a year in the URL, so use the fetch script.
- The blackout setting accepts 1 to 60 minutes.
- Text slides live in `slideshow_images`; the background of a text slide is its `image_url`.
- `src/server/db.server.ts` runs the migrations when the database opens.
- The yearly Islamic event rule is `getIslamicWindow()` in `src/server/db.server.ts`.
- `getKuliahCutoff()` in `src/lib/kuliah.functions.ts` copies the blackout timing from `IqamahOverlay.tsx`, so change both together.
- The code repo is public, so never commit `.env`, the database, uploads, tokens or device addresses.
- Early commits in the code repo hold copies of `mosque.db`, so any admin password or session secret from before November 2026 counts as public. Both were replaced.
- Update packages by name (`npm update vite`). `npm audit fix` stops with ERESOLVE, and `--force` would install a mismatched set.
- `docs/PI_SETUP.md` is from the old setup and is out of date.
