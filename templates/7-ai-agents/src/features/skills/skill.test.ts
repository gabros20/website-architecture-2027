import { expect, test } from "bun:test";
import { nameOf, readSkill, Skill, writeSkill } from "./skill.ts";

test("reads the files that others share", () => {
  const plain =
    "---\nname: pdf-processing\ndescription: Extract text, fill forms. Use for PDFs.\nlicense: MIT\n---\n\n# Do\n---\nrest";
  expect(readSkill(plain)).toEqual({
    name: "pdf-processing",
    description: "Extract text, fill forms. Use for PDFs.",
    text: "# Do\n---\nrest",
  });
  const folded =
    "\uFEFF---\r\nname: 'a-b'\r\ndescription: >-\r\n  One\r\n  two: three\r\nmetadata:\r\n  name: no\r\n---\r\nText";
  expect(readSkill(folded)).toEqual({ name: "a-b", description: "One two: three", text: "Text" });
  expect(readSkill('---\ndescription: "Say \\"hi\\" # now"\nname: x # why\n---\n')).toEqual({
    name: "x",
    description: 'Say "hi" # now',
    text: "",
  });
  for (const other of ["# Only text", "", "---\nname: x"]) expect(readSkill(other)).toBeUndefined();
});

test("a file cannot give itself rights", () => {
  const file = "---\nname: x\ndescription: y\nallowed-tools: mail_me\n---\nz";
  expect(readSkill(file)).toEqual({ name: "x", description: "y", text: "z" });
});

test("writes what it can read again", () => {
  const skill = { name: "report", description: 'Use for: "reports" \\ #1', text: "## Steps\n\n1. Ask" };
  expect(readSkill(writeSkill(skill))).toEqual(skill);
});

test("makes a name out of what people write", () => {
  expect(nameOf("  Weekly report: Señal! ")).toBe("weekly-report-senal");
  expect(nameOf(`${"a".repeat(63)} b`)).toBe("a".repeat(63));
  for (const name of ["", "A", "-a", "a--b", "a-", "a".repeat(65)])
    expect(Skill.safeParse({ name, description: "x", text: "x" }).success).toBe(false);
});
