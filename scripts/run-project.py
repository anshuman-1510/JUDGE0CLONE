#!/usr/bin/env python3

import argparse
import base64
import json
import pathlib
import urllib.request


p = argparse.ArgumentParser(
    description="Submit a ZIP project to the local Judge0 clone"
)

p.add_argument("zipfile")

p.add_argument(
    "--language-id",
    type=int,
    required=True
)

p.add_argument(
    "--setup",
    default=None
)

p.add_argument(
    "--build",
    default=None
)

p.add_argument(
    "--run",
    default=None
)

p.add_argument(
    "--workdir",
    default="."
)

p.add_argument(
    "--stdin",
    default=""
)

p.add_argument(
    "--network",
    action="store_true"
)

p.add_argument(
    "--url",
    default="http://localhost:2358/project-runs?wait=true"
)


a = p.parse_args()


archive = pathlib.Path(a.zipfile).read_bytes()


payload = {
    "language_id": a.language_id,

    # IMPORTANT:
    # API expects "project_archive"
    "project_archive": base64.b64encode(archive).decode(),

    "setup_command": a.setup,

    "build_command": a.build,

    "run_command": a.run,

    "working_directory": a.workdir,

    "stdin": a.stdin,

    "enable_network": a.network,
}


data = json.dumps(payload).encode()


req = urllib.request.Request(
    a.url,
    data=data,
    headers={
        "Content-Type": "application/json"
    },
    method="POST"
)


with urllib.request.urlopen(req, timeout=120) as r:
    print(r.read().decode())