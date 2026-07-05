from authentik.providers.oauth2.models import OAuth2Provider
from authentik.core.models import Application

TARGET = "j8Fx2Osy4o3YRgo8NxoZDs97fkB4UYvALo3OqjgO"
print("oauth2 count", OAuth2Provider.objects.count())
print("app count", Application.objects.count())

p = OAuth2Provider.objects.filter(client_id=TARGET).first()
if p:
    print("found provider", p.name, p.client_id)
    for a in Application.objects.filter(provider=p):
        print(" app slug", a.slug)
else:
    for p in OAuth2Provider.objects.all()[:20]:
        print("provider", p.pk, p.name, p.client_id[:12])
