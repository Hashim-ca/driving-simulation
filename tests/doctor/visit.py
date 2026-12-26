#!/usr/bin/env python3
"""visit.py BUILD HOME part...: the browser parts one after the other in one place of the queue. Parts: start, webkit, look, look-quick, look-cost."""
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD, HOME = sys.argv[1:3]
PARTS = {
    'start': ['start.py', BUILD, HOME + '/start.json'],
    'webkit': ['start.py', BUILD, HOME + '/webkit.json', '--webkit'],
    'look': ['look.py', BUILD, HOME + '/look_full'],
    'look-quick': ['look.py', BUILD, HOME + '/look_quick', '--quick'],
    'look-cost': ['look.py', BUILD, HOME + '/look_cost', '--cost'],
}
for part in sys.argv[3:]:
    script, *rest = PARTS[part]
    subprocess.run([sys.executable, os.path.join(HERE, script), *rest], stderr=subprocess.STDOUT)
    sys.stdout.flush()
