FROM python:3.13-slim
WORKDIR /app
COPY server.py rules.py ./
COPY public ./public
USER nobody
EXPOSE 8000
CMD ["python3", "server.py"]
