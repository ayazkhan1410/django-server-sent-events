from apps.accounts.models import UserType

BROADCAST = "broadcast"


def user_channel(user_id: int) -> str:
    return f"user-{user_id}"


def get_admin_id(user):
    user_type = user.user_type
    print("USER TYPE GET ADMIN ID =====", user_type)
    if user.user_type == UserType.ADMIN:
        return user.id

    if user.created_by_id:
        return user.created_by_id

    raise ValueError("Admin relationship not found")


def get_admin_user(user):
    user_type = user.user_type
    print("USER TYPE GET ADMIN USER ======", user_type)

    if user.user_type == UserType.ADMIN:
        return user

    return user.created_by


def get_admin_channel(user):
    return f"admin-{get_admin_id(user)}"
