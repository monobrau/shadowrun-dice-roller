from authentik.providers.oauth2.models import OAuth2Provider
from authentik.core.models import Application

for a in Application.objects.all().order_by("slug"):
    p = a.provider
    kind = type(p).__name__ if p else "none"
    cid = getattr(p, "client_id", "")
    print(f"{a.slug}\t{a.name}\t{kind}\t{cid}")
