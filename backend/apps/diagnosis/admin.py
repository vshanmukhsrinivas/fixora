from django.contrib import admin

from .models import Diagnosis, DiagnosisImage

admin.site.register(Diagnosis)
admin.site.register(DiagnosisImage)
