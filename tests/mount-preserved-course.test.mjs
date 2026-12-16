import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const script = path.resolve("scripts/mount-subsystem.mjs");
const preservedHtml = Buffer.from("preserved course\n");
const preservedScript = Buffer.from("window.courseProgress = 'preserved';\n");

function fixture(conflict) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "academy-compose-test-"));
  fs.mkdirSync(path.join(root, "courses", "my-course"), {recursive: true});
  fs.writeFileSync(path.join(root, "courses", "index.html"), "original catalogue");
  fs.writeFileSync(path.join(root, "courses", "my-course", "index.html"), preservedHtml);
  fs.writeFileSync(path.join(root, "courses", "my-course", "course.js"), preservedScript);
  fs.mkdirSync(path.join(root, "build", "courses"), {recursive: true});
  fs.writeFileSync(path.join(root, "build", "courses.html"), "catalogue");
  if (conflict === "directory") {
    fs.mkdirSync(path.join(root, "build", "courses", "my-course"));
    fs.writeFileSync(path.join(root, "build", "courses", "my-course", "index.html"), "collision");
  } else if (conflict === "flat HTML") {
    fs.writeFileSync(path.join(root, "build", "courses", "my-course.html"), "collision");
  }
  return root;
}

function run(root, route = "my-course") {
  return spawnSync(process.execPath, [
    script, "--source", "build", "--mount", "courses", "--landing", "courses.html", "--preserve", route
  ], {cwd: root, encoding: "utf8"});
}

function assertPreservedCourse(root) {
  assert.deepEqual(fs.readFileSync(path.join(root, "courses", "my-course", "index.html")), preservedHtml);
  assert.deepEqual(fs.readFileSync(path.join(root, "courses", "my-course", "course.js")), preservedScript);
}

function assertOriginalMount(root) {
  assertPreservedCourse(root);
  assert.equal(fs.readFileSync(path.join(root, "courses", "index.html"), "utf8"), "original catalogue");
  assert.equal(fs.existsSync(path.join(root, "courses", "my-course.html")), false);
  assert.equal(fs.existsSync(path.join(root, "courses.html")), false);
}

test("composition preserves the selected route and builds catalogue", () => {
  const root = fixture();
  try {
    const result = run(root);
    assert.equal(result.status, 0, result.stderr);
    assertPreservedCourse(root);
    assert.equal(fs.readFileSync(path.join(root, "courses", "index.html"), "utf8"), "catalogue");
  } finally {
    fs.rmSync(root, {recursive: true, force: true});
  }
});

for (const conflict of ["directory", "flat HTML"]) {
  test(`composition rejects ${conflict} collisions before changing the existing mount`, () => {
    const root = fixture(conflict);
    try {
      const result = run(root);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /Catalogue conflicts with preserved route: my-course/);
      assertOriginalMount(root);
    } finally {
      fs.rmSync(root, {recursive: true, force: true});
    }
  });
}

test("composition rejects traversal paths", () => {
  const root = fixture();
  try {
    const result = run(root, "../outside");
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /without dot\/traversal segments/);
    assertOriginalMount(root);
  } finally {
    fs.rmSync(root, {recursive: true, force: true});
  }
});
