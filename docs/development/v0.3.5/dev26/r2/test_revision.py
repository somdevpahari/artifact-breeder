"""Static draft integrity tests and worked arithmetic examples, never a world scorer."""
import csv
import hashlib
import json
import math
from pathlib import Path
import runpy
from shutil import copyfile
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
VERIFY = runpy.run_path(str(HERE / "verify_revision.py"))["verify"]
SPEC = json.loads((HERE / "design.json").read_bytes())


class Integrity(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name) / "r2"
        self.folder.mkdir()
        for name in SPEC["parent"]["relative_files"]:
            copyfile(HERE.parent / name, self.folder.parent / name)
        for name in ("AB26-R2.md", "design.json"):
            copyfile(HERE / name, self.folder / name)

    def edit(self, section, key, value):
        data = json.loads((self.folder / "design.json").read_bytes())
        self.assertNotEqual(data[section][key], value)
        data[section][key] = value
        (self.folder / "design.json").write_text(json.dumps(data, indent=2) + "\n")
        with self.assertRaisesRegex(ValueError, "design.json"):
            VERIFY(self.folder)

    def test_clean_copy(self):
        self.assertEqual(VERIFY(self.folder)["draft"], "AB26-R2")

    def test_stillness(self):
        self.edit("proposed_screens", "max_still_m_s", 0.2)

    def test_endpoint(self):
        self.edit("proposed_screens", "rear_margin_and_progress_agreement_m", 0.5)

    def test_cargo(self):
        self.edit("added_cargo_kg", "L", 2.0)

    def test_rehashed_text(self):
        p = self.folder / "AB26-R2.md"
        original = p.read_text(encoding="utf-8")
        self.assertEqual(original.count("≤ 0.050 m"), 1)
        p.write_text(original.replace("≤ 0.050 m", "≤ 0.500 m"), encoding="utf-8")
        self.edit_at_top_level("protocol_text_sha256", hashlib.sha256(p.read_bytes()).hexdigest())

    def edit_at_top_level(self, key, value):
        f = self.folder / "design.json"
        d = json.loads(f.read_bytes())
        self.assertNotEqual(d[key], value)
        d[key] = value
        f.write_text(json.dumps(d, indent=2) + "\n")
        with self.assertRaisesRegex(ValueError, "design.json"):
            VERIFY(self.folder)

    def test_unrehashed_text(self):
        (self.folder / "AB26-R2.md").write_bytes(b"altered")
        with self.assertRaisesRegex(ValueError, "AB26-R2.md"):
            VERIFY(self.folder)

    def test_permission(self):
        self.edit_at_top_level("authorized_trials", 1)

    def test_factor(self):
        self.edit("decision", "margin_factor", 1)

    def test_missing_metric(self):
        self.edit("decision", "margin_limits", {"F_m": 0})

    def test_order(self):
        self.edit("decision", "priority", list(reversed(SPEC["decision"]["priority"])))

    def test_edited_roster(self):
        p = self.folder.parent / "slots.csv"
        p.write_bytes(p.read_bytes().replace(b"D005", b"D904"))
        with self.assertRaisesRegex(ValueError, "slots.csv"):
            VERIFY(self.folder)


class DecisionExamples(unittest.TestCase):
    """Finite priority and event examples from the review, not a record classifier."""

    def test_order_across_cells(self):
        order = SPEC["decision"]["priority"]
        absent, failed, stopped, uncertain = (
            "NO FINDING", "CRITERION NOT MET", "MISSION NOT COMPLETED", "INCONCLUSIVE")
        for applicable, want in [
            ([failed, absent], absent),       # missing and a three-setting failure
            ([uncertain, failed], failed),   # another cell is unresolved
            ([stopped, failed], failed),     # failure outranks guard noncompletion
            ([uncertain, stopped], stopped), # some separate reader uncertainty
        ]:
            for sequence in (applicable, list(reversed(applicable))):
                self.assertEqual(min(sequence, key=order.index), want)

    def test_causes_must_be_exclusive(self):
        allowed = set(SPEC["decision"]["noncompletion_causes_only"])
        for causes, expected in [
            ({"speed", "pin_gap"}, True), ({"settle_drift"}, True),
            ({"nonfinite"}, True), ({"depth", "pin_gap"}, False),
            ({"recorder", "settle_drift"}, False), (set(), False),
        ]:
            self.assertEqual(bool(causes) and causes <= allowed, expected)

    def test_missingness_and_stop_table(self):
        events = SPEC["events"]
        self.assertEqual(events["external_incomplete"], ["MISSING", "halt"])
        self.assertEqual(events["required_stream_absent"], ["INVALID", "halt"])
        self.assertEqual(events["guard_with_verified_prefix"],
                         ["INVALID", "continue_if_other_checks_permit"])
        self.assertEqual(events["backup_failure_after_settlement"], ["retain", "halt"])
        self.assertEqual(events["marked_partial_gap_after_gate"],
                         ["UNRESOLVED_unless_higher_priority", "continue_if_other_checks_permit"])

    def test_quality_conditions_independent_of_mission(self):
        gate = SPEC["quality_checks"]
        self.assertEqual((gate["triplets"], gate["first_block_slots"]), (12,36))
        self.assertTrue(gate["requires_complete_on_streams"])
        self.assertTrue(gate["exact_native_stops_qualify"])
        self.assertTrue(gate["marked_gap_halts_in_gate"])
        self.assertFalse(gate["decision_uses_mission_success"])
        self.assertTrue(SPEC["decision"]["effect_requires_complete_qa"])

    def test_gate_and_effect_have_separate_screens(self):
        decision = SPEC["decision"]
        self.assertFalse(decision["combined_verdict"])
        self.assertTrue(decision["effect_requires_all_18_pass"])
        self.assertFalse(decision["effect_requires_margin_rule"])
        self.assertTrue(decision["effect_checks_arms_and_paired_differences"])
        self.assertEqual(decision["support_margin"], "smaller_of_native_and_common")

    def test_interference_policy(self):
        assembly = SPEC["mechanics"]
        self.assertNotIn(assembly["mount_layer"], assembly["link_layers_in_part_order"])
        self.assertEqual(assembly["projected_link_overlap"], "report_only")
        self.assertTrue(SPEC["support"]["include_chassis"])
        self.assertFalse(SPEC["support"]["include_attachments"])


