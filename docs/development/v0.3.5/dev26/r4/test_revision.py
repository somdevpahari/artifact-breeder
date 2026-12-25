"""Static draft checks and synthetic outcomes only. No recorder or world reader."""
import csv
from hashlib import sha256
import json
import math
from pathlib import Path
import runpy
import shutil
import tempfile
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
VERIFY = runpy.run_path(str(HERE / "verify_revision.py"))["verify"]
SPEC = json.loads((HERE / "design.json").read_bytes())
N4 = SPEC["clarifications"]["N4"]
with (HERE.parent / "slots.csv").open(newline="") as f:
    SLOTS = {r["slot"]: r for r in csv.DictReader(f)}
PRIMARY = {s: (r["design"], r["friction"]) for s, r in SLOTS.items()
           if r["role"] == "PRIMARY_ON"}
PANELS = [("g3-05", "0.90"), ("g4-02", "0.90"), ("g3-05", "0.80"), ("g4-02", "0.80")]
GATE = set(list(SLOTS)[:SPEC["quality_checks"]["first_block_slots"]])
NONE = ["NO FINDING"] * 4
CHANGE = "recomputed_class_or_screen_disagrees"
MOUNT = "mount_error_above_limit"
LOAD = "impossible_attachment_load"


def scope_example(trigger, affected, *, isolated=False, known_at_settlement=False,
                  completed_through="D096", missing=False):
    """Small truth table for the review's otherwise favorable synthetic panels.

    Inputs are already identified contradictions, never simulated values.
    'isolated' means a successful audit, not merely one observed occurrence.
    """
    if SPEC["events"][trigger] != ["integrity_contradiction", "halt", "presume_shared"]:
        raise ValueError("unknown policy for example")
    slots = set(affected)
    if (not isolated or not slots or slots & GATE or
            len(slots) > N4["max_distinct_fault_slots_for_localization"]):
        return [N4["unknown_or_shared"][1]] * len(PANELS)
    slot, = slots
    result = ["SUPPORTED" if max(k for k in PRIMARY if PRIMARY[k] == p) <= completed_through
              else "NO FINDING" for p in PANELS]
    index = PANELS.index(PRIMARY[slot])
    if missing or not known_at_settlement:
        result[index] = "NO FINDING"
    elif result[index] == "SUPPORTED":
        # A single settled INVALID, all 17 others PASS.
        result[index] = "INCONCLUSIVE"
    return result


