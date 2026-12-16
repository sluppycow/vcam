#!/bin/bash
# usage: r17run.sh KIND MODE OUTPREFIX [BASE] [DIST]  (retries until the random spawn contains the requested robber model)
for i in 1 2 3 4 5 6; do
  out=$(KIND=$1 MODE=$2 DIST=$5 STEPS=$PWD/tools/r17.cjs BASE=${4:-http://127.0.0.1:8872/index.html} timeout 300 node tools/test.cjs 844 390 1 $3 2>&1)
  echo "$out" | grep -q "FOUND true" && { echo "$out" | grep -E "ERR|dbg"; exit 0; }
done; echo "not found"; exit 1
