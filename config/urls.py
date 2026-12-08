import django_eventstream

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.contrib.staticfiles.urls import staticfiles_urlpatterns
from django.urls import include, path


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/accounts/", include("apps.accounts.urls")),
    path("api/profiles/", include("apps.profiles.urls")),
    # SSE endpoint, served by django-eventstream.
    path("api/realtime/stream/", include(django_eventstream.urls)),
    # DRF's ready-made login page; sets the session cookie EventSource uses.
    path("api-auth/", include("rest_framework.urls")),
]

# uvicorn does not serve static like runserver; wire it up in DEBUG.
if settings.DEBUG:
    urlpatterns += staticfiles_urlpatterns()
    urlpatterns += static(
        settings.MEDIA_URL,
        document_root=settings.MEDIA_ROOT,
    )
