"""Fix Shadowrun Authentik app: copy policy bindings from blingus application."""
from authentik.core.models import Application
from authentik.policies.models import PolicyBinding

SHADOWRUN_SLUGS = ("shadowrun", "shadowrun-dice-roller", "shadowrun_dice_roller")
SOURCE_SLUG = "blingus"

source = Application.objects.filter(slug=SOURCE_SLUG).first()
if not source:
    raise SystemExit(f"Source app '{SOURCE_SLUG}' not found")

target = None
for slug in SHADOWRUN_SLUGS:
    target = Application.objects.filter(slug=slug).first()
    if target:
        print(f"Target app: {slug} ({target.name})")
        break

if not target:
    apps = list(Application.objects.all().order_by("slug"))
    print("No shadowrun app found. Applications:")
    for a in apps:
        print(f"  {a.slug}\t{a.name}")
    raise SystemExit(1)

existing = PolicyBinding.objects.filter(target=target).count()
print(f"Existing bindings on target: {existing}")

if existing > 0:
    print("Target already has policy bindings — inspect in admin UI if access still fails.")
    raise SystemExit(0)

copied = 0
for binding in PolicyBinding.objects.filter(target=source).order_by("order"):
    PolicyBinding.objects.create(
        target=target,
        policy=binding.policy,
        group=binding.group,
        user=binding.user,
        order=binding.order,
        enabled=binding.enabled,
        negate=binding.negate,
        timeout=binding.timeout,
        failure_result=binding.failure_result,
    )
    copied += 1
    label = binding.policy.name if binding.policy else (binding.group.name if binding.group else binding.user.username)
    print(f"Copied binding: {label}")

print(f"Done — copied {copied} binding(s) from {SOURCE_SLUG} to {target.slug}")
