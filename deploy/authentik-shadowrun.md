# Authentik for shadowrun.knospe.org

webhost uses **oauth2-proxy** (same pattern as `blingus.knospe.org`), not an Authentik outpost in nginx.

Production Authentik: `https://auth.knospe.org` (Proxmox LXC 120 on node-b).

## Option A — Add redirect to blingus provider (current setup)

Already configured on webhost. **No separate Shadowrun application is required.**

1. Admin UI → **Applications** → **Providers** → **blingus** (OAuth2/OpenID)
2. **Redirect URIs** → add:
   `https://shadowrun.knospe.org/oauth2/callback`
3. Save
4. **Applications** → **Applications** → **blingus** → **Policy / Group / User bindings** — must have at least one allow policy (same as before shadowrun existed)

oauth2-proxy settings on webhost (`/etc/oauth2-proxy/oauth2-proxy-shadowrun.cfg`):

| Setting | Value |
|---------|--------|
| `oidc_issuer_url` | `https://auth.knospe.org/application/o/blingus/` |
| `redirect_url` | `https://shadowrun.knospe.org/oauth2/callback` |
| `client_id` / `client_secret` | Same as blingus oauth2-proxy (`/etc/oauth2-proxy/oauth2-proxy.cfg`) |
| `http_address` | `127.0.0.1:4181` |
| `cookie_name` | `_oauth2_proxy_shadowrun` |

## Option B — Dedicated shadowrun provider (cleaner long-term)

1. **Applications** → **Create with Provider**
2. **Name:** Shadowrun Dice Roller
3. **Provider type:** OAuth2/OpenID Provider
4. **Slug:** `shadowrun` (issuer → `https://auth.knospe.org/application/o/shadowrun/`)

| Setting | Value |
|---------|--------|
| Client type | Confidential |
| Redirect URIs | `https://shadowrun.knospe.org/oauth2/callback` |
| Scopes | `openid`, `profile`, `email` |

5. Policy: allow same user/group as blingus
6. Copy **Client ID** and **Client secret** into `/etc/oauth2-proxy/oauth2-proxy-shadowrun.cfg`
7. Set `oidc_issuer_url = "https://auth.knospe.org/application/o/shadowrun/"`
8. `sudo systemctl restart oauth2-proxy-shadowrun`

Sanity check:

```text
https://auth.knospe.org/application/o/shadowrun/.well-known/openid-configuration
```

## Fix: “Permission denied — Policy binding 'None' returned result 'False'”

You signed in as `cknospe`, but Authentik found **no allow policy** on the app tied to this OAuth login.

**If you only added a redirect URI to blingus (no separate Shadowrun app):**

1. **Applications** → **Applications** → **blingus**
2. Tab **Policy / Group / User bindings**
3. If empty, **Bind existing policy** → allow your user/group (same as your other homelab apps)
4. Also verify **Providers** → **blingus** → redirect URI  
   `https://shadowrun.knospe.org/oauth2/callback` is listed

Does **https://blingus.knospe.org** work with the same account? If yes, the redirect URI on the blingus provider is the likely typo; if both fail, the blingus application needs a policy binding.

## Verify

```bash
curl -I -H 'Host: shadowrun.knospe.org' http://127.0.0.1:80/
# 302 to Authentik sign-in

curl -I https://shadowrun.knospe.org/
# same after DNS propagates
```

After login in a browser, the dice roller should load with no console errors on ES module imports.
