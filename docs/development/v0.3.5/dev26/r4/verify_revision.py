"""Check AB26-R4 against the reviewed R3 and its exact schedule, without a world."""
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
PROTOCOL = "d4094a9e58a62871f5388cbdbbdf4b65203a1adcfc888e299d750c56401cadf4"
DESIGN = "d8955c9ddc47e0ea768b8a8b97f49e129c7b111bc6040e3fd781761150607991"
R3_TEXT = "1609c88261c339f214bce0b5d9f0075dff9f85585ce275fcfe404691e76bb875"
R3_DESIGN = "8c7a2d6833ec7138e460c68985f414cc88098538700b61412005c1a03a210728"
R3_CHECKER = "a36da059acd7fd80f9cb42939073501d5892100d3f2dc5b8955a80dcee63f11c"

# These additions use the existing N4 action, after the custody decision.
TRIGGERS = ("recomputed_class_or_screen_disagrees", "mount_error_above_limit",
            "impossible_attachment_load")
N4 = dict(recompute="same_evidence_and_frozen_rules",
          comparison_reference="recorded_decisions_before_independent_review",
          disagreement="late_contradiction_preserve_both",
          screen_disagreement_even_if_class_agrees=True,
          numeric_difference_alone_triggers=False,
          off_mission_or_support_class=False,
          mount_error="translation_or_principal_rotation_strictly_above_mount_tolerance_plus_e",
          credible_attachment_contact_alone="mission_failure",
          interruption_or_backup_failure_alone="local",
          max_distinct_fault_slots_for_localization=1,
          aggregate_disagreement="suspend_until_attributed",
          gate_input_alone_proves_gate_fault=False)


def require(ok, label):
    if not ok:
        raise ValueError("AB26-R4 verification failed for " + label)


def read(file, expected):
    require(file.is_file() and not file.is_symlink(), file.name)
    data = file.read_bytes()
    require(sha256(data).hexdigest() == expected, file.name)
    return data


def rules(text):
    return text[text.index("## 01   "):text.index("## 12   ")]


def check_delta(old, new, old_text, new_text):
    """Allow only the specified changes to the parent design and sections 01 to 11."""
    expected = deepcopy(old)
    expected.update(protocol="AB26-R4", protocol_text_sha256=PROTOCOL)
    for key in TRIGGERS:
        expected["events"][key] = ["integrity_contradiction", "halt", "presume_shared"]
    expected["clarifications"]["N4"].update(N4)
    # JSON serialization also distinguishes a Boolean from zero or one.
    current = {k: v for k, v in new.items() if k != "r3_review"}
    require(json.dumps(current, sort_keys=True) == json.dumps(expected, sort_keys=True),
            "design changes outside N4")

    # Compare unchanged paragraphs to R3 directly, particularly gate eligibility,
    # quarantine and the audit requirement. Limit insertions to the two named sites.
    before = rules(old_text).split("\n\n")
    after = rules(new_text).split("\n\n")
    first = before.index("### How far a fault reaches") + 1
    require(len(after) == len(before) + 3 and before[:first] == after[:first],
            "inherited methods")
    require(after[first+3:first+5] == before[first+1:first+3] and
            after[first+6:] == before[first+3:], "inherited isolation and gate clauses")
    start, added, action = after[first:first+3]
    require(before[first] == start.split(" The same rule covers ")[0] + " " +
            action.replace("local, including a torn final step or damaged backup copy.", "local."),
            "existing triggers and action")
    require(start.endswith(
        "The same rule covers a recomputed class or applicable decision screen that differs "
        "from the recorded result, a mount translation or principal rotation error above the "
        "§04 limit, or an impossible attachment load under §05."), "three triggers")
    require(added == (
        "Compare the same evidence under the same frozen rules against the original decisions "
        "recorded before independent review. A changed screen counts even if the class agrees. "
        "Preserve both results. Treat a disagreement as a late contradiction before applying "
        "any resulting suspension. A change of raw value alone does not trigger this clause. "
        "OFF has no mission or support label. Credible plate or cargo contact remains a mission "
        "failure. It alone does not establish a fault."), "comparison basis")
    require(after[first+5] == (
        "Apply the one-slot limit to all contradictions together. Faults in two different slots "
        "keep all findings suspended even if individually explained. A disputed multi-slot "
        "screen suspends all findings until the source is isolated. A gate input alone does "
        "not prove a gate-slot fault."), "joint scope")
    require("recompute all quantities, classes and applicable screens" in new_text and
            "Apply §10b to disagreements." in new_text and
            "Acceptance permits planning only." in new_text, "review scope")


def verify(root=HERE):
    data = json.loads(read(root / "design.json", DESIGN))
    text = read(root / "AB26-R4.md", PROTOCOL).decode()
    prior = root.parent / "r3"
    link = data["r3_review"]
    require(link["verdict"] == "REVISE" and link["draft"] == "AB26-R3", "parent review")
    require(set(link["files"]) == {"AB26-R3.md", "design.json", "verify_revision.py",
                                  "test_revision.py", "REVIEW_RESPONSE.md"}, "parent roster")
    require(link["files"]["verify_revision.py"] == R3_CHECKER, "parent checker")
    for name, digest in link["files"].items():
        read(prior / name, digest)
    check_delta(json.loads(read(prior / "design.json", R3_DESIGN)), data,
                read(prior / "AB26-R3.md", R3_TEXT).decode(), text)
    # Only execute the pinned, document-only parent checker.
    parent = json.loads(subprocess.check_output(
        [sys.executable, "-I", "-B", str(prior / "verify_revision.py")]))
    require(parent["design_sha256"] == R3_DESIGN and parent["text_sha256"] == R3_TEXT,
            "parent identity")
    return dict(draft=data["protocol"], design_sha256=DESIGN, text_sha256=PROTOCOL,
                scope="N4 draft clauses and inherited grid only",
                implementation_approved=data["permissions"]["implementation"],
                authorized_trials=data["authorized_trials"], inherited_grid=parent["inherited_grid"])


if __name__ == "__main__":
    print(json.dumps(verify(), indent=2))
