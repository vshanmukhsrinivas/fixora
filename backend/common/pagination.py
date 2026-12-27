"""Standard pagination configuration for list endpoints."""

from rest_framework.pagination import PageNumberPagination


class StandardResultsSetPagination(PageNumberPagination):
    """Paginate large collections with bounded page_size override."""

    page_size = 12
    page_size_query_param = "page_size"
    max_page_size = 100
