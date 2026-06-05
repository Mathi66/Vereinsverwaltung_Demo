#!/bin/sh
set -eu

docker compose up --build -d
docker compose ps
