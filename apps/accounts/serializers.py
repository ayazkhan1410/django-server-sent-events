from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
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
            # Team members are always plain users: no self-promotion to
            # admin (own channel) or staff (Django admin site).
            "user_type",
            "is_staff",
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


class SignUpSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)

    def validate_email(self, value: str) -> str:
        value = CustomUser.objects.normalize_email(value)
        if CustomUser.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("That email is already registered.")
        return value

    def validate(self, attrs: dict) -> dict:
        # Run Django's AUTH_PASSWORD_VALIDATORS against the would-be user.
        try:
            validate_password(attrs["password"], CustomUser(email=attrs["email"]))
        except DjangoValidationError as e:
            raise serializers.ValidationError({"password": list(e.messages)})
        return attrs


class SignInSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)
