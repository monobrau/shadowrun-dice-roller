from django.db import connection
from authentik.tenants.models import Tenant

print("schema", connection.schema_name)
for t in Tenant.objects.all():
    print("tenant", t.schema_name, t.name, t.domain)

from authentik.providers.oauth2.models import OAuth2Provider
from authentik.core.models import Application
print("oauth2", OAuth2Provider.objects.count(), "apps", Application.objects.count())
