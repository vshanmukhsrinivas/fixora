from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import PrivateRepairImageFileView, RepairRequestViewSet

router = DefaultRouter()
router.register("", RepairRequestViewSet, basename="repairs")

urlpatterns = [
    path(
        "<uuid:repair_id>/images/<uuid:image_id>/file/",
        PrivateRepairImageFileView.as_view(),
        name="repair-image-file",
    ),
    path("", include(router.urls)),
]
