from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase

from apps.users.models import User
from apps.users.roles import Role

from .models import ConfiguracionTienda


class SetupStoreTests(TestCase):
    def run_cmd(self, **kw):
        call_command("setup_store", verbosity=0, **kw)

    def test_sets_name_and_creates_admin(self):
        self.run_cmd(name="Tienda Demo", admin_email="Dueño@Example.com", admin_password="Secreta-123")
        self.assertEqual(ConfiguracionTienda.load().name, "Tienda Demo")
        user = User.objects.get(email="dueño@example.com")
        self.assertTrue(user.check_password("Secreta-123"))
        self.assertTrue(user.groups.filter(name=Role.ADMIN).exists())

    def test_existing_user_needs_reset_flag(self):
        self.run_cmd(admin_email="a@example.com", admin_password="uno-12345")
        with self.assertRaises(CommandError):
            self.run_cmd(admin_email="a@example.com", admin_password="dos-12345")
        self.run_cmd(admin_email="a@example.com", admin_password="dos-12345", reset_password=True)
        self.assertTrue(User.objects.get(email="a@example.com").check_password("dos-12345"))

    def test_password_required(self):
        with self.assertRaises(CommandError):
            self.run_cmd(admin_email="b@example.com")
