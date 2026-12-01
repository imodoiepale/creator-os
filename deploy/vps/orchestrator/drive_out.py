"""Google Drive as the permanent home (CONTRACTS "Storage and cost rules"): finals, carousel slides,
app-upload originals and transcripts go to DRIVE_OUTPUT_FOLDER_ID; raw files come back from Drive
when R2's lifecycle rule has already deleted them.

Credentials: the same file as the watcher (GOOGLE_APPLICATION_CREDENTIALS): your own Google login made
with `drive_login.py --write` (full Drive scope), or a service account with access to a Shared Drive.
MOCK_DRIVE_OUT_DIR=/path swaps Drive for a local folder (tests); ids look like `mockdrive:<path>`.
"""
from __future__ import annotations

import json
import mimetypes
import os
import shutil
from pathlib import Path

FOLDER = "application/vnd.google-apps.folder"


def clean(name: str) -> str:
    return " ".join(str(name).replace("/", "-").replace("\\", "-").split())[:180] or "untitled"


def make() -> "DriveOut | MockDriveOut":
    if os.environ.get("MOCK_DRIVE_OUT_DIR"):
        return MockDriveOut(os.environ["MOCK_DRIVE_OUT_DIR"], os.environ.get("DRIVE_OUTPUT_FOLDER_ID", "out"))
    return DriveOut()


class DriveOut:
    def __init__(self) -> None:
        from googleapiclient.discovery import build

        path = os.environ["GOOGLE_APPLICATION_CREDENTIALS"]
        kind = json.loads(Path(path).read_text()).get("type")
        if kind == "authorized_user":
            from google.oauth2.credentials import Credentials
            creds = Credentials.from_authorized_user_file(path)
        else:
            from google.oauth2 import service_account
            creds = service_account.Credentials.from_service_account_file(
                path, scopes=["https://www.googleapis.com/auth/drive"])
        self.api = build("drive", "v3", credentials=creds, cache_discovery=False)

    def _find(self, parent: str, name: str, folder: bool) -> str | None:
        q = (f"'{parent}' in parents and name = '{name.replace(chr(39), chr(92) + chr(39))}' and trashed = false "
             f"and mimeType {'=' if folder else '!='} '{FOLDER}'")
        files = self.api.files().list(q=q, fields="files(id)", pageSize=5, supportsAllDrives=True,
                                      includeItemsFromAllDrives=True).execute().get("files", [])
        return files[0]["id"] if files else None

    def find(self, parent: str, name: str) -> str | None:
        return self._find(parent, clean(name), False)

    def folder(self, parent: str, name: str) -> str:
        name = clean(name)
        fid = self._find(parent, name, True)
        if fid:
            return fid
        return self.api.files().create(body={"name": name, "mimeType": FOLDER, "parents": [parent]},
                                       fields="id", supportsAllDrives=True).execute()["id"]

    def upload(self, parent: str, name: str, path: str) -> str:
        """Resumable upload; a file with the same name in the folder is updated in place (idempotent)."""
        from googleapiclient.http import MediaFileUpload

        name = clean(name)
        mime = mimetypes.guess_type(name)[0] or "application/octet-stream"
        media = MediaFileUpload(path, mimetype=mime, resumable=True, chunksize=32 << 20)
        existing = self._find(parent, name, False)
        if existing:
            req = self.api.files().update(fileId=existing, media_body=media, fields="id", supportsAllDrives=True)
        else:
            req = self.api.files().create(body={"name": name, "parents": [parent]}, media_body=media,
                                          fields="id", supportsAllDrives=True)
        resp = None
        while resp is None:
            _, resp = req.next_chunk(num_retries=5)
        return resp["id"]

    def download(self, file_id: str, dest: str) -> None:
        from googleapiclient.http import MediaIoBaseDownload

        req = self.api.files().get_media(fileId=file_id, supportsAllDrives=True)
        with open(dest, "wb") as fh:
            dl, done = MediaIoBaseDownload(fh, req, chunksize=64 << 20), False
            while not done:
                _, done = dl.next_chunk(num_retries=5)


class MockDriveOut:
    def __init__(self, root: str, root_id: str) -> None:
        self.root, self.root_id = Path(root), root_id
        self.root.mkdir(parents=True, exist_ok=True)

    def _path(self, fid: str) -> Path:
        return self.root if fid == self.root_id else self.root / fid.removeprefix("mockdrive:")

    def _id(self, p: Path) -> str:
        return "mockdrive:" + str(p.relative_to(self.root))

    def find(self, parent: str, name: str) -> str | None:
        p = self._path(parent) / clean(name)
        return self._id(p) if p.is_file() else None

    def folder(self, parent: str, name: str) -> str:
        p = self._path(parent) / clean(name)
        p.mkdir(parents=True, exist_ok=True)
        return self._id(p)

    def upload(self, parent: str, name: str, path: str) -> str:
        p = self._path(parent) / clean(name)
        shutil.copyfile(path, p)
        return self._id(p)

    def download(self, file_id: str, dest: str) -> None:
        shutil.copyfile(self._path(file_id), dest)
