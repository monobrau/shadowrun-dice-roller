from authentik.core.models import Application

for a in Application.objects.all().order_by("slug"):
    p = a.provider
    if p is None:
        print(f"{a.slug}\t{a.name}\tNO_PROVIDER")
        continue
    print(f"{a.slug}\t{a.name}\t{type(p).__name__}\t{getattr(p, 'client_id', '')}")
