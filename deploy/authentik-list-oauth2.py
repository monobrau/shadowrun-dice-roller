from authentik.providers.oauth2.models import OAuth2Provider
from authentik.core.models import Application

for p in OAuth2Provider.objects.all():
    apps = Application.objects.filter(provider=p)
    slugs = ",".join(a.slug for a in apps)
    print(f"{p.name}\t{slugs}\t{p.client_id}\t{p.client_type}\t{p.redirect_uris}")
