ARG BASE_IMAGE=ocr-testing-backend-base:latest
FROM ${BASE_IMAGE}

WORKDIR /app

RUN useradd --create-home --uid 10001 appuser

COPY app ./app

USER appuser

EXPOSE 8442

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8442"]

