"""Build the portable Windows and GitHub source archives from clean staging trees."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile


ROOT = Path(__file__).resolve().parents[1]
APP = "ArtofTomworks_CreatorHub"
PRIVATE = {"data", "__pycache__", ".git", ".runtime", "logs", "node_modules"}
APP_FOLDERS = {"vendor", "locales", "templates", "comfy_nodes", "scripts"}
APP_SUFFIXES = {".mjs", ".json", ".html", ".css", ".ps1", ".cmd"}
RUNTIME_FILES = {"node.exe", "LICENSE_Node.txt", "NODE_SHASUMS256.txt"}


def copy_application(stage, previous):
    known_public = {Path(n).name for n in previous.namelist() if len(Path(n).parts) == 2 and n.startswith(APP + "/")}
    for file in ROOT.iterdir():
        if file.is_file() and (file.suffix in APP_SUFFIXES or file.name in known_public):
            shutil.copyfile(file, stage / file.name)
    for folder in sorted(APP_FOLDERS):
        for file in (ROOT / folder).rglob("*"):
            rel = file.relative_to(ROOT)
            if not file.is_file() or file.is_symlink() or PRIVATE.intersection(rel.parts):
                continue
            target = stage / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(file, target)
    for name in previous.namelist():
        parts = Path(name).parts
        if len(parts) >= 3 and parts[:2] == (APP, "workflows") and ".." not in parts and Path(name).suffix in {".json", ".md"}:
            path = stage.joinpath(*parts[1:])
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(previous.read(name))


def archive(stage, output):
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as bundle:
        for file in sorted(stage.rglob("*")):
            if file.is_file():
                bundle.write(file, file.relative_to(stage.parent))
    with zipfile.ZipFile(output) as bundle:
        if bundle.testzip() is not None:
            raise RuntimeError(f"Corrupt archive: {output.name}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--previous-windows", type=Path, required=True)
    parser.add_argument("--companion", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    options = parser.parse_args()
    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    out = options.output.resolve()
    out.mkdir(parents=True, exist_ok=True)
    windows = out / f"{APP}_{version}_Windows_x64.zip"
    source = out / f"CreatorHub_{version}_GitHub_Source.zip"
    companion = out / options.companion.name
    with tempfile.TemporaryDirectory(prefix="stage-", dir=out) as temp, zipfile.ZipFile(options.previous_windows) as previous:
        stage = Path(temp) / APP
        stage.mkdir()
        copy_application(stage, previous)
        subprocess.run(["node", str(ROOT / "release-guard.mjs"), str(stage)], check=True)
        archive(stage, source)
        runtime = stage / "runtime"
        runtime.mkdir()
        for name in RUNTIME_FILES:
            (runtime / name).write_bytes(previous.read(f"{APP}/runtime/{name}"))
        subprocess.run([str(runtime / "node.exe"), str(ROOT / "release-guard.mjs"), str(stage)], check=True)
        archive(stage, windows)
        with zipfile.ZipFile(windows) as packaged:
            unpacked = Path(temp) / "smoke"
            packaged.extractall(unpacked)
        app = unpacked / APP
        subprocess.run([str(app / "runtime/node.exe"), str(ROOT / "scripts/release-smoke.mjs"), str(app)], check=True)
    with zipfile.ZipFile(options.companion) as workflows:
        if workflows.testzip() is not None:
            raise RuntimeError("The companion archive is corrupt")
    shutil.copyfile(options.companion, companion)
    with (out / "SHA256SUMS.txt").open("w", encoding="utf-8") as checksums:
        for file in (windows, source, companion):
            with file.open("rb") as readable:
                print(hashlib.file_digest(readable, "sha256").hexdigest(), file.name, file=checksums)


if __name__ == "__main__":
    main()
