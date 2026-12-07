from django.contrib.auth.models import AbstractUser
from django.db import models

from apps.accounts.service.user import CustomUserManager


class UserType(models.TextChoices):
    ADMIN = "admin", "Admin"
    USER = "user", "User"


class CustomUser(AbstractUser):
    username = None
    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=100, blank=True)
    address = models.TextField(blank=True)
    user_profile = models.ImageField(
        upload_to="user_profile/",
        blank=True,
        null=True,
    )
    user_type = models.CharField(
        max_length=100,
        choices=UserType.choices,
        default=UserType.USER,
    )
    created_by = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
        related_name="users_created",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: list[str] = []
    objects = CustomUserManager()

    def __str__(self) -> str:
        return self.email
