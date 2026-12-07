from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import CustomUser, UserType
from apps.profiles.models import Profile


class TeamScopeTests(TestCase):
    def setUp(self):
        mk = CustomUser.objects.create_user
        self.admin = mk("a@lab.dev", "pass-pass-1", user_type=UserType.ADMIN)
        self.member = mk("m@lab.dev", "pass-pass-1", created_by=self.admin)
        self.other = mk("o@lab.dev", "pass-pass-1", user_type=UserType.ADMIN)
        self.mine = Profile.objects.create(owner=self.admin, profile_url="https://x.com/a")
        self.theirs = Profile.objects.create(owner=self.other, profile_url="https://x.com/o")
        self.c = APIClient()

    def as_(self, user):
        self.c.force_authenticate(user)
        return self.c

    def test_member_sees_and_edits_only_team_profiles(self):
        c = self.as_(self.member)
        ids = [p["id"] for p in c.get("/api/profiles/").data]
        self.assertEqual(ids, [self.mine.id])
        self.assertEqual(c.get(f"/api/profiles/{self.theirs.id}/").status_code, 404)
        self.assertEqual(c.delete(f"/api/profiles/{self.theirs.id}/").status_code, 404)
        res = c.patch(f"/api/profiles/{self.mine.id}/", {"profile_url": "https://x.com/b"})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(c.delete(f"/api/profiles/{self.mine.id}/").status_code, 204)

    def test_profiles_from_member_belong_to_admin(self):
        res = self.as_(self.member).post("/api/profiles/", {"profile_url": "https://x.com/n"})
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data["owner"], self.admin.id)
        self.assertEqual(res.data["created_by"], self.member.id)

    def test_team_users_scope_and_admin_only_writes(self):
        emails = {u["email"] for u in self.as_(self.member).get("/api/accounts/users/").data}
        self.assertEqual(emails, {"a@lab.dev", "m@lab.dev"})
        # A member can't add, edit or remove team members, or promote themselves.
        self.assertEqual(self.c.post("/api/accounts/users/", {"email": "x@lab.dev", "password": "pass-pass-1"}).status_code, 403)
        self.assertEqual(self.c.patch(f"/api/accounts/users/{self.member.id}/", {"user_type": "admin"}).status_code, 403)

        c = self.as_(self.admin)
        self.assertEqual(c.get(f"/api/accounts/users/{self.other.id}/").status_code, 404)
        res = c.post("/api/accounts/users/", {"email": "n@lab.dev", "password": "pass-pass-1", "user_type": "admin", "is_staff": True})
        self.assertEqual(res.status_code, 201)
        self.assertEqual((res.data["user_type"], res.data["is_staff"], res.data["created_by"]), ("user", False, self.admin.id))
        self.assertEqual(c.delete(f"/api/accounts/users/{self.member.id}/").status_code, 204)