class ReviewCases(unittest.TestCase):
    def test_d096_independent_class_reversal(self):
        self.assertEqual(PRIMARY["D096"], PANELS[3])
        self.assertEqual(N4["disagreement"], "late_contradiction_preserve_both")
        self.assertEqual(N4["unknown_or_shared"], ["halt", "NO FINDING", "NOT RESOLVED"])
        self.assertEqual(scope_example(CHANGE, ["D096"]), NONE)
        self.assertEqual(scope_example(CHANGE, ["D096"], isolated=True),
                         ["SUPPORTED"] * 3 + ["NO FINDING"])
        self.assertEqual(N4["new_fault_after_settlement"], "retain_label_quarantine_panel")

    def test_gate_disagreement_is_permanent(self):
        self.assertEqual(N4["gate_slot_fault"], "permanent_gate_failure")
        self.assertEqual(PRIMARY["D004"], PANELS[0])
        self.assertEqual(len(GATE), 36)
        self.assertEqual([SLOTS[s]["role"] for s in ("D004", "D005", "D006")],
                         ["PRIMARY_ON", "REPEAT_ON", "TWIN_OFF"])
        self.assertFalse(N4["off_mission_or_support_class"])
        for s in GATE:  # For OFF only consider an applicable common-state screen.
            self.assertEqual(scope_example(CHANGE, [s], isolated=True), NONE)

    def test_change_of_screen_alone(self):
        self.assertTrue(N4["screen_disagreement_even_if_class_agrees"])
        self.assertEqual(N4["comparison_reference"], "recorded_decisions_before_independent_review")
        self.assertFalse(N4["numeric_difference_alone_triggers"])
        self.assertFalse(N4["gate_input_alone_proves_gate_fault"])
        self.assertEqual(N4["aggregate_disagreement"], "suspend_until_attributed")
        self.assertEqual(scope_example(CHANGE, []), NONE)

    def test_binary64_one_step(self):
        # Freeze rounded projections u and v so that this arithmetic test is
        # independent of the host trig library. Review box, plate, cargo in order.
        cases = [(3.2000049996749977, "0x1.70a3d7028251bp-3", "0x1.4f8b588bde144p-18"),
                 (3.2000009996749994, "0x1.70a3d7028251bp-3", "0x1.0c6f7a097e769p-20"),
                 (3.1700009998925, "0x1.33333332f13abp-3", "0x1.0c6f7a0b4ba1bp-20")]
        m = SPEC["mission"]
        limit = (m["finish_plane_m"] + m["finish_margin_m"]) - m["eps_m_or_rad"]
        for x, u_hex, v_hex in cases:
            u, v = float.fromhex(u_hex), float.fromhex(v_hex)
            self.assertEqual(x - (u + v), limit)
            self.assertEqual((x - u) - v, math.nextafter(limit, -math.inf))

    def test_d070_mount_violation(self):
        m = SPEC["mission"]
        boundary = m["mount_tolerance_m_or_rad"] + m["eps_m_or_rad"]
        self.assertEqual(N4["mount_error"],
                         "translation_or_principal_rotation_strictly_above_mount_tolerance_plus_e")
        self.assertEqual([v > boundary for v in (boundary, math.nextafter(boundary, math.inf))],
                         [False, True])
        self.assertEqual(PRIMARY["D070"], PANELS[3])
        self.assertEqual(SLOTS["D070"]["assembly"], "L")
        self.assertEqual(scope_example(MOUNT, ["D070"], completed_through="D070"), NONE)
        self.assertEqual(scope_example(MOUNT, ["D070"], isolated=True, known_at_settlement=True,
                                       completed_through="D070"), ["SUPPORTED"]*2 + ["NO FINDING"]*2)

    def test_impossible_load_and_credible_contact(self):
        self.assertEqual(N4["credible_attachment_contact_alone"], "mission_failure")
        self.assertEqual(scope_example(LOAD, ["D096"], known_at_settlement=True), NONE)
        self.assertEqual(scope_example(LOAD, ["D096"], isolated=True, known_at_settlement=True),
                         ["SUPPORTED"]*3 + ["INCONCLUSIVE"])
        self.assertEqual(scope_example(LOAD, ["D096"], isolated=True, missing=True),
                         ["SUPPORTED"]*3 + ["NO FINDING"])

    def test_all_primary_locations(self):
        self.assertEqual(len(PRIMARY), 72)
        for s, p in PRIMARY.items():
            self.assertEqual(scope_example(CHANGE, [s]), NONE)
            local = scope_example(CHANGE, [s], isolated=True)
            self.assertEqual(local.count("NO FINDING"), 4 if s in GATE else 1)
            self.assertEqual(local[PANELS.index(p)], "NO FINDING")

    def test_two_fault_slots_even_in_one_panel(self):
        self.assertEqual(PRIMARY["D070"], PRIMARY["D096"])
        self.assertEqual(scope_example(LOAD, ["D070", "D096"], isolated=True), NONE)
        self.assertEqual(scope_example(CHANGE, ["D054", "D096"], isolated=True), NONE)
        self.assertFalse(N4["can_resume_automatically"])

    def test_interruption_alone(self):
        self.assertEqual(N4["interruption_or_backup_failure_alone"], "local")
        self.assertEqual(SPEC["events"]["backup_failure_after_settlement"], ["retain", "halt"])
        self.assertEqual(SPEC["events"]["claim_without_verified_settlement"],
                         ["MISSING", "halt", "permanent"])


