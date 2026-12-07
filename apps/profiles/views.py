from django.db import transaction
from django.shortcuts import get_object_or_404

from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.profiles.models import Profile
from apps.profiles.serializers import ProfileSerializer
from apps.realtime.channels import get_admin_channel, get_admin_user
from apps.realtime.publishers import publish


class ProfileListCreateAPIView(APIView):
    def get(self, request: Request) -> Response:
        # Only the profiles of the user's admin team.
        profiles = Profile.objects.select_related(
            "owner",
            "created_by",
        ).filter(owner=get_admin_user(user=request.user))
        serializer = ProfileSerializer(profiles, many=True)
        return Response(serializer.data)

    def post(self, request: Request) -> Response:
        serializer = ProfileSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        admin = get_admin_user(user=request.user)

        if not admin:
            return Response(
                {"detail": "Admin account not found."},
                status=status.HTTP_403_FORBIDDEN,
            )

        with transaction.atomic():
            profile = Profile.objects.create(
                owner=admin,
                created_by=request.user,
                **serializer.validated_data,
            )

            channel = get_admin_channel(admin)

            transaction.on_commit(
                lambda: publish(
                    channel,
                    "profile_created",
                    {
                        "profile_id": profile.id,
                        "profile_url": profile.profile_url,
                        "created_by": request.user.email,
                        "action": "created",
                    },
                )
            )

        return Response(
            ProfileSerializer(profile).data,
            status=status.HTTP_201_CREATED,
        )


class ProfileDetailAPIView(APIView):
    def get_object(self, pk: int) -> Profile:
        # Only the user's admin team: another team's profile is a 404.
        return get_object_or_404(
            Profile.objects.select_related("owner", "created_by").filter(
                owner=get_admin_user(user=self.request.user)
            ),
            pk=pk,
        )

    def get(self, request: Request, pk: int) -> Response:
        profile = self.get_object(pk)
        return Response(ProfileSerializer(profile).data)

    def put(self, request: Request, pk: int) -> Response:
        profile = self.get_object(pk)
        serializer = ProfileSerializer(profile, data=request.data)
        serializer.is_valid(raise_exception=True)
        for attr, value in serializer.validated_data.items():
            setattr(profile, attr, value)
        profile.save()
        return Response(ProfileSerializer(profile).data)

    def patch(self, request: Request, pk: int) -> Response:
        profile = self.get_object(pk)
        serializer = ProfileSerializer(
            profile,
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        for attr, value in serializer.validated_data.items():
            setattr(profile, attr, value)
        profile.save()
        return Response(ProfileSerializer(profile).data)

    def delete(self, request: Request, pk: int) -> Response:
        profile = self.get_object(pk)
        profile.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
