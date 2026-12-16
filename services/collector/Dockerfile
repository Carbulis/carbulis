# Collecteur DATACarbu. Le conteneur reste en veille : Coolify lance la collecte
# avec une « tâche planifiée » (voir services/collector/README.md).
FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY datacarbu_collector ./datacarbu_collector
RUN useradd --system --no-create-home collector
USER collector
CMD ["sleep", "infinity"]
