from rest_framework import serializers

from apps.accounts.models import CustomUser


class CustomUserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(
        write_only=True,
        min_length=8,
        required=False,
    )

    class Meta:
        model = CustomUser
        fields = (
            "id",
            "email",
            "password",
            "phone",
            "address",
            "user_profile",
            "user_type",
            "is_active",
            "is_staff",
            "created_by",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "created_by",
            "created_at",
            "updated_at",
        )

    def validate(self, attrs: dict) -> dict:
        if self.instance is None and not attrs.get("password"):
            raise serializers.ValidationError(
                {"password": "This field is required."},
            )
        return attrs
