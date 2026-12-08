from django_eventstream.channelmanager import DefaultChannelManager

from apps.accounts.models import UserType


class TeamChannelManager(DefaultChannelManager):
    """Team channels: Admin 101 and the users they created share admin-101."""

    @staticmethod
    def get_admin_user(user):
        # Admins own their team; a user belongs to the admin who created them.
        if user.user_type == UserType.ADMIN:
            return user
        return user.created_by

    @staticmethod
    def get_admin_channel(user):
        # "admin-101" for Admin 101 and their users, None if no admin.
        admin = TeamChannelManager.get_admin_user(user)
        return f"admin-{admin.id}" if admin else None

    # The two methods below are called by django-eventstream itself.

    def get_channels_for_request(self, request, view_kwargs):
        # Which channel a browser listens on: its team channel, if any.
        if not request.user.is_authenticated:
            return set()
        channel = self.get_admin_channel(request.user)
        return {channel} if channel else set()

    def can_read_channel(self, user, channel):
        # Only ACTIVE members of a team may read that team's channel.
        # is_active lets channel_permission_changed() kick deactivated users.
        return (
            user is not None
            and user.is_active
            and channel == self.get_admin_channel(user)
        )
