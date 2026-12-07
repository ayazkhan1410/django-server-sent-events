from django.urls import path

from apps.accounts.views import (
    CustomUserDetailAPIView,
    CustomUserListCreateAPIView,
)

urlpatterns = [
    path("users/", CustomUserListCreateAPIView.as_view(), name="user-list"),
    path(
        "users/<int:pk>/",
        CustomUserDetailAPIView.as_view(),
        name="user-detail",
    ),
]
