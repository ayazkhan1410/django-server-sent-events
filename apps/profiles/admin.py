from django.contrib import admin

from apps.profiles.models import Profile, ProfileSchedule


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


@admin.register(ProfileSchedule)
class ProfileScheduleAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "profile",
        "start_time",
        "end_time",
        "status",
        "created_at",
        "updated_at",
    )
    list_filter = ("status", "start_time", "end_time")
    search_fields = ("profile__owner__email", "profile__profile_url")
    readonly_fields = ("id", "created_at", "updated_at")
    autocomplete_fields = ("profile",)
    fieldsets = (
        (
            None,
            {
                "fields": (
                    "id",
                    "profile",
                    "start_time",
                    "end_time",
                    "status",
                ),
            },
        ),
        (
            "Timestamps",
            {"fields": ("created_at", "updated_at")},
        ),
    )
