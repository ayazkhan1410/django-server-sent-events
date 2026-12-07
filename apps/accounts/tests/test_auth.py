from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import CustomUser, UserType


class AuthFlowTests(TestCase):
    def setUp(self):
        # enforce_csrf_checks: prove the frontend's CSRF handling is enough.
        self.client = APIClient(enforce_csrf_checks=True)

    def csrf(self):
        self.client.get("/api/accounts/me/")
        return {"HTTP_X_CSRFTOKEN": self.client.cookies["csrftoken"].value}

    def test_signup_signs_in_as_admin_then_signout(self):
        res = self.client.post(
            "/api/accounts/signup/",
            {"email": "New@Lab.dev", "password": "a-long-pass-123"},
            format="json",
        )
        self.assertEqual(res.status_code, 201)
        user = CustomUser.objects.get(email="New@lab.dev")
        self.assertEqual(user.user_type, UserType.ADMIN)
        self.assertNotIn("password", res.data)

        self.assertEqual(self.client.get("/api/accounts/me/").status_code, 200)
        self.assertEqual(
            self.client.post("/api/accounts/signout/", **self.csrf()).status_code,
            204,
        )
        self.assertEqual(self.client.get("/api/accounts/me/").status_code, 401)

    def test_signout_without_csrf_is_refused(self):
        CustomUser.objects.create_user(email="a@lab.dev", password="a-long-pass-123")
        self.client.post(
            "/api/accounts/signin/",
            {"email": "a@lab.dev", "password": "a-long-pass-123"},
            format="json",
        )
        self.assertEqual(self.client.post("/api/accounts/signout/").status_code, 403)

    def test_signup_rejects_duplicate_and_weak_password(self):
        CustomUser.objects.create_user(email="a@lab.dev", password="a-long-pass-123")
        res = self.client.post(
            "/api/accounts/signup/",
            {"email": "A@lab.dev", "password": "123"},
            format="json",
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn("email", res.data)
        res = self.client.post(
            "/api/accounts/signup/",
            {"email": "b@lab.dev", "password": "123"},
            format="json",
        )
        self.assertIn("password", res.data)

    def test_signin_wrong_password(self):
        CustomUser.objects.create_user(email="a@lab.dev", password="a-long-pass-123")
        res = self.client.post(
            "/api/accounts/signin/",
            {"email": "a@lab.dev", "password": "nope-nope-nope"},
            format="json",
        )
        self.assertEqual(res.status_code, 400)
        self.assertEqual(self.client.get("/api/accounts/me/").status_code, 401)
