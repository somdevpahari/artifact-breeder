"""Synthetic counterexamples and file mutations for the AB26-R3 text only."""
import csv
from hashlib import sha256
import itertools
import json
import math
from pathlib import Path
import runpy
import shutil
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent
CHECK = runpy.run_path(str(ROOT / "verify_revision.py"))["verify"]
SPEC = json.loads((ROOT / "design.json").read_bytes())
D = SPEC["decision"]
RULE = SPEC["clarifications"]
EVENT = SPEC["events"]
with (ROOT.parent / "slots.csv").open(newline="") as f:
    PRIMARY = [r for r in csv.DictReader(f) if r["role"] == "PRIMARY_ON"]


def synthetic_panel(*cells, blocked=False):
    """Fixture only. Unspecified cells and other screens are assumed to pass.

    Each explicit cell has three preassigned classes (or sets of invalidities).
    This small truth table has no access to measurements or mechanical records.
    """
    if any(len(row) != 3 for row in cells):
        raise ValueError("fixture cell needs B, T and I")
    outcomes = cells
    allowed = set(D["noncompletion_causes_only"])
    if blocked or any(v in ("MISSING", "NOT RUN") for row in outcomes for v in row):
        return D["priority"][0]
    if any(all(v == "FAIL" for v in row) for row in outcomes):
        return D["priority"][1]
    if any(all(v == "FAIL" or (isinstance(v, set) and v and v <= allowed) for v in row)
           for row in outcomes):
        return D["priority"][2]
    if any(v != "PASS" for row in outcomes for v in row):
        return D["priority"][3]
    return "SUPPORTED"


