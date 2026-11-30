#!/usr/bin/env python3
"""One-time Google Drive login with YOUR Google account (no service account needed).

Run on the Mac, in your own terminal (a browser opens, you click Allow):

  pip install google-auth-oauthlib
  python3 deploy/watcher/drive_login.py --client ~/Downloads/client_secret_XXXX.json --out drive.json --write

`--client` is a "Desktop app" OAuth client from Google Cloud console (APIs & Services ->
Credentials -> Create credentials -> OAuth client ID -> Desktop app), in a project with the
Google Drive API enabled. The output is an `authorized_user` token (refresh token inside):
copy it to the server as deploy/vps/secrets/drive.json and never paste it into a chat.

Use --write (full Drive scope): the same login lets the watcher read the inbox and the orchestrator
upload finals, carousel slides, app recordings and transcripts to DRIVE_OUTPUT_FOLDER_ID, and restore
raw files from Drive after R2's 7-day delete. Without --write it is read-only (inbox only).
"""
import argparse
import json
import os

from google_auth_oauthlib.flow import InstalledAppFlow

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("--client", required=True, help="Desktop OAuth client JSON from Google Cloud")
ap.add_argument("--out", default="drive.json")
ap.add_argument("--write", action="store_true", help="full Drive scope (for copying finals to Drive)")
ap.add_argument("--port", type=int, default=0, help="fixed local port; needed for a Web OAuth client (add http://localhost:<port>/ as its redirect URI)")
a = ap.parse_args()
scopes = ["https://www.googleapis.com/auth/drive" if a.write else "https://www.googleapis.com/auth/drive.readonly"]
creds = InstalledAppFlow.from_client_secrets_file(a.client, scopes).run_local_server(port=a.port, prompt="consent")
with open(a.out, "w") as fh:
    fh.write(json.dumps({**json.loads(creds.to_json()), "type": "authorized_user"}))          # type "authorized_user": client id/secret + refresh token
os.chmod(a.out, 0o600)
print(f"saved {a.out} (scope: {scopes[0].rsplit('/', 1)[-1]}). Copy it to the server: deploy/vps/secrets/drive.json")
