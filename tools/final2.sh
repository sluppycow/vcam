#!/bin/bash
cd /workspace/vcam; O=/tmp/v4/f4
run() { n=$1; shift; "$@" > $O/$n.log 2>&1; }
run p env MODE=pistol SIDE=pistol STEPS=$PWD/tools/v4.cjs timeout 400 node tools/test.cjs 1280 720 0 $O/P_ &
run ip env MODE=pistol SIDE=pistol STEPS=$PWD/tools/v4b.cjs timeout 250 node tools/test.cjs 844 390 1 $O/IP_ &
run ir env MODE=rifle STEPS=$PWD/tools/v4b.cjs timeout 250 node tools/test.cjs 844 390 1 $O/IR_ &
wait
CP='{"rear":{"p":[0.0,0.12,0.3],"t":[0,-0.03,0]},"right":{"p":[0.32,-0.03,0.0],"t":[0,-0.03,0]},"left":{"p":[-0.32,-0.03,0.0],"t":[0,-0.03,0]},"below":{"p":[0.0,-0.3,-0.1],"t":[0,-0.03,0]}}'
CR='{"closeR":{"p":[-0.12,0.1,0.38],"t":[0.02,-0.08,0.08]},"belowR":{"p":[0.04,-0.4,0.2],"t":[0.02,-0.09,0.08]},"sideR":{"p":[0.4,-0.1,0.12],"t":[0.02,-0.09,0.08]},"closeL":{"p":[0.2,0.1,0.15],"t":[0,-0.04,-0.2]},"belowL":{"p":[0.0,-0.4,-0.1],"t":[0,-0.04,-0.2]},"sideL":{"p":[-0.4,-0.05,-0.2],"t":[0,-0.04,-0.2]}}'
CS='{"closeL":{"p":[0.2,0.1,0.0],"t":[0,0.0,0.05]},"belowL":{"p":[0.0,-0.4,0.1],"t":[0,0.0,0.05]},"sideL":{"p":[-0.4,-0.05,0.0],"t":[0,0.0,0.05]},"closeR":{"p":[-0.2,0.15,0.5],"t":[0,0.0,0.3]},"belowR":{"p":[0.0,-0.4,0.5],"t":[0,-0.06,0.45]},"sideR":{"p":[0.4,-0.05,0.45],"t":[0,-0.06,0.45]}}'
run hp env CAMS="$CP" MODE=pistol SIDE=pistol STEPS=$PWD/tools/hands.cjs timeout 250 node tools/test.cjs 1280 720 0 $O/HP_ &
run hr env CAMS="$CR" MODE=rifle STEPS=$PWD/tools/hands.cjs timeout 250 node tools/test.cjs 1280 720 0 $O/HR_ &
run hs env CAMS="$CS" MODE=shotgun STEPS=$PWD/tools/hands.cjs timeout 250 node tools/test.cjs 1280 720 0 $O/HS_ &
wait
echo done2
