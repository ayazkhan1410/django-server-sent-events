from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import CustomUser
from apps.accounts.serializers import CustomUserSerializer


class CustomUserListCreateAPIView(APIView):
    def get(self, request: Request) -> Response:
        users = CustomUser.objects.select_related("created_by").all()
        serializer = CustomUserSerializer(users, many=True)
        return Response(serializer.data)

    def post(self, request: Request) -> Response:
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
        return get_object_or_404(
            CustomUser.objects.select_related("created_by"),
            pk=pk,
        )

    def get(self, request: Request, pk: int) -> Response:
        user = self.get_object(pk)
        return Response(CustomUserSerializer(user).data)

    def put(self, request: Request, pk: int) -> Response:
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
        return Response(CustomUserSerializer(user).data)

    def patch(self, request: Request, pk: int) -> Response:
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
        return Response(CustomUserSerializer(user).data)

    def delete(self, request: Request, pk: int) -> Response:
        user = self.get_object(pk)
        user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
