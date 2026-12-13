#!/bin/bash
# final shots batch 1
cd /workspace/vcam; sed -i 's/palmR: \[0.024, -0.08, 0.475\]/palmR: [0.024, -0.055, 0.475]/' src/weapons.js
O=/tmp/v4/f4; mkdir -p $O
run() { n=$1; shift; "$@" > $O/$n.log 2>&1; }
run bp env MODE=pistol SIDE=pistol STEPS=$PWD/tools/v4b.cjs timeout 250 node tools/test.cjs 1280 720 0 $O/BP_ &
run bv env MODE=pistol SIDE=service STEPS=$PWD/tools/v4b.cjs timeout 250 node tools/test.cjs 1280 720 0 $O/BV_ &
run br env MODE=rifle STEPS=$PWD/tools/v4b.cjs timeout 250 node tools/test.cjs 1280 720 0 $O/BR_ &
run bs env MODE=shotgun STEPS=$PWD/tools/v4b.cjs timeout 250 node tools/test.cjs 1280 720 0 $O/BS_ &
wait
echo done1
