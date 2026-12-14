"""Apply the one-network correction to an existing checksum-verified release.

No database access. Preserves the original config/manifest and updates only the
known compose file's checksum after a deterministic, Nginx-only edit.
"""
from __future__ import annotations
import argparse
import hashlib
import os
from pathlib import Path
import subprocess


def patch(root: Path) -> bool:
    config = root / "deploy/compose.yml"
    manifest = root / "release.sha256"
    original = config.read_bytes()
    lines = manifest.read_text(encoding="utf-8-sig").splitlines()
    entries = [i for i, line in enumerate(lines) if line.endswith("  deploy/compose.yml")]
    if len(entries) != 1 or lines[entries[0]].split("  ", 1)[0] != hashlib.sha256(original).hexdigest():
        raise ValueError("Compose file does not match this release's manifest; inspect it before editing")
    content = original.decode("utf-8").replace("\r\n", "\n")
    if content.count("  nginx:\n") != 1:
        raise ValueError("Cannot identify the expected Nginx service")
    before, nginx = content.split("  nginx:\n", 1)
    if nginx.count("  bootstrap:\n") != 1:
        raise ValueError("Cannot identify the end of the Nginx service")
    nginx, after = nginx.split("  bootstrap:\n", 1)
    old, new = "    networks: [internal]\n", "    networks: [internal, outbound]\n"
    if nginx.count(new) == 1 and nginx.count(old) == 0:
        return False
    if nginx.count(old) != 1 or new in nginx:
        raise ValueError("Unexpected Nginx network configuration")
    updated = (before + "  nginx:\n" + nginx.replace(old, new, 1) + "  bootstrap:\n" + after).encode("utf-8")
    for file in (config, manifest):
        backup = file.with_name(file.name + ".before-proxy-network")
        if not backup.exists():
            backup.write_bytes(file.read_bytes())
    config.write_bytes(updated)
    lines[entries[0]] = hashlib.sha256(updated).hexdigest() + "  deploy/compose.yml"
    manifest.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    return True


def restart_and_check(root: Path, settings: Path) -> None:
    # Recreate only Nginx. The database/API/frontend containers and their data
    # volumes remain in place; no bootstrap, import, cleanup or rebuild is run.
    subprocess.run(["docker", "compose", "--env-file", str(settings), "-f", str(root / "deploy/compose.yml"),
                    "up", "-d", "--no-deps", "--force-recreate", "nginx"], check=True)
    subprocess.run(["curl", "--fail", "--silent", "--show-error", "--retry", "10", "--retry-connrefused",
                    "--retry-delay", "1", "--max-time", "5", "http://127.0.0.1:8080/healthz"], check=True)
    subprocess.run(["bash", str(root / "deploy/ovh/check.sh")], check=True)
    marker = settings.parent / "release-directory"
    marker.write_text(str(root) + "\n", encoding="utf-8", newline="\n")
    policy = settings.parent / "profile-only-data-converted"
    if policy.is_file():
        (settings.parent / "profiles-only-backup").write_bytes(policy.read_bytes())
    print("Private proxy and application checks passed. Child/contact data is unchanged; DNS/HTTPS are next.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path.cwd())
    parser.add_argument("--restart-and-check", action="store_true", help="Recreate only Nginx and finish private application checks")
    arguments = parser.parse_args()
    root = arguments.root.resolve()
    changed = patch(root)
    print("Nginx gateway network added; configuration/checksum updated." if changed else "Nginx network configuration is already correct.")
    if arguments.restart_and_check:
        restart_and_check(root, Path(os.environ.get("APLUS_SETTINGS_FILE", "/etc/apluskids/settings.env")))
