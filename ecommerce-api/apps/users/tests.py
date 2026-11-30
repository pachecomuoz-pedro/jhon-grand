from allauth.account.signals import user_signed_up
from django.contrib.auth.models import Group
from django.core.management import call_command
from django.db import IntegrityError, transaction
from django.test import TestCase, skipUnlessDBFeature

from .models import Address, CourierProfile, CustomerProfile, User
from .roles import ALL_ROLES, Role
from .services import (
    create_courier,
    create_staff_member,
    ensure_customer,
    register_customer,
)


def make_address(customer, **overrides):
    data = dict(
        customer=customer,
        label="Casa",
        recipient_name="Ana Pérez",
        phone="5512345678",
        street="Av. Reforma",
        exterior_number="100",
        neighborhood="Juárez",
        city="Ciudad de México",
        state="CDMX",
        postal_code="06600",
    )
    data.update(overrides)
    return Address.objects.create(**data)


class UserModelTests(TestCase):
    def test_create_user_normalizes_email_and_hashes_password(self):
        user = User.objects.create_user("  Ana@Example.COM ", "Secreta-123")
        self.assertEqual(user.email, "ana@example.com")
        self.assertTrue(user.check_password("Secreta-123"))
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)
        self.assertTrue(user.is_active)

    def test_user_without_password_has_unusable_password(self):
        # Caso de quien entra con Google.
        user = User.objects.create_user("google@example.com")
        self.assertFalse(user.has_usable_password())

    def test_email_is_required(self):
        with self.assertRaises(ValueError):
            User.objects.create_user("", "x")

    def test_email_is_unique_ignoring_case(self):
        User.objects.create_user("dup@example.com", "x")
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                User.objects.create_user("DUP@example.com", "x")

    def test_create_superuser(self):
        admin = User.objects.create_superuser("root@example.com", "Secreta-123")
        self.assertTrue(admin.is_staff)
        self.assertTrue(admin.is_superuser)

    def test_superuser_requires_password(self):
        with self.assertRaises(ValueError):
            User.objects.create_superuser("root@example.com", None)

    def test_full_name(self):
        user = User.objects.create_user("a@example.com", "x", first_name="Ana", last_name="Pérez")
        self.assertEqual(user.full_name, "Ana Pérez")
        self.assertEqual(User.objects.create_user("b@example.com", "x").get_full_name(), "b@example.com")


class RolesTests(TestCase):
    def test_create_roles_creates_all_groups_and_is_idempotent(self):
        call_command("create_roles", verbosity=0)
        call_command("create_roles", verbosity=0)
        self.assertEqual(Group.objects.filter(name__in=ALL_ROLES).count(), len(ALL_ROLES))

    def test_role_permissions(self):
        call_command("create_roles", verbosity=0)
        admin = Group.objects.get(name=Role.ADMIN)
        orders = Group.objects.get(name=Role.ORDER_MANAGER)
        customer = Group.objects.get(name=Role.CUSTOMER)

        admin_codes = set(admin.permissions.values_list("codename", flat=True))
        self.assertIn("change_user", admin_codes)
        self.assertIn("add_courierprofile", admin_codes)
        self.assertNotIn("delete_user", admin_codes)

        orders_codes = set(orders.permissions.values_list("codename", flat=True))
        self.assertIn("view_address", orders_codes)
        self.assertNotIn("change_address", orders_codes)

        self.assertEqual(customer.permissions.count(), 0)

    def test_has_role(self):
        user = create_staff_member(
            email="staff@example.com", password="x", role=Role.CATALOG_MANAGER
        )
        self.assertTrue(user.has_role(Role.CATALOG_MANAGER))
        self.assertFalse(user.has_role(Role.ADMIN))
        self.assertEqual(user.role_names, [Role.CATALOG_MANAGER])