class ReviewExamples(unittest.TestCase):
    def test_n1_fall_with_drift(self):
        self.assertEqual(RULE["N1"]["count"], "all_invalidating_reasons_only")
        self.assertEqual(RULE["N1"]["report_separately"], ["mission_failures", "uncertainties"])
        invalid, fail, uncertain = {"settle_drift"}, {"attachment", "finish"}, {"marked_gap"}
        self.assertEqual(synthetic_panel([invalid]*3), "MISSION NOT COMPLETED")
        self.assertEqual(synthetic_panel([invalid | fail | uncertain]*3), "INCONCLUSIVE")
        self.assertEqual(synthetic_panel(["FAIL"]*3), "CRITERION NOT MET")
        for order in itertools.permutations([[invalid]*3, ["FAIL"]*3, ["UNRESOLVED"]*3]):
            self.assertEqual(synthetic_panel(*order), "CRITERION NOT MET")

    def test_n1_unknown_and_additional_invalidities(self):
        self.assertTrue(RULE["N1"]["each_invalid_set_nonempty"])
        for extra in ("depth", "setup", "capture", "unknown", "below_floor"):
            self.assertEqual(synthetic_panel([{"settle_drift", extra}, "FAIL", "FAIL"]), "INCONCLUSIVE")
        self.assertEqual(synthetic_panel([set(), "FAIL", "FAIL"]), "INCONCLUSIVE")
        self.assertEqual(RULE["N1"]["below_floor_also_implies"], "depth")

    def test_n1_all_review_mixes(self):
        invalid = ["settle_drift", "pin_gap", "speed", "depth", "capture"]
        other = ["attachment", "finish", "posture", "support", "missing_support", "shallow_depth"]
        allowed = set(D["noncompletion_causes_only"])
        total = eligible = split = 0
        for mask in itertools.product((False, True), repeat=11):
            a = set(itertools.compress(invalid, mask[:5]))
            b = set(itertools.compress(other, mask[5:]))
            if not a:
                continue
            total += 1
            eligible += a <= allowed
            split += (a <= allowed) != ((a | b) <= allowed)
        self.assertEqual((total, eligible, split), (1984, 448, 441))

    def test_n2_front_at_spawn_and_s(self):
        limit = SPEC["mission"]["start_front_max_m"] + SPEC["mission"]["eps_m_or_rad"]
        self.assertEqual(RULE["N2"]["breach"], "strictly_above_limit_plus_e")
        self.assertEqual([v > limit for v in (1.98, limit, math.nextafter(limit, math.inf))],
                         [False, False, True])
        self.assertEqual(EVENT[RULE["N2"]["k0"]], ["INVALID", "halt"])
        self.assertEqual(EVENT[RULE["N2"]["S_after_correct_setup"]],
                         ["INVALID", "continue_if_other_checks_permit"])
        self.assertIn("settle_front", D["noncompletion_causes_only"])
        self.assertEqual(RULE["N2"]["intermediate_front_only"], "no_effect")

    def test_n2_d004_and_scope(self):
        p = PRIMARY[1]
        self.assertEqual((p["slot"], p["assembly"], p["setting"]), ("D004", "L", "B"))
        # With exact repeats, one invalid and both other settings passing,
        # neither unanimous failure nor three noncompletions is possible.
        self.assertEqual(synthetic_panel([{"settle_front"}, "PASS", "PASS"]), "INCONCLUSIVE")
        self.assertEqual(synthetic_panel([{"settle_front"}]*3), "MISSION NOT COMPLETED")
        self.assertEqual(synthetic_panel([{"setup"}, "PASS", "PASS"], blocked=True), "NO FINDING")
        self.assertFalse(SPEC["quality_checks"]["decision_uses_mission_success"])
        self.assertEqual(sum(r["slot"] < "D096" for r in PRIMARY), 71)

    def test_n3_abort_versus_verified_rejection(self):
        self.assertEqual(EVENT["claim_without_verified_settlement"], ["MISSING", "halt", "permanent"])
        self.assertTrue(RULE["N3"]["fault_settlement_requires_evidence"])
        self.assertEqual(EVENT["settled_capture_contradiction"], ["INVALID", "halt", "presume_shared"])

    def test_n3_power_loss_after_final_byte(self):
        for field in ("receipt_sufficient", "complete_bytes_sufficient", "late_settlement", "retry"):
            self.assertIs(RULE["N3"][field], False)
        self.assertEqual(EVENT["no_claim"][0], "NOT RUN")
        self.assertEqual(EVENT["backup_failure_after_settlement"], ["retain", "halt"])

    def test_n3_last_primary_each_panel(self):
        ends = {(r["design"], r["friction"]): r["slot"] for r in PRIMARY}
        self.assertEqual(sorted(ends.values()), ["D054", "D060", "D090", "D096"])
        self.assertEqual(synthetic_panel(["PASS", "PASS", "MISSING"]), "NO FINDING")
        self.assertEqual(synthetic_panel(["PASS", "PASS", {"capture"}]), "INCONCLUSIVE")
        self.assertEqual(D["primary_per_panel"], 18)

    def test_n4_d096_scope(self):
        self.assertEqual(PRIMARY[-1]["slot"], "D096")
        self.assertEqual(RULE["N4"]["unknown_or_shared"], ["halt", "NO FINDING", "NOT RESOLVED"])
        self.assertEqual(RULE["N4"]["localization"], "written_hash_linked_raw_audit_of_all_exposed_records")
        fault = ["PASS", "PASS", {"capture"}]
        panels = [[], [], [], [fault]]
        self.assertEqual([synthetic_panel(*p, blocked=True) for p in panels], ["NO FINDING"]*4)
        self.assertEqual([synthetic_panel(*p) for p in panels], ["SUPPORTED"]*3 + ["INCONCLUSIVE"])
        self.assertEqual(RULE["N4"]["new_fault_after_settlement"], "retain_label_quarantine_panel")
        self.assertFalse(RULE["N4"]["can_resume_automatically"])

    def test_n4_gate_and_prefix(self):
        self.assertTrue(RULE["N4"]["applies_to_proven_prefix_fault"])
        self.assertEqual(RULE["N4"]["gate_slot_fault"], "permanent_gate_failure")
        self.assertTrue(RULE["N4"]["local_only_after_gate"])
        post = [p for p in PRIMARY if p["slot"] > "D036"]
        self.assertEqual((len(post), sum(r["slot"] >= "D054" for r in post)), (60, 43))

    def test_optional_support_diagnostic(self):
        # Pure arithmetic. This asserts no dynamics or contact feasibility.
        positive = 123 * 2 + 287
        self.assertLess(positive * .1 / 2048, .25)
        q = 2048 / positive
        self.assertGreater(q / 2, 1)
        native = positive / 2048
        common = (123 + 287) / 1024
        self.assertEqual((native, common), (0.26025390625, 0.400390625))
        self.assertEqual(D["support_spread_clock_hz"], 960)
        self.assertIn("native_support_spreads", SPEC["diagnostic_only"])
        self.assertGreater(native - .25, 0)
        self.assertLess(native - .25, D["margin_factor"] * (common - native))


