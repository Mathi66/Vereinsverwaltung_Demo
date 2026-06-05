#!/bin/sh
set -eu

curl -fsS http://localhost:18080/health
printf '\n'
