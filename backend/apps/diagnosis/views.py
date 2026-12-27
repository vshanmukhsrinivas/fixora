"""Serializers and endpoints for technician diagnosis reports and inspection images."""

import mimetypes

from django.http import FileResponse
from rest_framework import generics, serializers, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.repairs.models import RepairRequest
from apps.repairs.views import _authorize_repair_access
from common.throttling import UploadRateThrottle

from .models import Diagnosis, DiagnosisImage
from .services import attach_diagnosis_images, upsert_diagnosis


class DiagnosisImageSerializer(serializers.ModelSerializer):
    file_url = serializers.SerializerMethodField()

    class Meta:
        model = DiagnosisImage
        fields = ["id", "caption", "file_size", "content_type", "file_url", "created_at"]

    def get_file_url(self, obj) -> str:
        request = self.context.get("request")
        path = f"/api/v1/diagnosis/repairs/{obj.diagnosis.repair_request_id}/images/{obj.id}/file/"
        return request.build_absolute_uri(path) if request else path


class DiagnosisSerializer(serializers.ModelSerializer):
    technician_name = serializers.CharField(source="technician.full_name", read_only=True)
    images = DiagnosisImageSerializer(many=True, read_only=True)

    class Meta:
        model = Diagnosis
        fields = [
            "id",
            "repair_request",
            "technician",
            "technician_name",
            "diagnosis_summary",
            "identified_faults",
            "recommended_repair",
            "required_parts_notes",
            "estimated_completion_date",
            "images",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "repair_request", "technician", "created_at", "updated_at"]


class DiagnosisInputSerializer(serializers.Serializer):
    diagnosis_summary = serializers.CharField(min_length=5)
    identified_faults = serializers.ListField(
        child=serializers.CharField(max_length=200),
        required=False,
        default=list,
    )
    recommended_repair = serializers.CharField(min_length=5)
    required_parts_notes = serializers.CharField(required=False, allow_blank=True, default="")
    estimated_completion_date = serializers.DateField(required=False, allow_null=True)


class RepairDiagnosisView(APIView):
    """GET or POST/PUT diagnosis for a specific repair request."""

    permission_classes = [IsAuthenticated]

    def get(self, request, repair_id):
        repair = generics.get_object_or_404(RepairRequest, pk=repair_id)
        _authorize_repair_access(repair, request.user)
        diagnosis = Diagnosis.objects.prefetch_related("images").filter(repair_request=repair).first()
        if not diagnosis:
            return Response(None, status=status.HTTP_200_OK)
        return Response(DiagnosisSerializer(diagnosis, context={"request": request}).data)

    def post(self, request, repair_id):
        repair = generics.get_object_or_404(RepairRequest, pk=repair_id)
        if request.user.role == "TECHNICIAN" and repair.assigned_technician_id != request.user.id:
            from rest_framework.exceptions import PermissionDenied

            raise PermissionDenied("Only the assigned technician can submit a diagnosis for this repair.")
        if request.user.role not in ("TECHNICIAN", "ADMIN") and not request.user.is_superuser:
            from rest_framework.exceptions import PermissionDenied

            raise PermissionDenied("Unauthorized to submit diagnosis.")
        serializer = DiagnosisInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        diagnosis = upsert_diagnosis(
            repair_id=repair_id,
            technician_user=request.user,
            validated_data=serializer.validated_data,
        )
        return Response(
            DiagnosisSerializer(diagnosis, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )


class DiagnosisImageUploadView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [UploadRateThrottle]

    def post(self, request, repair_id):
        repair = generics.get_object_or_404(RepairRequest, pk=repair_id)
        diagnosis = generics.get_object_or_404(Diagnosis, repair_request=repair)
        files = request.FILES.getlist("images") or request.FILES.getlist("image")
        if not files:
            return Response({"detail": "Provide images under 'images'."}, status=status.HTTP_400_BAD_REQUEST)
        created = attach_diagnosis_images(
            diagnosis=diagnosis,
            user=request.user,
            files=files,
            caption=request.data.get("caption", ""),
        )
        return Response(
            DiagnosisImageSerializer(created, many=True, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class PrivateDiagnosisImageFileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, repair_id, image_id):
        repair = generics.get_object_or_404(RepairRequest, pk=repair_id)
        _authorize_repair_access(repair, request.user)
        img = generics.get_object_or_404(
            DiagnosisImage,
            pk=image_id,
            diagnosis__repair_request=repair,
        )
        content_type = img.content_type or mimetypes.guess_type(img.image.name)[0] or "application/octet-stream"
        return FileResponse(img.image.open("rb"), content_type=content_type)
