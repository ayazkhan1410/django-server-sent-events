from django.db import models


class Profile(models.Model):
    owner = models.OneToOneField(
        "accounts.CustomUser",
        on_delete=models.CASCADE,
        related_name="profile",
    )
    profile_url = models.URLField(max_length=2048, blank=True, null=True)
    created_by = models.ForeignKey(
        "accounts.CustomUser",
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
        related_name="profiles_created",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return self.owner.email
