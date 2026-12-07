from django.contrib import admin

from .models import Profile


@admin.register(Profile)
class ProfileAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "owner",
        "profile_url",
        "created_by",
        "created_at",
        "updated_at",
    )
    list_filter = ("created_at", "updated_at")
    search_fields = ("owner__email", "profile_url")
    readonly_fields = ("id", "created_at", "updated_at")
    autocomplete_fields = ("owner", "created_by")

    fieldsets = (
        (None, {"fields": ("id", "owner", "profile_url")}),
        ("Meta", {"fields": ("created_by",)}),
        (
            "Timestamps",
            {"fields": ("created_at", "updated_at")},
        ),
    )
