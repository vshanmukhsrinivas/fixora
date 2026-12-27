from django.urls import path

from .views import AssignmentRespondView, AssignTechnicianView, RepairAssignmentListView

urlpatterns = [
    path("", RepairAssignmentListView.as_view(), name="assignment-list"),
    path("repairs/<uuid:repair_id>/assign/", AssignTechnicianView.as_view(), name="repair-assign-technician"),
    path("<uuid:assignment_id>/respond/", AssignmentRespondView.as_view(), name="assignment-respond"),
]
