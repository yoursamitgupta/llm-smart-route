FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY src ./src
COPY benchmarks ./benchmarks
ENV PYTHONPATH=/app/src
EXPOSE 8788
CMD ["uvicorn", "llm_smart_route.fastapi_app:app", "--host", "0.0.0.0", "--port", "8788"]
