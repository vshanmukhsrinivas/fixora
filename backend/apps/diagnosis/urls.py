from django.urls import path

from .views import DiagnosisImageUploadView, PrivateDiagnosisImageFileView, RepairDiagnosisView

urlpatterns = [
    path("repairs/<uuid:repair_id>/", RepairDiagnosisView.as_view(), name="repair-diagnosis"),
    path("repairs/<uuid:repair_id>/images/", DiagnosisImageUploadView.as_view(), name="diagnosis-image-upload"),
    path(
        "repairs/<uuid:repair_id>/images/<uuid:image_id>/file/",
        PrivateDiagnosisImageFileView.as_view(),
        name="diagnosis-image-file",
    ),
]