class WorkedExamples(unittest.TestCase):
    """Small counterexamples evaluated from numbers, without any trial observations."""

    def test_guard_boundary(self):
        pin = SPEC["mechanics"]["native_guards"]
        x = pin["pin_gap_strictly_above_m"] + pin["pin_gap_grace_m"]
        self.assertEqual(x, 0.020)
        self.assertTrue(math.nextafter(.020, math.inf) > x)
        self.assertTrue(.02000000005 > x)

    def test_margin_examples(self):
        factor = SPEC["decision"]["margin_factor"]
        # F examples in metres and a supported-fraction margin in fraction units.
        for b, t, i, expected in [
            (.010, .005, .012, False), (3.4, 3.1, 3.4, True),
            (2.482, 1.747, 2.482, True), (.03, .01, .03, False),
            (.375, .250, .375, False), (0., 0., 0., False),
        ]:
            with self.subTest(b=b, t=t, i=i):
                self.assertEqual(min(b,t,i) > factor * max(abs(t-b),abs(i-b)), expected)

    def test_panel_extrema_are_global(self):
        # Two cells pass separately, but their panel minimum and maximum fail together.
        self.assertGreater(.02, 2*.001)
        self.assertGreater(1., 2*.1)
        self.assertLessEqual(min(.02, 1.), 2*max(.001, .1))

    def test_opposite_arm_changes(self):
        bound = SPEC["proposed_screens"]["rear_margin_and_progress_agreement_m"]
        self.assertLess(.040, bound)
        self.assertGreater(.040 - (-.040), bound)

    def test_equal_impulse_example(self):
        b = [4., 0., 0., 0.] * 256
        t = [8., 0., 0., 0., 0., 0., 0., 0.] * 256
        common = [math.fsum(t[k:k+2])/2 for k in range(0, len(t), 2)]
        self.assertEqual(common, b)
        self.assertEqual(len(common), SPEC["support"]["compare_bins"])
        for values, want in [(b,.25), (t,.125), (common,.25)]:
            self.assertEqual(sum(q >= .05-1e-12 for q in values)/len(values), want)
            self.assertEqual(math.fsum(min(q,1.) for q in values)/len(values), want)

    def test_native_boundary_must_remain_visible(self):
        native = [2., 0., 0., 0.] * 512
        native_mean = math.fsum(min(1.,v) for v in native)/2048
        common_mean = math.fsum(min(1., math.fsum(native[i:i+2])/2)
                                for i in range(0,2048,2))/1024
        self.assertEqual((native_mean, common_mean), (.25, .5))
        self.assertEqual(min(native_mean,common_mean)-.25, 0)

    def test_missing_upper_bound_and_definite_failure(self):
        # One unread step could change 255 to 256, but never 254 to 256.
        self.assertLess(4*(254 + 1), 1024)
        self.assertEqual(4*(255 + 1), 1024)
        self.assertLess((200+1)/1024, .25-1e-12)

    def test_tilt_repeat_boundary(self):
        bound = SPEC["proposed_screens"]["near_repeat_pairwise_max_rad"]
        self.assertEqual(max([0.,.001,.0002]) - min([0.,.001,.0002]), bound)
        self.assertGreater(.0006 - (-.0006), bound)

    def test_d005_interruption(self):
        with (HERE.parent / "slots.csv").open(newline="") as f:
            rows = list(csv.DictReader(f))
        self.assertEqual(rows[4]["parent_primary"], "D004")
        primaries = [r for r in rows if r["role"]=="PRIMARY_ON"]
        self.assertEqual([r["slot"] for r in primaries if r["slot"] <= "D005"],
                         ["D001", "D004"])
        self.assertEqual(sum(r["slot"] > "D005" for r in primaries), 70)
        self.assertEqual(len(primaries), 72)


if __name__ == "__main__":
    unittest.main(verbosity=2)
