"""Verify the AB26-R2 review inputs. No study implementation or trial entry point."""
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
# Trusted only when this file is taken from the reviewed commit or checked packet.
# Do not regenerate these pins from local input during verification.
DESIGN = "4b7987e7300ff86ab05f29e6374b960122aa472faad412d920a50b8a56def419"
PROTOCOL = "0fc049622e5bf0dcae359c2d1504e4199d8c7c7acdfb464ff42b59271484ac2a"


def require(ok, field):
    if not ok:
        raise ValueError("AB26-R2 verification failed for " + field)


def check_file(path, digest):
    require(path.is_file() and not path.is_symlink(), path.name)
    raw = path.read_bytes()
    require(sha256(raw).hexdigest() == digest, str(path))
    return raw


def verify(root):
    # Pin the JSON and the text independently. Editing an embedded hash is insufficient.
    spec = json.loads(check_file(root / "design.json", DESIGN))
    check_file(root / "AB26-R2.md", PROTOCOL)
    require(spec["protocol_text_sha256"] == PROTOCOL, "text reference")
    require(spec["protocol"] == "AB26-R2" and spec["status"] == "DRAFT_ONLY"
            and spec["authorized_trials"] == 0 and spec["activated"] is False
            and not spec["permissions"]["implementation"]
            and not spec["permissions"]["activation"], "authorization")
    parent = root.parent
    for name, digest in spec["parent"]["relative_files"].items():
        check_file(parent / name, digest)
    prior = json.loads((parent / "design.json").read_bytes())
    for field, value in prior.items():
        if field in ("protocol", "protocol_text_sha256"):
            continue
        if isinstance(value, dict):
            require(all(spec[field][k] == v for k, v in value.items()), field)
        else:
            require(spec[field] == value, field)
    require(spec["mechanics"]["native_guards"]["pin_gap_grace_m"] == 0, "pin guard")
    require(spec["decision"]["margin_limits"] == dict(
        F_m=0, support_fraction=0.25, clipped_mean=0.25, upright_fraction=0.90
    ), "four distinct margin thresholds")
    # Run only the pinned old schedule checker. Its internal hashes alone never certify R2.
    data = json.loads(subprocess.check_output(
        [sys.executable, "-I", "-B", str(parent / "verify_draft.py")]
    ))
    require(data["matched_pairs"] == 36 and data["mechanical_runs_started"] == 0,
            "grid identity")
    return {"draft": spec["protocol"], "design_sha256": DESIGN,
            "text_sha256": PROTOCOL, "scope": "document integrity and unchanged grid",
            "implementation_approved": False, "authorized_trials": 0,
            "inherited_grid": data}


if __name__ == "__main__":
    print(json.dumps(verify(HERE), indent=2))
