"""Channel names: strings subscribers listen on and publishers send to."""

BROADCAST = "broadcast"


def user_channel(user_id):
    return f"user:{user_id}"
