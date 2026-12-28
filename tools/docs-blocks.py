#!/usr/bin/env python3
"""Compares the simulations of the docs with the firmware: the models of docs/architecture/block-models.js and the C of the blocks
run the same programs, pass by pass, and have to give the same outputs.

    python tools/docs-blocks.py

The programs are in tools/docs-blocks.mjs. This makes a host test of them, on top of the one the blocks have
(runit-esp/components/vm/vm_blocks/host_test), and runs it with runit-esp's own runner; it writes only into its build_host folder.
Needs node and what the host tests need (runit-esp/tests/host/README.md).
"""
import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ESP = ROOT / "runit-esp"
sys.path.insert(0, str(ESP / "tests" / "host"))
import run  # noqa: E402

MAKE = {"B": "vmh_b(&p, false)", "F": "vmh_f(&p, 0)", "U32": "vmh_u32(&p, 0)", "I32": "vmh_i32(&p, 0)", "STR": "vmh_obj(&p, VM_OBJ_STR, 40, VM_OBJ_F_MUTABLE, NULL)"}
CTYPE = {"B": "bool", "F": "float", "U32": "uint32_t", "I32": "int32_t"}
GET = {"B": "vmh_get_b({0})", "F": "vmh_get_f({0}, 0)", "U32": "vmh_get_u32({0}, 0)", "I32": "vmh_get_i32({0}, 0)"}


def number(value):
    return f"{value!r}f" if isinstance(value, float) else f"{value}.0f"


def test_of(case):
    """One case: the block with an object on every pin, then its passes, each with the pins of the model and its outputs."""
    pins, outs = [case["en"], *case["inputs"]], case["outs"]
    wired = [i for i, pin in enumerate(pins) if i and "poke" not in pin]
    written = [i for i, out in enumerate(outs) if "c" not in out and "in" not in out and "body" not in out]
    in_place = [i for i, out in enumerate(outs) if "in" in out]
    lines = [f"void test_docs_{case['name']}(void) {{", "  vmh_prog_t p;", "  vmh_init(&p);", f"  {case['code']}", "  const uint16_t eno = vmh_b(&p, false);"]
    lines += [f"  const uint16_t in{i} = {MAKE[pin['type']]};" for i, pin in enumerate(pins) if "poke" not in pin]
    lines += [f"  const uint16_t out{i} = {MAKE[out['type']]};" for i, out in enumerate(outs) if "c" not in out]
    body = next((i for i, out in enumerate(outs) if "body" in out), None)
    pin_list = [f"vmh_pin(&p, in{i})" for i in wired]
    for i in in_place:
        at = outs[i].get("at", 0)
        pin_list = ["VM_ID_NONE"] * at + [f"vmh_pin(&p, out{i})"] + pin_list
    if body is not None:
        lines.append("  st.span = (vm_span_t){1, 2};")
    lines.append(f"  const vmh_blk_t b = {{.type = VM_BLK_{case['type']}, .nin = {len(pin_list)}, .in = {{{', '.join(pin_list) or 0}}}, "
                 f".nout = {len(written)}, .out = {{{', '.join(f'out{i}' for i in written) or 0}}}, .nen = 1, .en = {{vmh_pin(&p, in0)}}, "
                 f".state = {case['state']}, .state_len = {case['size']}, .has_eno = true, .eno = eno}};")
    lines.append("  vmh_block(&p, &b);")
    if body is not None:
        lines += ["  static expr_t inc;", "  const vm_expr_k_t one[] = {{.f = 1.0f}};",
                  "  const uint8_t add[] = {VM_EXPR_IN, 0, VM_EXPR_K, 0, VM_EXPR_ADD};", "  expr(&inc, one, 1, add, sizeof add);",
                  f"  const uint16_t from[] = {{vmh_pin(&p, out{body})}};", f"  expr_block(&p, VM_BLK_EXPR, &inc, 1, from, out{body}, VM_ID_NONE);"]
    lines.append("  vmh_start_scan(&p);")
    if case["type"] == "INCREMENT":
        lines.append("  { const int32_t seven = 7; TEST_ASSERT_NULL(vmh_write(out0, 0, &seven, 4)); }")
    numbers = [i for i, out in enumerate(outs) if out.get("type") != "STR"]
    texts = [i for i, out in enumerate(outs) if out.get("type") == "STR"]
    rows = ",\n".join("    {{" + ", ".join(number(v) for v in p["pins"]) + f"}}, {p['eno']}, {{"
                      + (", ".join(number(p["outs"][i]) for i in numbers) or "0") + "}, "
                      + (json.dumps(p["outs"][texts[0]], ensure_ascii=False).replace("°", '\\xC2\\xB0" "') if texts else "NULL") + "}" for p in case["passes"])
    lines += [f"  static const struct {{ float pin[{len(pins)}]; bool eno; float out[{max(len(numbers), 1)}]; const char* text; }} k[] = {{", rows, "  };",
              "  for (size_t i = 0; i < sizeof k / sizeof k[0]; i++) {", "    char at[24];", '    snprintf(at, sizeof at, "pass %u", (unsigned)i);']
    for i, pin in enumerate(pins):
        lines.append(f"    {pin['poke']} = k[i].pin[{i}] != 0;" if "poke" in pin else
                     f"    {{ const {CTYPE[pin['type']]} v = ({CTYPE[pin['type']]})k[i].pin[{i}]; TEST_ASSERT_NULL(vmh_write(in{i}, 0, &v, sizeof v)); }}")
    lines += ["    vmh_pass();", '    TEST_ASSERT_EQUAL_MESSAGE(k[i].eno, vmh_get_b(eno), at);']
    for column, i in enumerate(numbers):
        got = outs[i].get("c") or GET[outs[i]["type"]].format(f"out{i}")
        lines.append(f"    TEST_ASSERT_FLOAT_WITHIN_MESSAGE(1e-4f * (1.0f + fabsf(k[i].out[{column}])), k[i].out[{column}], (float){got}, at);")
    if texts:
        lines.append(f"    TEST_ASSERT_EQUAL_STRING_MESSAGE(k[i].text, (const char*)vmh_object(out{texts[0]})->payload, at);")
    lines += ["  }", *([f"  {case['after']}"] if "after" in case else []), "}", ""]
    return "\n".join(lines)