class Integrity(unittest.TestCase):
    def test_reviewed_grid(self):
        self.assertEqual(CHECK()["inherited_grid"]["matched_pairs"], 36)

    def changed(self, edit, error, refresh=False):
        # Simulate honest refresh of file pins without changing rule assertions.
        with TemporaryDirectory() as t:
            folder = Path(t) / "r3"
            folder.mkdir()
            for name in SPEC["parent"]["relative_files"]:
                shutil.copyfile(ROOT.parent / name, folder.parent / name)
            shutil.copytree(ROOT.parent / "r2", folder.parent / "r2")
            spec = json.loads((ROOT / "design.json").read_bytes())
            text = (ROOT / "AB26-R3.md").read_text(encoding="utf8")
            changed_text = edit(spec, text) or text
            self.assertTrue(changed_text != text or spec != SPEC)
            raw = changed_text.encode()
            digest = sha256(raw).hexdigest()
            (folder / "AB26-R3.md").write_bytes(raw)
            spec["protocol_text_sha256"] = digest
            design = (json.dumps(spec, indent=2) + "\n").encode()
            (folder / "design.json").write_bytes(design)
            pins = dict(DESIGN=sha256(design).hexdigest(), PROTOCOL=digest) if refresh else {}
            with patch.dict(CHECK.__globals__, pins), self.assertRaisesRegex(ValueError, error):
                CHECK(folder)

    def test_eight_r2_edits(self):
        edits = [
            lambda s, t: s["added_cargo_kg"].update(L=2),
            lambda s, t: s["proposed_screens"].update(max_still_m_s=.2),
            lambda s, t: s["proposed_screens"].update(rear_margin_and_progress_agreement_m=.5),
            lambda s, t: t.replace("≤ 0.050 m within", "≤ 0.500 m within"),
            lambda s, t: s["mechanics"]["native_guards"].update(pin_gap_grace_m=1e-10),
            lambda s, t: s.update(authorized_trials=96),
            lambda s, t: s["support"].update(include_chassis=False),
            lambda s, t: s["mission"].update(settle_abs_com_m=.5)]
        for i, edit in enumerate(edits):
            with self.subTest(edit=i):
                self.changed(edit, "design.json")

    def test_refreshed_margin_edit(self):
        self.changed(lambda s, t: t.replace("Require m > 2D", "Require m > D"), "09a /", True)

    def test_refreshed_priority_edit(self):
        self.changed(lambda s, t: t.replace("| 2   CRITERION", "| 3   CRITERION")
                     .replace("| 3   MISSION", "| 2   MISSION"), "priority", True)

    def test_refreshed_mixed_cause_edit(self):
        self.changed(lambda s, t: t.replace("excludes that cell from row 3",
                                           "does not affect row 3"), "09 /", True)

    def test_refreshed_n2_n3_n4_edits(self):
        for old, new, section in (("front > 1.98", "front ≥ 1.98", "04 /"),
                                  ("Never settle later", "May settle later", "10 /"),
                                  ("is shared until isolated", "is local until disproved", "10a /")):
            with self.subTest(clause=old):
                self.changed(lambda s, t: t.replace(old, new), section, True)


if __name__ == "__main__":
    unittest.main(verbosity=2)
