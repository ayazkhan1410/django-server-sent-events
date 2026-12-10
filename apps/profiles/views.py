from datetime import timedelta

import django_eventstream

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils.timezone import now

from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.profiles.models import (
    Profile,
    ProfileSchedule,
    ProfileScheduleStatus,
)
from apps.profiles.serializers import ProfileSerializer
from apps.realtime.channels import TeamChannelManager


class ProfileListCreateAPIView(APIView):
    def get(self, request: Request) -> Response:
        # Only the profiles of the user's admin team.
        profiles = Profile.objects.select_related(
            "owner",
            "created_by",
        ).filter(owner=TeamChannelManager.get_admin_user(user=request.user))
        serializer = ProfileSerializer(profiles, many=True)
        return Response(serializer.data)

    def post(self, request: Request) -> Response:
        """
        Create a profile, then notify everyone on the admin team via SSE.

        Example flow (User 102 belongs to Admin 101):
          1. Validate payload.
          2. Resolve Admin 101 from the request user.
          3. Save Profile in PostgreSQL (owner=Admin 101).
          4. After commit, send "profile_created" on channel "admin-101".
          5. Manager pushes that frame into each open SSE queue for admin-101.
          6. Each browser's EventSource receives the event.

        Who receives it?
          - Admin 101, User 102, User 103 — IF they are already connected to
            GET /api/realtime/stream/ and subscribed to "admin-101".
        """
        serializer = ProfileSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        # Step 1: resolve the team owner (Admin 101 for User 102).
        admin = TeamChannelManager.get_admin_user(user=request.user)

        if not admin:
            return Response(
                {"detail": "Admin account not found."},
                status=status.HTTP_403_FORBIDDEN,
            )

        with transaction.atomic():
            # Step 2: persist in PostgreSQL.
            profile = Profile.objects.create(
                owner=admin,
                created_by=request.user,
                **serializer.validated_data,
            )

            # Creating logs
            started = now()
            ProfileSchedule.objects.create(
                profile=profile,
                start_time=started,
                end_time=started + timedelta(hours=1),
                status=ProfileScheduleStatus.PROCESSING,
            )

            # Step 3: team channel e.g. "admin-101".
            channel = TeamChannelManager.get_admin_channel(admin)

            # Step 4: wait until the DB commit succeeds, then send.
            # Why on_commit? so we never notify about a rolled-back profile.
            transaction.on_commit(
                lambda: django_eventstream.send_event(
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

        # HTTP response returns here; SSE delivery happens separately
        # through open /api/realtime/stream/ connections.
        return Response(
            ProfileSerializer(profile).data,
            status=status.HTTP_201_CREATED,
        )


class ProfileDetailAPIView(APIView):
    def get_object(self, pk: int) -> Profile:
        # Only the user's admin team: another team's profile is a 404.
        return get_object_or_404(
            Profile.objects.select_related("owner", "created_by").filter(
                owner=TeamChannelManager.get_admin_user(user=self.request.user)
            ),
            pk=pk,
        )

    def get(self, request: Request, pk: int) -> Response:
        profile = self.get_object(pk)
        return Response(ProfileSerializer(profile).data)

    def put(self, request: Request, pk: int) -> Response:
        profile = self.get_object(pk)
        admin = TeamChannelManager.get_admin_user(user=request.user)

        if not admin:
            return Response(
                {"detail": "Admin account not found."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = ProfileSerializer(profile, data=request.data)
        serializer.is_valid(raise_exception=True)
        channel = TeamChannelManager.get_admin_channel(admin)

        with transaction.atomic():
            for attr, value in serializer.validated_data.items():
                setattr(profile, attr, value)
            profile.save()
            transaction.on_commit(
                lambda: django_eventstream.send_event(
                    channel,
                    "profile_updated",
                    {
                        "profile_id": profile.id,
                        "profile_url": profile.profile_url,
                        "updated_by": request.user.email,
                        "action": "updated",
                    },
                )
            )

        return Response(ProfileSerializer(profile).data)

    def patch(self, request: Request, pk: int) -> Response:
        profile = self.get_object(pk)
        admin = TeamChannelManager.get_admin_user(user=request.user)

        if not admin:
            return Response(
                {"detail": "Admin account not found."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = ProfileSerializer(
            profile,
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        channel = TeamChannelManager.get_admin_channel(admin)

        with transaction.atomic():
            for attr, value in serializer.validated_data.items():
                setattr(profile, attr, value)
            profile.save()
            transaction.on_commit(
                lambda: django_eventstream.send_event(
                    channel,
                    "profile_updated",
                    {
                        "profile_id": profile.id,
                        "profile_url": profile.profile_url,
                        "updated_by": request.user.email,
                        "action": "updated",
                    },
                )
            )

        return Response(ProfileSerializer(profile).data)

    def delete(self, request: Request, pk: int) -> Response:
        profile = self.get_object(pk)
        admin = TeamChannelManager.get_admin_user(user=request.user)

        if not admin:
            return Response(
                {"detail": "Admin account not found."},
                status=status.HTTP_403_FORBIDDEN,
            )

        profile_id = profile.id
        channel = TeamChannelManager.get_admin_channel(admin)

        with transaction.atomic():
            profile.delete()
            transaction.on_commit(
                lambda: django_eventstream.send_event(
                    channel,
                    "profile_deleted",
                    {"profile_id": profile_id},
                )
            )

        return Response(status=status.HTTP_204_NO_CONTENT)
