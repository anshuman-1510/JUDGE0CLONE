#!/bin/sh
set -eu

BASE_URL="${BASE_URL:-http://localhost:2358}"

echo "== health =="
curl -fsS "$BASE_URL/health"
echo

echo "== Python =="
curl -fsS -X POST "$BASE_URL/submissions?wait=true" \
  -H 'Content-Type: application/json' \
  -d '{"language_id":71,"source_code":"print(10 + 20)","expected_output":"30\n"}'
echo

echo "== C++ =="
curl -fsS -X POST "$BASE_URL/submissions?wait=true" \
  -H 'Content-Type: application/json' \
  -d '{"language_id":54,"source_code":"#include <iostream>\nint main(){std::cout << 42 << std::endl;}"}'
echo

echo "== Compilation error =="
curl -fsS -X POST "$BASE_URL/submissions?wait=true" \
  -H 'Content-Type: application/json' \
  -d '{"language_id":54,"source_code":"int main( {"}'
echo

echo "Smoke tests completed."
