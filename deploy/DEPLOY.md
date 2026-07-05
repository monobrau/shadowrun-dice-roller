# Deploy: shadowrun.knospe.org

Static Shadowrun 6E dice roller on **webhost**, behind **Cloudflare Tunnel** and **Authentik** (oauth2-proxy pattern — same as `blingus.knospe.org`).

| Item | Value |
|------|-------|
| Public URL | `https://shadowrun.knospe.org` |
| Host | webhost — `192.0.2.100` (`ssh lan-30-100`) |
| App path | `/var/www/shadowrun-dice-roller` |
| nginx backend | `127.0.0.1:8081` |
| oauth2-proxy | `127.0.0.1:4181` → `/etc/oauth2-proxy/oauth2-proxy-shadowrun.cfg` |
| Public ingress | webhost **cloudflared** tunnel `2b306e1d-699d-41c5-8d08-4cd52c2f5960` → `http://localhost:80` |
| Authentik | Production IdP at `auth.knospe.org` (LXC 120 on Proxmox node-b) |

## Architecture

```text
Internet → CF tunnel (webhost) → nginx :80 (shadowrun.knospe.org)
         → oauth2-proxy :4181 → Authentik OIDC
         → nginx :8081 → /var/www/shadowrun-dice-roller
```

Config templates in this folder:

| File | Purpose |
|------|---------|
| `nginx-shadowrun-webhost.conf` | nginx backend + oauth2 frontend |
| `oauth2-proxy-shadowrun.cfg.example` | oauth2-proxy settings |
| `oauth2-proxy-shadowrun.service` | systemd unit |
| `authentik-shadowrun.md` | Authentik provider setup |
| `update.sh` | rsync/git pull helper |

## 1. Deploy app files

From your workstation (repo checkout):

```bash
tar -cf - --exclude=.git app rules tests deploy index.html styles.css package.json README.md \
  | ssh lan-30-100 "tar -xf - -C /var/www/shadowrun-dice-roller"
```

Or on webhost after clone:

```bash
cd /var/www/shadowrun-dice-roller && git pull origin main
```

Verify static backend:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -H 'Host: shadowrun.knospe.org' http://127.0.0.1:8081/
# expect 200
```

## 2. nginx

```bash
sudo cp /var/www/shadowrun-dice-roller/deploy/nginx-shadowrun-webhost.conf \
  /etc/nginx/sites-available/shadowrun
sudo ln -sf /etc/nginx/sites-available/shadowrun /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

## 3. oauth2-proxy

```bash
sudo cp /var/www/shadowrun-dice-roller/deploy/oauth2-proxy-shadowrun.cfg.example \
  /etc/oauth2-proxy/oauth2-proxy-shadowrun.cfg
# Edit: client_id, client_secret, cookie_secret (see authentik-shadowrun.md)
sudo cp /var/www/shadowrun-dice-roller/deploy/oauth2-proxy-shadowrun.service \
  /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now oauth2-proxy-shadowrun
```

Generate `cookie_secret` on webhost:

```bash
python3 -c "import os,base64; print(base64.urlsafe_b64encode(os.urandom(32)).decode())"
```

## 4. Cloudflare Tunnel (webhost)

DNS route (once):

```bash
cloudflared tunnel route dns 2b306e1d-699d-41c5-8d08-4cd52c2f5960 shadowrun.knospe.org
```

`/etc/cloudflared/config.yml` ingress (before the 404 catch-all):

```yaml
  - hostname: shadowrun.knospe.org
    service: http://localhost:80
```

```bash
sudo systemctl restart cloudflared
```

## 5. Authentik (required — one-time)

**Current deployment** reuses the `blingus` OAuth2/OpenID provider (`oidc_issuer_url = …/application/o/blingus/`).

In Authentik admin (`https://auth.knospe.org/if/admin/`):

1. **Applications** → open the **blingus** provider (OAuth2/OpenID)
2. **Redirect URIs** → add exactly:
   `https://shadowrun.knospe.org/oauth2/callback`
3. Save

Alternatively, create a dedicated provider — see [`authentik-shadowrun.md`](authentik-shadowrun.md).

Without this redirect URI, login fails at Authentik with a redirect mismatch.

## 6. Verify

```bash
# Local (webhost)
curl -I -H 'Host: shadowrun.knospe.org' http://127.0.0.1:80/
# expect 302 → auth.knospe.org

# Public
curl -I https://shadowrun.knospe.org/
# expect 302 → Authentik, then 200 after browser login
```

In browser: open `https://shadowrun.knospe.org`, sign in, roll once, confirm localStorage persists.

## Notes

- **No backend:** character data stays in each browser's localStorage. Use Export Character for backup.
- **Players:** each person needs an Authentik account (or a shared group policy).
- **Do not** add CF Access in front (SearXNG is the exception; other knospe.org apps use Authentik only).
- **LAN DNS (`DC-05`):** If `ping shadowrun.knospe.org` fails on domain-joined PCs but `nslookup shadowrun.knospe.org 8.8.8.8` works, the domain controller likely cached **NXDOMAIN** from before the Cloudflare record existed. On **DC-05** (admin PowerShell): `Clear-DnsServerCache -Force` (or DNS Manager → server → Clear Cache). OPNsense (`192.0.2.10`) already resolves the name correctly.
