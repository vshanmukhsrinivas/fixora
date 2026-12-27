"""Rate-limited RAG chatbot endpoint for Fixora."""

from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from common.throttling import ChatbotRateThrottle

from .rag import generate_rag_reply


class ChatbotAskSerializer(serializers.Serializer):
    message = serializers.CharField(min_length=2, max_length=500)


class ChatbotAskView(APIView):
    """Public + user-aware RAG endpoint grounded in Fixora's live catalogue, areas, and user repairs."""

    permission_classes = [AllowAny]
    throttle_classes = [ChatbotRateThrottle]

    def post(self, request):
        serializer = ChatbotAskSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = generate_rag_reply(
            query=serializer.validated_data["message"],
            user=request.user if request.user.is_authenticated else None,
        )
        return Response(result, status=status.HTTP_200_OK)
