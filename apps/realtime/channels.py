from apps.accounts.models import UserType


def get_admin_id(user):
    if user.user_type == UserType.ADMIN:
        return user.id

    if user.created_by_id:
        return user.created_by_id

    raise ValueError("Admin relationship not found")


def get_admin_user(user):
    if user.user_type == UserType.ADMIN:
        return user

    return user.created_by


def get_admin_channel(user):
    return f"admin-{get_admin_id(user)}"
