"""Static AB26-R3 review checks. No mechanical data reader, scoring or execution."""
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import sys

HERE = Path(__file__).resolve().parent
DESIGN = "8c7a2d6833ec7138e460c68985f414cc88098538700b61412005c1a03a210728"
PROTOCOL = "1609c88261c339f214bce0b5d9f0075dff9f85585ce275fcfe404691e76bb875"
PARENT_DESIGN = "4b7987e7300ff86ab05f29e6374b960122aa472faad412d920a50b8a56def419"
PARENT_CHECK = "129a8a69171e1f20dbf1de61f26eecaec809724cf092401bd7d35739df5130d4"
CAUSES = ["settle_drift", "settle_front", "pin_gap", "speed", "spin", "nonfinite"]


def require(ok, label):
    if not ok:
        raise ValueError("AB26-R3 check failed for " + label)


def read(path, expected):
    require(path.is_file() and not path.is_symlink(), path.name)
    b = path.read_bytes()
    require(sha256(b).hexdigest() == expected, path.name)
    return b


def check_clauses(text, spec):
    # Check the actual rows and wording which the R2 reviewer found vulnerable.
    # This is a narrow regression check, not an interpretation of arbitrary prose.
    sections = {part.split()[0]: part for part in text.split("\n## ")[2:]}

    def expect(section, *phrases):
        for phrase in phrases:
            require(sections[section].count(phrase) == 1, section + " / " + phrase)

    decision = spec["decision"]
    titles = ["NO FINDING", "CRITERION NOT MET", "MISSION NOT COMPLETED",
              "INCONCLUSIVE", "SUPPORTED or INCONCLUSIVE"]
    rows = re.findall(r"^\| (\d+)   ([^|]+?) \| ", sections["09"], flags=re.M)
    require(rows == [(str(i), title) for i, title in enumerate(titles, 1)], "priority")
    require(decision["priority"] == titles[:4] + ["SUPPORTED_if_all_screens_else_INCONCLUSIVE"],
            "design priority")
    require(decision["margin_factor"] == 2 and decision["margin_relation"] == "strictly_greater",
            "factor")
    expect("09a", "Require m > 2D for every row.", "Equality fails even at zero spread.",
           "Also report D on native support as a diagnostic only.")
    expect("09b", "≤ 0.050 m within each arm.", "The separate m > 2D test decides feasibility only.")
    require(decision["noncompletion_causes_only"] == CAUSES, "allowed invalidities")
    expect("09", "For row 3 count only the reasons that independently make a record INVALID.",
           "Keep mission failures and uncertainty flags separate. Neither disqualifies a cell.",
           "a nonempty set limited to " + ", ".join(CAUSES[:-1]) + " or verified native nonfinite.",
           "Any other invalidating reason, including depth, setup, capture or an unknown cause, excludes that cell from row 3.")
    expect("04", "front ≤ 1.98 + e m. A breach is a setup mismatch.",
           "After correct setup, front > 1.98 + e m at S is INVALID with cause settle_front.",
           "Both are INVALID. Neither alone halts collection.")
    expect("10", "MISSING and halt, even after a recorder self-abort or a complete write.",
           "Never settle later, rerun or replace.", "INVALID and halt for setup mismatch",
           "below_floor implies depth and cannot qualify for row 3.")
    expect("10a", "presume any proven integrity contradiction is shared until isolated under §10b.")
    expect("10b", "Recovery may inspect that entry but never create or finish it.",
           "Even evidence in an unsettled prefix counts.", "Report NO FINDING and NOT RESOLVED.",
           "To isolate a post-gate fault, append a written, hash-linked audit of the raw bytes.",
           "A gate-slot contradiction always fails the gate.")


def verify(root=HERE):
    spec = json.loads(read(root / "design.json", DESIGN))
    text = read(root / "AB26-R3.md", PROTOCOL).decode()
    require(spec["protocol"] == "AB26-R3" and spec["protocol_text_sha256"] == PROTOCOL,
            "text binding")
    r2 = root.parent / "r2"
    link = spec["r2_review"]
    require(link["verdict"] == "REVISE" and link["draft"] == "AB26-R2", "review")
    require(link["files"]["verify_revision.py"] == PARENT_CHECK, "parent checker")
    prior = json.loads(read(r2 / "design.json", PARENT_DESIGN))
    for name, digest in link["files"].items():
        require(Path(name).name == name, "parent filename")
        read(r2 / name, digest)
    # Recognize exactly the intended exceptions to the R2 design.
    changes = {"protocol", "protocol_text_sha256", "events", "decision"}
    for name, value in prior.items():
        if name not in changes:
            require(spec[name] == value, "inherited " + name)
    require(spec["decision"] == dict(prior["decision"], noncompletion_causes_only=CAUSES),
            "inherited decision")
    require(spec["status"] == "DRAFT_ONLY" and spec["authorized_trials"] == 0
            and spec["activated"] is False and spec["permissions"]["implementation"] is False
            and spec["permissions"]["activation"] is False, "permissions")
    check_clauses(text, spec)
    # The pinned parent in turn verifies the R1 materials and checks the grid.
    parent = json.loads(subprocess.check_output(
        [sys.executable, "-I", "-B", str(r2 / "verify_revision.py")]))
    grid = parent["inherited_grid"]
    require(parent["design_sha256"] == PARENT_DESIGN and grid["matched_pairs"] == 36
            and grid["mechanical_runs_started"] == 0, "ancestry")
    return dict(draft=spec["protocol"], design_sha256=DESIGN, text_sha256=PROTOCOL,
                scope="draft inputs, selected clauses and inherited schedule",
                implementation_approved=False, authorized_trials=0, inherited_grid=grid)


if __name__ == "__main__":
    print(json.dumps(verify(), indent=2))
