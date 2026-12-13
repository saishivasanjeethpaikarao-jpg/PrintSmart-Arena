#!/bin/bash
set -e; cd "$(dirname "$0")/.."
PORT=4180 node server.js & PID=$!; trap "kill $PID" EXIT; sleep 1
curl -sf localhost:4180/ | grep -q "Arena Print"
curl -sf localhost:4180/api/qr/demo -o /tmp/qr.png; file /tmp/qr.png | grep -q PNG
printf '%%PDF-1.4 test' > /tmp/test.pdf
ID=$(curl -sf -F customer=Test -F copies=2 -F pages=3 -F colour=bw -F file=@/tmp/test.pdf localhost:4180/api/orders | python3 -c "import sys,json;o=json.load(sys.stdin);assert o['price']==12,o;print(o['id'])")
curl -sf -X POST localhost:4180/api/orders/$ID/approve | grep -q Approved
curl -sf localhost:4180/api/orders | grep -q "$ID"
python3 desktop/arena_print_desktop.py --test
echo "SMOKE OK order=$ID price=12"
