# Fabrica modelos en paralelo y los comprime: sh herramientas/fabricar.sh "vista|-" id id id...
BL="../AFROPX-3D/work/blender-4.5.9-windows-x64/blender.exe"; V=$1; [ "$V" = "-" ] && V=""; shift; mkdir -p herramientas/salida/log
uno() { "$BL" -b --factory-startup --python herramientas/modelos.py -- $1 $V > herramientas/salida/log/$1.txt 2>&1; grep -E "@@|Error|File .*herramientas" herramientas/salida/log/$1.txt | cut -c1-200 | tail -4; node herramientas/preparar.mjs modelos/$1.glz; }
for v in "$@"; do uno $v & while [ $(jobs -r | wc -l) -ge 5 ]; do sleep 0.5; done; done; wait
