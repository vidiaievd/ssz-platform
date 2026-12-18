#!/bin/bash
# tap.sh "exact text" — taps the centre of the first node whose text or content-desc equals it
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
adb shell cat /sdcard/ui.xml > ui.xml
python3 - "$1" <<'PY'
import re,sys,subprocess
t=sys.argv[1]; s=open('ui.xml').read()
for m in re.finditer(r'<node [^>]*>', s):
    n=m.group(0)
    tx=re.search(r' text="([^"]*)"',n).group(1); cd=re.search(r'content-desc="([^"]*)"',n).group(1)
    if tx==t or cd==t:
        b=re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',n)
        x=(int(b.group(1))+int(b.group(3)))//2; y=(int(b.group(2))+int(b.group(4)))//2
        subprocess.run(['adb','shell','input','tap',str(x),str(y)]); print('tap',x,y); sys.exit(0)
print('NOT FOUND',t); sys.exit(1)
PY
