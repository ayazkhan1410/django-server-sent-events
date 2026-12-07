from django.urls import path

from apps.profiles.views import (
    ProfileDetailAPIView,
    ProfileListCreateAPIView,
)

urlpatterns = [
    path("", ProfileListCreateAPIView.as_view(), name="profile-list"),
    path(
        "<int:pk>/",
        ProfileDetailAPIView.as_view(),
        name="profile-detail",
    ),
]
