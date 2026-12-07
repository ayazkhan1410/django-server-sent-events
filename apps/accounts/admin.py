from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import CustomUser


@admin.register(CustomUser)
class CustomUserAdmin(UserAdmin):
    ordering = ("-id",)
    list_display = (
        "id",
        "email",
        "phone",
        "user_type",
        "is_staff",
        "is_active",
        "created_by",
        "created_at",
        "updated_at",
    )
    search_fields = ("email", "phone", "address")
    list_filter = (
        "user_type",
        "is_staff",
        "is_active",
        "is_superuser",
    )
    readonly_fields = (
        "id",
        "created_at",
        "updated_at",
        "last_login",
        "date_joined",
    )
    autocomplete_fields = ("created_by",)

    fieldsets = (
        (None, {"fields": ("id", "email", "password")}),
        (
            "Personal info",
            {
                "fields": (
                    "first_name",
                    "last_name",
                    "phone",
                    "address",
                    "user_profile",
                    "user_type",
                ),
            },
        ),
        (
            "Permissions",
            {
                "fields": (
                    "is_active",
                    "is_staff",
                    "is_superuser",
                    "groups",
                    "user_permissions",
                ),
            },
        ),
        (
            "Important dates",
            {
                "fields": (
                    "last_login",
                    "date_joined",
                    "created_at",
                    "updated_at",
                ),
            },
        ),
        ("Meta", {"fields": ("created_by",)}),
    )
    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": (
                    "email",
                    "password1",
                    "password2",
                    "user_type",
                    "phone",
                    "address",
                    "is_staff",
                    "is_active",
                ),
            },
        ),
    )
