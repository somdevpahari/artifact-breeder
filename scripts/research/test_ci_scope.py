"""Standard-library checks for research and application CI routing."""
from pathlib import Path
import runpy
import subprocess
import unittest


scope = runpy.run_path(str(Path(__file__).with_name("ci_scope.py")))["full_check"]
note = "docs/development/v0.3.5/dev25/ACCEPTANCE.md"


class ScopeTest(unittest.TestCase):
    def test_review_pr(self):
        def compare(revision):
            self.assertEqual(revision, "abc..HEAD")
            return [note, "docs/EVIDENCE.md"]
        self.assertFalse(scope("pull_request", "refs/pull/1/merge", "abc", "main", compare))

    def test_r2_document_checks(self):
        folder = "docs/development/v0.3.5/dev26/r2/"
        paths = [folder + f for f in ("AB26-R2.md", "design.json", "REVIEW_RESPONSE.md",
                                      "verify_revision.py", "test_revision.py")]
        self.assertFalse(scope("push", "refs/heads/research/a", "old", "main", lambda _: paths))
        for code in ("src/core/physics.ts", folder + "runner.py"):
            self.assertTrue(scope("push", "refs/heads/research/a", "old", "main",
                                  lambda _: paths + [code]))

    def test_r3_methods_only(self):
        directory = "docs/development/v0.3.5/dev26/r3/"
        files = [directory + f for f in ("AB26-R3.md", "design.json", "REVIEW_RESPONSE.md",
                                          "verify_revision.py", "test_revision.py")]
        for event in ("pull_request", "push"):
            self.assertFalse(scope(event, "refs/heads/research/a", "old", "main", lambda _: files))
            for code in ("src/core/physics.ts", directory + "runner.py"):
                self.assertTrue(scope(event, "refs/heads/research/a", "old", "main",
                                      lambda _: files + [code]))

    def test_r4_documents(self):
        directory = "docs/development/v0.3.5/dev26/r4/"
        files = [directory + f for f in ("AB26-R4.md", "design.json", "REVIEW_RESPONSE.md",
                                          "verify_revision.py", "test_revision.py")]
        for event in ("push", "pull_request"):
            self.assertFalse(scope(event, "refs/heads/research/a", "old", "main", lambda _: files))
            for extra in ("package-lock.json", directory + "reader.py", "src/core/physics.ts"):
                self.assertTrue(scope(event, "refs/heads/research/a", "old", "main",
                                      lambda _: files + [extra]))

    def test_first_push(self):
        def compare(revision):
            self.assertEqual(revision, "refs/remotes/origin/main...HEAD")
            return [note, "docs/development/v0.3.5/dev26/slots.csv"]
        self.assertFalse(scope("push", "refs/heads/research/demo", "0"*40, "main", compare))

    def test_mixed_and_unknown(self):
        for path in ("src/core/physics.ts", "tests/simulation.ts", "package-lock.json",
                     "docs/development/v0.3.5/dev26/other.py", "new\nfile"):
            with self.subTest(path=path):
                self.assertTrue(scope("push", "refs/heads/main", "old", "main",
                                      lambda _: [note, path]))

    def test_ambiguous(self):
        def missing(_):
            raise subprocess.CalledProcessError(1, "git")
        for compare in (missing, lambda _: []):
            self.assertTrue(scope("push", "refs/heads/a", "old", "main", compare))

    def test_tags_and_manual_run(self):
        self.assertFalse(scope("push", "refs/tags/research/topic/v1", None, "main", None))
        self.assertTrue(scope("push", "refs/tags/v0.3.4", None, "main", None))
        self.assertTrue(scope("workflow_dispatch", "refs/heads/main", None, "main", None))


if __name__ == "__main__":
    unittest.main()