class ServicesTests(TestCase):
    def test_register_customer_creates_role_and_profile(self):
        user = register_customer(email="cliente@example.com", password="x")
        self.assertTrue(user.has_role(Role.CUSTOMER))
        self.assertTrue(CustomerProfile.objects.filter(user=user).exists())

    def test_ensure_customer_is_idempotent(self):
        user = User.objects.create_user("c@example.com", "x")
        ensure_customer(user)
        ensure_customer(user)
        self.assertEqual(CustomerProfile.objects.filter(user=user).count(), 1)
        self.assertEqual(user.groups.filter(name=Role.CUSTOMER).count(), 1)

    def test_create_staff_member_rejects_non_staff_roles(self):
        with self.assertRaises(ValueError):
            create_staff_member(email="x@example.com", password="x", role=Role.CUSTOMER)
        self.assertFalse(User.objects.filter(email="x@example.com").exists())

    def test_staff_member_does_not_get_django_admin_access(self):
        user = create_staff_member(email="s@example.com", password="x", role=Role.ADMIN)
        self.assertFalse(user.is_staff)

    def test_create_courier(self):
        user = create_courier(
            email="repartidor@example.com",
            password="x",
            first_name="Luis",
            phone="5598765432",
            vehicle_type=CourierProfile.VehicleType.BICYCLE,
            zone="Centro",
        )
        self.assertTrue(user.has_role(Role.COURIER))
        self.assertEqual(user.first_name, "Luis")
        self.assertEqual(user.courier_profile.vehicle_type, "bicycle")
        self.assertEqual(user.courier_profile.status, CourierProfile.Status.OFFLINE)

    def test_one_person_can_be_customer_and_staff(self):
        user = create_staff_member(email="doble@example.com", password="x", role=Role.ORDER_MANAGER)
        ensure_customer(user)
        self.assertEqual(
            set(user.role_names), {Role.ORDER_MANAGER, Role.CUSTOMER}
        )


class SignupSignalTests(TestCase):
    def test_signup_makes_user_a_customer(self):
        # Se dispara la misma señal que allauth envía al registrarse con correo o Google.
        user = User.objects.create_user("nuevo@example.com")
        user_signed_up.send(sender=User, request=None, user=user)
        self.assertTrue(user.has_role(Role.CUSTOMER))
        self.assertTrue(CustomerProfile.objects.filter(user=user).exists())


class AddressTests(TestCase):
    def setUp(self):
        self.user = register_customer(email="dir@example.com", password="x")
        self.profile = self.user.customer_profile

    def test_first_address_becomes_default(self):
        address = make_address(self.profile)
        self.assertTrue(address.is_default)

    def test_setting_new_default_unsets_previous(self):
        first = make_address(self.profile, label="Casa")
        second = make_address(self.profile, label="Trabajo", is_default=True)
        first.refresh_from_db()
        second.refresh_from_db()
        self.assertFalse(first.is_default)
        self.assertTrue(second.is_default)

    def test_second_address_is_not_default_by_default(self):
        first = make_address(self.profile)
        second = make_address(self.profile, label="Trabajo")
        first.refresh_from_db()
        self.assertTrue(first.is_default)
        self.assertFalse(second.is_default)

    def test_inactive_address_is_never_default(self):
        address = make_address(self.profile, is_active=False)
        self.assertFalse(address.is_default)

    # MariaDB/MySQL no tienen índices únicos parciales: ahí la regla la garantiza Address.save().
    @skipUnlessDBFeature("supports_partial_indexes")
    def test_database_blocks_two_default_addresses(self):
        make_address(self.profile)
        other = make_address(self.profile, label="Trabajo")
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                # Se salta Address.save() a propósito: la restricción debe vivir en la BD.
                Address.objects.filter(pk=other.pk).update(is_default=True)

    def test_each_customer_has_their_own_default(self):
        other_user = register_customer(email="otro@example.com", password="x")
        a = make_address(self.profile)
        b = make_address(other_user.customer_profile)
        self.assertTrue(a.is_default)
        self.assertTrue(b.is_default)
