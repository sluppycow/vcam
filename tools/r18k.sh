#!/bin/bash
# usage: r18k.sh KIND OUTPREFIX BASE
for i in 1 2 3 4 5 6; do
  out=$(KIND=$1 STEPS=$PWD/tools/r18kneel.cjs BASE=$3 timeout 300 node tools/test.cjs 844 390 1 $2 2>&1)
  echo "$out" | grep -q "FOUND true" && { echo "$out" | grep -E "ERR|Head"; exit 0; }
done; echo "not found"; exit 1
