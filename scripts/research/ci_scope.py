"""Route repository checks without running the simulator or importing project code."""
import json
import os
from pathlib import Path
import subprocess


# Only review materials and this workflow's own infrastructure qualify.
# A mixed change, a rename out of the app or an unknown file needs full CI.
REVIEW_FILES = {
    ".github/workflows/ci.yml", "scripts/research/ci_scope.py",
    "scripts/research/test_ci_scope.py", "docs/RESEARCH_WORKFLOW.md",
    "docs/EVIDENCE.md", "AI_USE.md",
    "docs/development/v0.3.5/dev25/ACCEPTANCE.md",
}
DRAFT = "docs/development/v0.3.5/dev26/"
REVIEW_FILES.update(DRAFT + f for f in (
    "AB26-R1.md", "slots.csv", "source.json", "design.json", "verify_draft.py",
))

REVIEW_FILES.update(DRAFT + "r2/" + f for f in (
    "AB26-R2.md", "design.json", "REVIEW_RESPONSE.md", "verify_revision.py", "test_revision.py",
))

REVIEW_FILES.update(DRAFT + "r3/" + f for f in (
    "AB26-R3.md", "design.json", "REVIEW_RESPONSE.md", "verify_revision.py", "test_revision.py",
))

REVIEW_FILES.update(DRAFT + "r4/" + f for f in (
    "AB26-R4.md", "design.json", "REVIEW_RESPONSE.md", "verify_revision.py", "test_revision.py",
))


def full_check(event, ref, base, default_branch, compare):
    if event == "workflow_dispatch":
        return True
    if ref.startswith("refs/tags/"):
        return not ref.startswith("refs/tags/research/")
    if event not in ("pull_request", "push"):
        return True
    if event == "push" and base == "0" * 40:
        # No previous branch tip. Include all changes since the branch forked.
        base = "refs/remotes/origin/" + default_branch
        mode = "..."
    else:
        mode = ".."
    if not base:
        return True
    try:
        files = compare(base + mode + "HEAD")
    except subprocess.CalledProcessError:
        return True
    return not files or not set(files).issubset(REVIEW_FILES)


def changed_files(revision):
    result = subprocess.check_output(
        ["git", "diff", "--name-only", "--no-renames", "-z", revision, "--"]
    )
    return [os.fsdecode(p) for p in result.split(b"\0") if p]


if __name__ == "__main__":
    payload = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
    before = payload.get("pull_request", {}).get("base", {}).get("sha") or payload.get("before")
    full = full_check(os.environ["GITHUB_EVENT_NAME"], os.environ["GITHUB_REF"],
                      before, payload["repository"]["default_branch"], changed_files)
    print("Full application verification" if full else "Static research checks only")
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
        print(f"full={str(full).lower()}", file=output)
