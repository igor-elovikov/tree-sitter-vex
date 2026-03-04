# /// script
# dependencies = []
# ///

import json
import os
import re
import zipfile
import sys

hfs = os.environ.get("HFS")
if not hfs:
    print("Error: $HFS not set", file=sys.stderr)
    sys.exit(1)

zip_path = os.path.join(hfs, "houdini", "help", "vex.zip")
functions = []

with zipfile.ZipFile(zip_path) as zf:
    for name in zf.namelist():
        if not name.startswith("functions/") or not name.endswith(".txt"):
            continue
        text = zf.read(name).decode("utf-8", errors="replace")
        # Look for title line `= name =` followed by `#type: vex`
        match = re.search(r"^=\s+(\w+)\s+=\s*$", text, re.MULTILINE)
        if not match:
            continue
        # Check that #type: vex appears after the title
        title_end = match.end()
        if re.search(r"^#type:\s*vex\b", text[title_end:], re.MULTILINE):
            functions.append(match.group(1))

functions.sort()
with open("vex-functions.json", "w") as f:
    json.dump(functions, f, indent=2)

print(f"Wrote {len(functions)} functions to vex-functions.json")
