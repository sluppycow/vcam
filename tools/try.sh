#!/bin/bash
# usage: try.sh NAME MODE SIDE 'EVAL js'  (outputs /tmp/v4/h2/NAME_hip.png + report)
cd /workspace/vcam; mkdir -p /tmp/v4/h2
CAMS="${CAMS:-{}}" EVAL="$4" MODE=$2 SIDE=$3 STEPS=$PWD/tools/hands.cjs timeout 150 node tools/test.cjs 1280 720 0 /tmp/v4/h2/$1_ 2>&1 | grep -v "^$" | cut -c1-200 | sed "s/^/$1 /"
