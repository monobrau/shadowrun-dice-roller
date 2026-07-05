"""Create shadowrun OAuth2 provider in Authentik (run via ak shell on ununraid)."""
from authentik.providers.oauth2.models import OAuth2Provider, ClientTypes
from authentik.core.models import Application, PropertyMapping
from authentik.flows.models import Flow
from authentik.policies.models import PolicyBinding
from authentik.policies.expression.models import ExpressionPolicy

SLUG = "shadowrun"
NAME = "Shadowrun Dice Roller"
REDIRECT = "https://shadowrun.knospe.org/oauth2/callback"

existing = Application.objects.filter(slug=SLUG).first()
if existing:
    p = existing.provider
    print(f"EXISTS slug={SLUG} client_id={p.client_id}")
    print(f"SECRET={p.client_secret}")
    raise SystemExit(0)

# Copy auth flow from blingus
blingus_app = Application.objects.filter(slug="blingus").first()
if not blingus_app:
    raise SystemExit("blingus app not found — create provider manually")

blingus = blingus_app.provider
auth_flow = blingus.authorization_flow
invalidation_flow = blingus.invalidation_flow
signing_key = blingus.signing_key

provider = OAuth2Provider.objects.create(
    name=NAME,
    authorization_flow=auth_flow,
    invalidation_flow=invalidation_flow,
    signing_key=signing_key,
    client_type=ClientTypes.CONFIDENTIAL,
    redirect_uris=REDIRECT,
    sub_mode="user_username",
)

# Copy scope mappings from blingus if any
for mapping in blingus.property_mappings.all():
    provider.property_mappings.add(mapping)

app = Application.objects.create(
    name=NAME,
    slug=SLUG,
    provider=provider,
    meta_launch_url="https://shadowrun.knospe.org",
)

# Copy policy bindings from blingus
for binding in PolicyBinding.objects.filter(target=blingus_app):
    PolicyBinding.objects.create(
        target=app,
        policy=binding.policy,
        order=binding.order,
        enabled=binding.enabled,
    )

print(f"CREATED slug={SLUG} client_id={provider.client_id}")
print(f"SECRET={provider.client_secret}")
