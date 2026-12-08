from django.contrib.auth import authenticate, login, logout
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from django_eventstream import channel_permission_changed
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import CustomUser, UserType
from apps.accounts.serializers import (
    CustomUserSerializer,
    SignInSerializer,
    SignUpSerializer,
)
from apps.realtime.channels import TeamChannelManager


class CustomUserListCreateAPIView(APIView):
    def get(self, request: Request) -> Response:
        # Only the user's admin team: the admin and the users they created.
        admin = TeamChannelManager.get_admin_user(request.user)
        if not admin:
            return Response([])
        users = CustomUser.objects.select_related("created_by").filter(
            Q(id=admin.id) | Q(created_by=admin)
        )
        serializer = CustomUserSerializer(users, many=True)
        return Response(serializer.data)

    def post(self, request: Request) -> Response:
        if request.user.user_type != UserType.ADMIN:
            return Response(
                {"detail": "Only the team admin can change team members."},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = CustomUserSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        password = data.pop("password")
        created_by = (
            request.user if request.user.is_authenticated else None
        )
        user = CustomUser.objects.create_user(
            password=password,
            created_by=created_by,
            **data,
        )
        return Response(
            CustomUserSerializer(user).data,
            status=status.HTTP_201_CREATED,
        )


class CustomUserDetailAPIView(APIView):
    def get_object(self, pk: int) -> CustomUser:
        # Only the user's admin team: another team's user is a 404.
        admin = TeamChannelManager.get_admin_user(self.request.user)
        return get_object_or_404(
            CustomUser.objects.select_related("created_by").filter(
                Q(id=admin.id) | Q(created_by=admin)
            ) if admin else CustomUser.objects.none(),
            pk=pk,
        )

    def get(self, request: Request, pk: int) -> Response:
        user = self.get_object(pk)
        return Response(CustomUserSerializer(user).data)

    def put(self, request: Request, pk: int) -> Response:
        if request.user.user_type != UserType.ADMIN:
            return Response(
                {"detail": "Only the team admin can change team members."},
                status=status.HTTP_403_FORBIDDEN,
            )
        user = self.get_object(pk)
        serializer = CustomUserSerializer(user, data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        password = data.pop("password", None)
        for attr, value in data.items():
            setattr(user, attr, value)
        if password:
            user.set_password(password)
        user.save()
        # Re-check access to the team channel: if they were deactivated or
        # moved team, their open stream is closed. Otherwise nothing happens.
        channel = TeamChannelManager.get_admin_channel(user)
        channel_permission_changed(user, channel)
        return Response(CustomUserSerializer(user).data)

    def patch(self, request: Request, pk: int) -> Response:
        if request.user.user_type != UserType.ADMIN:
            return Response(
                {"detail": "Only the team admin can change team members."},
                status=status.HTTP_403_FORBIDDEN,
            )
        user = self.get_object(pk)
        serializer = CustomUserSerializer(
            user,
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        password = data.pop("password", None)
        for attr, value in data.items():
            setattr(user, attr, value)
        if password:
            user.set_password(password)
        user.save()
        # Re-check access to the team channel: if they were deactivated or
        # moved team, their open stream is closed. Otherwise nothing happens.
        channel = TeamChannelManager.get_admin_channel(user)
        channel_permission_changed(user, channel)
        return Response(CustomUserSerializer(user).data)

    def delete(self, request: Request, pk: int) -> Response:
        if request.user.user_type != UserType.ADMIN:
            return Response(
                {"detail": "Only the team admin can change team members."},
                status=status.HTTP_403_FORBIDDEN,
            )
        user = self.get_object(pk)
        # Kick first: after delete() user.id is None, and the library finds
        # the open stream by user.id.
        channel = TeamChannelManager.get_admin_channel(user)
        user.is_active = False  # in memory only, so can_read_channel says no
        channel_permission_changed(user, channel)
        user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class SignUpAPIView(APIView):
    permission_classes = [AllowAny]

    def post(self, request: Request) -> Response:
        serializer = SignUpSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        # A self-registered user owns their team, so they get the admin channel
        # and can create profiles (users they add get created_by = them).
        user = CustomUser.objects.create_user(
            user_type=UserType.ADMIN, **serializer.validated_data
        )
        login(request, user, backend="django.contrib.auth.backends.ModelBackend")
        return Response(
            CustomUserSerializer(user).data, status=status.HTTP_201_CREATED
        )


class SignInAPIView(APIView):
    permission_classes = [AllowAny]

    def post(self, request: Request) -> Response:
        serializer = SignInSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = authenticate(
            request,
            username=serializer.validated_data["email"],
            password=serializer.validated_data["password"],
        )
        if user is None:
            return Response(
                {"detail": "Wrong email or password."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        login(request, user)
        return Response(CustomUserSerializer(user).data)


class SignOutAPIView(APIView):
    permission_classes = [AllowAny]

    def post(self, request: Request) -> Response:
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


@method_decorator(ensure_csrf_cookie, name="dispatch")
class MeAPIView(APIView):
    """Who is signed in. Also sets the csrftoken cookie the frontend sends back."""

    permission_classes = [AllowAny]

    def get(self, request: Request) -> Response:
        if not request.user.is_authenticated:
            return Response(
                {"detail": "Not signed in."}, status=status.HTTP_401_UNAUTHORIZED
            )
        return Response(CustomUserSerializer(request.user).data)
