from rest_framework import serializers

from apps.profiles.models import Profile


class ProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = Profile
        fields = (
            "id",
            "owner",
            "profile_url",
            "created_by",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "owner",  # set by the view to the user's admin
            "created_by",
            "created_at",
            "updated_at",
        )