def clock_test(times):
    rows = ", ".join("{" + ", ".join(map(str, row)) + "}" for row in times)
    return "\n".join([
        "void test_docs_clock(void) {", f"  static const int32_t k[][5] = {{{rows}}};", "  for (size_t i = 0; i < sizeof k / sizeof k[0]; i++) {",
        "    int32_t v[VM_OUT_CLOCK_CNT] = {vm_clock_time((uint64_t)k[i][0] * 1000u, 60)};", "    vm_clock_parts(v[0], v);",
        "    TEST_ASSERT_EQUAL_INT32(k[i][1], v[VM_OUT_CLOCK_TIME]);", "    TEST_ASSERT_EQUAL_INT32(k[i][2], v[VM_OUT_CLOCK_HOUR]);",
        "    TEST_ASSERT_EQUAL_INT32(k[i][3], v[VM_OUT_CLOCK_MINUTE]);", "    TEST_ASSERT_EQUAL_INT32(k[i][4], v[VM_OUT_CLOCK_WEEKDAY]);", "  }", "}", ""])


def main():
    said = subprocess.run(["node", str(ROOT / "tools" / "docs-blocks.mjs")], capture_output=True, encoding="utf-8", check=False)
    if said.returncode:
        sys.exit(f"docs-blocks: {said.stderr}")
    made = json.loads(said.stdout)
    suites = run.discover()
    blocks = suites["vm_blocks"]
    own = blocks.dir / "test_vm_blocks.c"
    folder = run.BUILD / "docs_blocks"
    # The blocks' own test comes first, for its fakes and helpers; only the tests of the docs are run.
    text = own.read_text(encoding="utf-8") + "\n" + "\n".join(map(test_of, made["cases"])) + clock_test(made["times"])
    run.write_if_changed(folder / "test_docs_blocks.c", text)
    suite = replace(blocks, name="docs_blocks", dir=folder, tests=["test_docs_blocks.c"], slow=[])
    build = run.Build("gcc", [], os.cpu_count() or 4, False)
    with ThreadPoolExecutor(max_workers=build.jobs) as pool:
        exes, errors = run.build_variant(build, suites, suite, suite.variants[0], pool)
    if errors:
        sys.exit("docs-blocks: " + "\n".join(errors))
    result = run.run_exe(exes[0], ["test_docs_"], 60, False)
    if not result.ok:
        sys.exit(f"docs-blocks: a model is not as the C\n{result.output}{result.note}")
    print(f"docs-blocks: {result.tests} programs run the same in the docs and in the firmware")


if __name__ == "__main__":
    main()
