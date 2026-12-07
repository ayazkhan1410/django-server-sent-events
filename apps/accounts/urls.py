from django.urls import path

from apps.accounts.views import (
    CustomUserDetailAPIView,
    CustomUserListCreateAPIView,
    MeAPIView,
    SignInAPIView,
    SignOutAPIView,
    SignUpAPIView,
)

urlpatterns = [
    path("signup/", SignUpAPIView.as_view(), name="signup"),
    path("signin/", SignInAPIView.as_view(), name="signin"),
    path("signout/", SignOutAPIView.as_view(), name="signout"),
    path("me/", MeAPIView.as_view(), name="me"),
    path("users/", CustomUserListCreateAPIView.as_view(), name="user-list"),
    path(
        "users/<int:pk>/",
        CustomUserDetailAPIView.as_view(),
        name="user-detail",
    ),
]
