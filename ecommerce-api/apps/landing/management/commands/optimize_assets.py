from django.core.management.base import BaseCommand

from apps.landing.models import LandingAsset


class Command(BaseCommand):
    help = "Convierte a WebP (con versión pequeña) las imágenes de la página de inicio que ya estaban subidas."

    def handle(self, *args, **opts):
        done = 0
        for asset in LandingAsset.objects.filter(kind="image", file_small=""):
            before = asset.size
            try:
                asset.optimize()
            except Exception as exc:  # archivo faltante o dañado: se salta y se avisa
                self.stderr.write(f"#{asset.pk}: {exc}")
                continue
            done += 1
            self.stdout.write(f"#{asset.pk}: {before // 1024} KB → {asset.size // 1024} KB")
        self.stdout.write(self.style.SUCCESS(f"{done} imagen(es) optimizada(s)."))