class DraftIntegrity(unittest.TestCase):
    def test_exact_inputs(self):
        result = VERIFY()
        self.assertFalse(result["implementation_approved"])
        self.assertEqual(result["authorized_trials"], 0)
        self.assertEqual(result["inherited_grid"]["matched_pairs"], 36)

    def altered(self, edit, reason, refresh=True):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "protocol"
            shutil.copytree(HERE.parent, root)
            path = root / "r4"
            md = path / "AB26-R4.md"
            spec = path / "design.json"
            data, original = json.loads(spec.read_bytes()), md.read_text(encoding="utf8")
            changed = edit(data, original) or original
            self.assertTrue(changed != original or data != SPEC)
            md.write_bytes(changed.encode())
            data["protocol_text_sha256"] = sha256(md.read_bytes()).hexdigest()
            spec.write_bytes((json.dumps(data, indent=2) + "\n").encode())
            pins = dict(DESIGN=sha256(spec.read_bytes()).hexdigest(),
                        PROTOCOL=data["protocol_text_sha256"]) if refresh else {}
            with patch.dict(VERIFY.__globals__, pins), self.assertRaisesRegex(ValueError, reason):
                VERIFY(path)

    def test_four_r3_text_edits_with_new_pins(self):
        edits = [("> 0.250 + e m in (0,S]", "> 0.500 + e m in (0,S]"),
                 ("one-slot fault in D037 to D096", "one-slot fault in D001 to D096"),
                 ("quarantine that panel as NO FINDING with effects NOT RESOLVED",
                  "keep that panel’s finding"),
                 ("alone cannot establish isolation", "can establish isolation")]
        for before, after in edits:
            with self.subTest(before=before):
                self.altered(lambda d, t: t.replace(before, after), "inherited")

    def test_new_trigger_deletions(self):
        for key in (CHANGE, MOUNT, LOAD):
            with self.subTest(key=key):
                self.altered(lambda d, t: d["events"].__delitem__(key), "design changes")

    def test_new_clauses_with_new_pins(self):
        for phrase, error in (("applicable decision screen", "three triggers"),
                              ("principal rotation error above the §04 limit", "three triggers"),
                              ("impossible attachment load under §05", "three triggers"),
                              ("A changed screen counts even if the class agrees.", "comparison basis"),
                              ("two different slots", "joint scope")):
            with self.subTest(phrase=phrase):
                self.altered(lambda d, t: t.replace(phrase, "omitted"), error)

    def test_earlier_edits_with_new_pins(self):
        for phrase in ("Require m > 2D", "| 2   CRITERION NOT MET |", "excludes that cell from row 3"):
            with self.subTest(phrase=phrase):
                self.altered(lambda d, t: t.replace(phrase, "changed"), "inherited methods")
        self.altered(lambda d, t: d["decision"].update(margin_factor=1), "design changes")
        self.altered(lambda d, t: d["decision"]["priority"].reverse(), "design changes")
        self.altered(lambda d, t: d["decision"]["noncompletion_causes_only"].append("depth"),
                     "design changes")

    def test_no_authorization_by_refresh(self):
        self.altered(lambda d, t: d.update(authorized_trials=96), "design changes")
        self.altered(lambda d, t: d["permissions"].update(implementation=True), "design changes")

    def test_eight_inherited_edits(self):
        edits = [lambda d, t: d["added_cargo_kg"].update(L=2),
                 lambda d, t: d["proposed_screens"].update(max_still_m_s=.2),
                 lambda d, t: d["proposed_screens"].update(rear_margin_and_progress_agreement_m=.5),
                 lambda d, t: t.replace("≤ 0.050 m within", "≤ 0.500 m within"),
                 lambda d, t: d["mechanics"]["native_guards"].update(pin_gap_grace_m=1e-10),
                 lambda d, t: d.update(authorized_trials=96),
                 lambda d, t: d["support"].update(include_chassis=False),
                 lambda d, t: d["mission"].update(settle_abs_com_m=.5)]
        for i, edit in enumerate(edits):
            with self.subTest(index=i):
                self.altered(edit, "design.json", refresh=False)


if __name__ == "__main__":
    unittest.main(verbosity=2)
