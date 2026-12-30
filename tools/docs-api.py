#!/usr/bin/env python3
"""The C reference in the architecture docs, made from the Doxygen comments of the firmware's headers.

A page of docs/architecture/ says what it wants with a marker, the header from runit-esp/components/ and the symbols:

    <!-- api core/data_matrix/data_matrix.h: data_matrix_port_t data_matrix_send -->
    ...made here, never edited by hand...
    <!-- /api -->

A symbol is a function, a macro, a typedef, a struct or an enum; `PREFIX_*` is the group of #defines with that prefix. Each
is described in one place, and every mention of it in the reference links there. A type of the firmware that a described
declaration names has to be described too, on any page: this tool stops on one that is not. Everything around the markers is
written by hand and stays as it is.

`<!-- modules -->` ... `<!-- /modules -->` is the list of the modules that have commands or errors, with both, from the
descriptors (contract_*.json, errors.json). `<!-- commands MQTT -->` ... `<!-- /commands -->` puts those of one module on its
own page; the list then only links there. `<!-- uses sys_log -->` ... `<!-- /uses -->` says what the page's components are built
on, from their #includes: parts of core, each described in core.html in the row with its name as id, and other pages.

`<!-- driver bme280 -->` ... `<!-- /driver -->` is what the descriptor of a driver says (device_*.json, by its `id`): its settings,
its own commands and events, what it leaves out of its contracts. One driver for several chips has a descriptor for each: all of
them are named. `<!-- guide bme280 -->` ... `<!-- /guide -->` is the guide of a device (guide.html beside its descriptor, the one the
app shows): its wiring, the first steps and what to check. The drawing of the part and what the guide has to try are the app's
alone. A device with a guide has to have it on its page. `<!-- blocks -->` ... `<!-- /blocks -->` is the list of all blocks of a program
(block_*.json), by their categories. `<!-- block timer -->` ... `<!-- /block -->` is what the descriptor of one says: its pins,
settings and operations, and their names for the simulation on its page (block-sim.js). Every block has a page. `<!-- drivers -->` ... `<!-- /drivers -->` is the list of all; every driver has to be described on a page.

A frame drawn in a page, `<div class="bytes">`, gets its bytes here. Each field says what is in it, and the code says how that
looks in bytes: the size and place of a struct's field, a module's number, a command's code.

    <span data-wire="cmd_hdr_t.key=MODULE_ID_MQTT"><code>key</code>MQTT</span>

`data-wire` is a list with `;` between: `struct.field=value`, `u16=value` (what is in no struct), `NAME{1, 2}` (an error of a
chain with its values), `f32=1.5`, `text='temp'` (its letters alone). A value is an expression of C with the names of the code, a text in single quotes, or `bytes of 2`:
the length of the next two fields; `bytes of 2 after 1` leaves out the first field after this one.

`<!-- file runit-esp/tools/package/template/device/device_lm75.c -->` ... `<!-- /file -->` is a file of the project as it is, or a part of it:
`<!-- file PATH | first | last -->` goes from the line that has `first` up to the next one that has `last`, `| end` to the end.

Every page has the same frame, made here from its heading: the title, the styles, the scripts it needs. A new page is a file with a
`<main>`; what goes into it is in docs/architecture/README.md, and what is not as told there stops this tool.

The index of the search (search-index.js) is made here too, from the texts of all pages.

    python tools/docs-api.py            writes the pages and the index
    python tools/docs-api.py --check    changes nothing, fails when a page does not match the code

Needs doxygen on PATH (or in $DOXYGEN) and Python 3.9+, no packages.
"""
import html
import json
import os
import re
import struct as binary
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = ROOT / "docs" / "architecture"
COMPONENTS = ROOT / "runit-esp" / "components"
BLOCK = re.compile(r"(<!-- api (?P<header>\S+): (?P<symbols>[^>]*?) -->\n)(?P<body>.*?)(<!-- /api -->)", re.S)
MODULES = re.compile(r"(<!-- modules -->\n)(.*?)(<!-- /modules -->)", re.S)
COMMANDS = re.compile(r"(<!-- commands (?P<module>\w+) -->\n)(.*?)(<!-- /commands -->)", re.S)
USES = re.compile(r"(<!-- uses (?P<of>[\w ]+?) -->\n)(.*?)(<!-- /uses -->)", re.S)
DRIVER = re.compile(r"(<!-- driver (?P<of>[\w ]+?) -->\n)(.*?)(<!-- /driver -->)", re.S)
GUIDE = re.compile(r"(<!-- guide (?P<of>\w+) -->\n)(.*?)(<!-- /guide -->)", re.S)
# What of a guide only the app can show: its title, the drawing of the part, something to try, its own style and script.
APP_ONLY = re.compile(r'<h1>.*?</h1>|<figure data-part></figure>|<figure class="tool">.*?</figure>|<style>.*?</style>|<script>.*?</script>', re.S)
BLOCKS = re.compile(r"(<!-- blocks -->\n)(.*?)(<!-- /blocks -->)", re.S)
ONE_BLOCK = re.compile(r"(<!-- block (?P<of>\w+) -->\n)(.*?)(<!-- /block -->)", re.S)
BLOCK_SCHEMA = ROOT / "runit-esp" / "schemas" / "vm-block.schema.json"
FILE = re.compile(r"(<!-- file (?P<path>\S+)(?: \| (?P<first>.+?) \| (?P<last>.+?))? -->\n)(.*?)(<!-- /file -->)", re.S)
DRIVERS = re.compile(r"(<!-- drivers -->\n)(.*?)(<!-- /drivers -->)", re.S)
PACKAGES = ROOT / "runit-esp" / "packages"
# An enum the descriptors name, and the name of each of its members for a user.
ENUM = re.compile(r"^//#ref-enum[^\n]*\n\s*typedef\s+enum[^{]*\{(.*?)\}\s*(\w+)\s*;", re.M | re.S)
MEMBER = re.compile(r"^\s*(\w+)\s*=\s*(\d+)\w*\s*,?\s*//\s*@alias (.*?)(?: @\w|$)", re.M)
# A choice with more options than this is shown by its first and last one.
OPTIONS = 4
TREE = PAGES / "tree.js"
INDEX = PAGES / "search-index.js"
CORE_PAGE = PAGES / "firmware" / "core.html"
# What practically every module uses, so naming it says nothing.
USED_BY_ALL = {"errors", "utils", "cmd", "router"}
ERRORS = COMPONENTS / "core" / "errors" / "errors.json"
# A module's number and the name a user reads: MODULE_ID_DECLARE(MODULE_ID_NVS, 0x25)  //@alias NVS storage @description ...
MODULE_NAME = re.compile(r"^MODULE_ID_DECLARE\(\w+,\s*0x(\w\w)\)\s*//@alias (.*?)(?: @description|$)", re.M)
# Below this number a module is a contract of devices, which are reached through the device registry.
FIRST_SYSTEM_MODULE = 0x20
FRAME = re.compile(r'(<div class="bytes(?: chain)?">)(.*?)(</div>)(?:\n<p class="whole">.*?</p>)?', re.S)
FIELD = re.compile(r'(<span[^>]*?) data-wire="([^"]*)"([^>]*>)(<code>.*?</code>)(?:<b>.*?</b>)?')
# The numbers of C: bytes, and whether they have a sign.
NUMBERS = {"char": (1, False), "bool": (1, False), **{f"{sign}int{8 * n}_t": (n, not sign) for sign in ("u", "") for n in (1, 2, 4, 8)}}
# The most bytes shown in a field of a drawn frame; the line below it has all.
FIELD_BYTES = 6
# As many zeros one after another are shown as their number.
ZEROS = 6
OPENING = re.compile(r"<!-- api ")
# A type a header defines: `} name;`, `typedef ... (*name)(` or `typedef ... name;`.
TYPE = re.compile(r"^(?:\}[^;{}\n]*?\b(\w+);|typedef\b[^;{}]*?\(\*(\w+)\)\(|typedef\b[^;{}()]*?\b(\w+);)", re.M)
# An identifier of the code within a text: it has an underscore, and may be a file or a group (CMD_SEND_*).
IDENTIFIER = re.compile(r"\b[A-Za-z]\w*_(?:\w+\b(?:\*|\.(?:h|md)\b)?|\*)(?:\(\))?")
WRAP = 100


class DocsError(Exception):
    """What the user has to put right: shown without a traceback."""


def one_line(text):
    return " ".join(text.split())


def plain(node):
    return one_line("".join(node.itertext())) if node is not None else ""


def c_code(text):
    """Doxygen's `type *name` as the code writes it: `type* name`."""
    return re.sub(r"\s+(\*+)\s*(?=\w)", r"\1 ", one_line(text)).replace(" *", "*").replace("(* ", "(*")


def run_doxygen(headers):
    """The members and the structs of the headers, by header and name, as Doxygen's XML has them."""
    with tempfile.TemporaryDirectory() as out:
        config = "\n".join([
            "INPUT = " + " ".join(f'"{(COMPONENTS / h).as_posix()}"' for h in headers),
            f'OUTPUT_DIRECTORY = "{Path(out).as_posix()}"',
            "GENERATE_HTML = NO", "GENERATE_LATEX = NO", "GENERATE_XML = YES", "XML_PROGRAMLISTING = NO",
            "OPTIMIZE_OUTPUT_FOR_C = YES", "EXTRACT_ALL = YES", "QUIET = YES", "WARNINGS = NO",
            "WARN_IF_DOC_ERROR = NO",
            "MACRO_EXPANSION = YES", "EXPAND_ONLY_PREDEF = YES", 'PREDEFINED = MUST_USE= "__attribute__(x)="',
            r'ALIASES = "usage=@par Usage^^"',
        ])
        try:
            subprocess.run([os.environ.get("DOXYGEN", "doxygen"), "-"], input=config, text=True, encoding="utf-8",
                           check=True, stdout=subprocess.DEVNULL)
        except FileNotFoundError:
            raise DocsError("doxygen not found: install it or set DOXYGEN to its path") from None
        except subprocess.CalledProcessError as error:
            raise DocsError(f"doxygen failed ({error.returncode})") from None
        members, structs = {}, {}
        for path in sorted((Path(out) / "xml").glob("*.xml")):
            compound = ET.parse(path).getroot().find("compounddef")
            if compound is None:
                continue
            if compound.get("kind") in ("struct", "union"):
                structs[compound.get("id")] = compound
            elif compound.get("kind") == "file":
                file = Path(compound.find("location").get("file")).as_posix()
                header = next(h for h in headers if file.endswith(h))
                for member in compound.iter("memberdef"):
                    # `typedef enum name {...} name;` is here twice: the enum has the values.
                    if member.get("kind") != "typedef" or (header, member.findtext("name")) not in members:
                        members[header, member.findtext("name")] = member
                for ref in compound.iter("innerclass"):
                    # `typedef struct name name;` with the struct below it: the struct says more.
                    if (known := members.get((header, ref.text))) is None or known.find("type/ref") is None:
                        members[header, ref.text] = ref
        return members, structs


class Writer:
    """The HTML of the symbols. `places`: where each described symbol is, by its name."""

    def __init__(self, members, structs, places):
        self.members, self.structs, self.places = members, structs, places
        self.page = self.current = None
        self.types = {next(filter(None, found.groups())): path.relative_to(COMPONENTS).as_posix()
                      for path in sorted(COMPONENTS.rglob("*.h")) for found in TYPE.finditer(path.read_text(encoding="utf-8"))}
        self.nowhere = {}

    def link(self, name, shown):
        """`shown` as a link to where the symbol, or the group it is in, is described; not from its own description."""
        if name not in self.places:
            name = next((group for group in self.places if group.endswith("*") and name.startswith(group[:-1])), None)
        if name is None or name == self.current:
            return shown
        place = self.places[name]
        href = os.path.relpath(place, self.page.parent).replace(os.sep, "/") if place != self.page else ""
        return f'<a href="{href}#{name.rstrip("*")}">{shown}</a>'

    def code(self, text):
        return re.sub(r"[A-Za-z_]\w*", lambda m: self.link(m[0], m[0]), html.escape(text, quote=False))

    def declared(self, text):
        """The code of a declaration: a type of the firmware in it that no page describes is kept in `nowhere`."""
        for name in re.findall(r"[A-Za-z_]\w*", text):
            if name in self.types and name not in self.places:
                self.nowhere.setdefault(name, f"{name} ({self.types[name]}), named by {self.current} in {self.page.name}")
        return self.code(text)

    def text(self, text):
        """A comment's text: what is an identifier shown as code, and linked when it is described."""
        def shown(match):
            name = match[0].removesuffix("()")
            return self.link(name, f"<code>{match[0]}</code>")
        return IDENTIFIER.sub(shown, html.escape(text, quote=False))

    def rich(self, node):
        """The text of a description, without its lists of parameters and the like."""
        parts = []

        def walk(at):
            if at.tag in ("parameterlist", "simplesect"):
                return
            if at.tag == "computeroutput":
                name = plain(at)
                parts.append(self.link(name, f"<code>{self.escaped(name)}</code>"))
                return
            parts.append(self.text(at.text or ""))
            for child in at:
                walk(child)
                parts.append(self.text(child.tail or ""))
        if node is not None:
            walk(node)
        return one_line("".join(parts))

    @staticmethod
    def escaped(text):
        return html.escape(text, quote=False)

    def about(self, member):
        found = [self.rich(member.find(tag)) for tag in ("briefdescription", "detaileddescription")]
        return " ".join(part for part in found if part)

    @staticmethod
    def rows(title, rows):
        lines = ["<tr><td><code>%s</code></td><td>%s</td></tr>" % row for row in rows]
        return [f"<h5>{title}</h5>", '<div class="table">', "<table>", "<tbody>", *lines, "</tbody>", "</table>", "</div>"] if rows else []

    @staticmethod
    def signature(head, params, tail=""):
        whole = f"{head}({', '.join(params)}){tail}"
        if len(whole) <= WRAP:
            return whole
        lines, line = [], head + "("
        for i, param in enumerate(params):
            piece = param + ("," if i < len(params) - 1 else ")" + tail)
            if len(line) + len(piece) + 1 > WRAP and line.strip():
                lines.append(line.rstrip())
                line = " " * (len(head) + 1)
            line += piece + " "
        return "\n".join([*lines, line.rstrip()])

    def pointer(self, member, before=""):
        """A function pointer (a typedef's or a field's) as `returns (*name)(...)`."""
        params = [one_line(p) for p in member.findtext("argsstring")[2:-1].split(",")]
        return self.signature(f"{before}{c_code(plain(member.find('type'))[:-2])} (*{member.findtext('name')})", [c_code(p) for p in params])

    def usage(self, header, member):
        """@usage with its lines as they are in the header: Doxygen joins them."""
        if member.find("location") is None:
            return []
        lines = source_of(header)[:int(member.find("location").get("line")) - 1]
        comment = "\n".join(lines).rpartition("/**")[2]
        found = re.search(r"@usage (.*?)(?=\n \* @|\*/)", comment, re.S)
        if not found:
            return []
        rows = [re.sub(r"^ \* ?", "", line) for line in found[1].rstrip().split("\n")]
        indent = min((len(r) - len(r.lstrip()) for r in rows[1:] if r.strip()), default=0)
        first = rows[0]
        open_at = first.rfind("(") + 1 if first.count("(") > first.count(")") else 0
        rest = [" " * open_at + r[indent:] for r in rows[1:]]
        return ["<h5>Example</h5>", "<pre><code>" + self.code("\n".join([first, *rest])) + "</code></pre>"]

    def described(self, header, member):
        out = [f"<p>{self.about(member)}</p>"]
        params = []
        for item in member.iterfind("detaileddescription//parameterlist[@kind='param']/parameteritem"):
            name = ", ".join(plain(n) for n in item.iterfind("parameternamelist/parametername"))
            params.append((self.escaped(name), self.rich(item.find("parameterdescription"))))
        out += self.rows("Parameters", params)
        for returns in member.iterfind("detaileddescription//simplesect[@kind='return']"):
            text = " ".join(self.rich(para) for para in returns)
            out += ["<h5>Returns</h5>", f"<p>{text}</p>"]
        return out + self.usage(header, member)

    def struct(self, header, name, compound):
        if not self.about(compound):
            raise DocsError(f"struct {name} has no comment")
        lines, fields, opened = [], [], {}
        # A struct or union inside this one: Doxygen lists its fields among the others and then the whole, under a made-up type.
        # Its location is the closing line, the header has the opening one.
        for field in (members := list(compound.iter("memberdef"))):
            if "::@" in plain(field.find("type")):
                source, end = source_of(header), int(field.find("location").get("line"))
                start = next(i for i in range(end - 1, 0, -1) if re.match(r"\s*(?:struct|union)\b[^;]*\{", source[i - 1]))
                opened[next(m.findtext("name") for m in members if int(m.find("location").get("line")) > start)] = \
                    plain(field.find("type")).split()[0]
        indent = "  "
        for field in members:
            kind, name_of = plain(field.find("type")), field.findtext("name")
            if name_of in opened:
                lines.append(f"  {opened[name_of]} {{\n")
                indent = "    "
            if "::@" in kind:
                indent = "  "
                lines.append("  }" + ("" if name_of.startswith("@") else f" {name_of}") + ";\n")
            else:
                what = self.pointer(field) if kind.endswith("(*") else c_code(f"{kind} {name_of}") + field.findtext("argsstring")
                lines.append(indent + what.replace("\n", "\n" + indent) + ";\n")
            if not name_of.startswith("@"):
                # A comment behind `union {` comes with the first field, its `<` still on it.
                fields.append((self.escaped(name_of), self.about(field).removeprefix("&lt; ")))
        return [f"<pre><code>{self.declared(f'struct {name} {{' + chr(10) + ''.join(lines) + '};')}</code></pre>",
                f"<p>{self.about(compound)}</p>", *self.rows("Fields", fields)]

    def constants(self, header, pattern):
        """The lines of the header that name a constant, with the @description that stands behind it."""
        found = []
        for line in source_of(header):
            match = re.match(pattern, line)
            if match:
                about = re.search(r"@description (.*?)(?:\s@\w+|\*/|$)", line)
                found.append((self.escaped(match[1]), self.text(one_line(about[1])) if about else ""))
        return found

    def symbol(self, header, name):
        if name.endswith("*"):
            rows = self.constants(header, rf"#define ({re.escape(name[:-1])}\w+)\s")
            if not rows:
                raise DocsError(f"{header}: no #define {name}")
            lines = "\n".join(re.split(r"\s*(?://|/\*)", line)[0] for line in source_of(header)
                              if re.match(rf"#define {re.escape(name[:-1])}\w+\s", line))
            return [f"<pre><code>{self.code(lines)}</code></pre>", *self.rows("Values", rows)]
        member = self.members.get((header, name))
        if member is None:
            raise DocsError(f"{header}: no {name}")
        if member.tag == "innerclass":
            return self.struct(header, name, self.structs[member.get("refid")])
        kind = member.get("kind")
        type_ref = member.find("type/ref")
        if kind == "typedef" and type_ref is not None and plain(member.find("type")).startswith("enum "):
            member = next(m for m in self.members.values() if m.get("id") == type_ref.get("refid"))
            kind = "enum"
        if kind == "typedef" and type_ref is not None and type_ref.get("refid") in self.structs and "*" not in plain(member.find("type")):
            return self.struct(header, name, self.structs[type_ref.get("refid")])
        if not self.about(member):
            raise DocsError(f"{header}: {name} has no comment")
        if kind == "define":
            params = [p.findtext("defname") for p in member.iterfind("param")]
            shown = self.signature(name, params) if params else f"#define {name}"
        elif kind == "function":
            params = [c_code(f"{plain(p.find('type'))} {p.findtext('declname', '')}") for p in member.iterfind("param")]
            shown = self.signature(c_code(f"{plain(member.find('type'))} {name}"), params)
        elif kind == "typedef" and plain(member.find("type")).endswith("(*"):
            shown = self.pointer(member, "typedef ")
        elif kind == "typedef":
            shown = f"typedef {c_code(plain(member.find('type')))} {name}"
        elif kind == "enum":
            values = "|".join(re.escape(v.findtext("name")) for v in member.iterfind("enumvalue"))
            lines = "".join(f"  {v.findtext('name')} {v.findtext('initializer', '')}".rstrip() + ",\n"
                            for v in member.iterfind("enumvalue"))
            size = f" : {plain(member.find('type'))}" if plain(member.find("type")) else ""
            return [f"<pre><code>{self.code(f'enum {name}{size} {{' + chr(10) + lines + '};')}</code></pre>",
                    f"<p>{self.about(member)}</p>", *self.rows("Values", [
                        (name, about or self.about(value)) for (name, about), value in
                        zip(self.constants(header, rf"\s*({values})\b"), member.iterfind("enumvalue"))])]
        else:
            raise DocsError(f"{header}: {name} is a {kind}, which the docs cannot show")
        return [f"<pre><code>{self.declared(shown)}</code></pre>", *self.described(header, member)]

    def block(self, page, header, symbols):
        self.page = page
        out = []
        for name in symbols:
            self.current = name
            out += [f'<section class="api" id="{html.escape(name.rstrip("*"))}">', f"<h4>{self.escaped(name)}</h4>", *self.symbol(header, name), "</section>"]
        return "\n".join(out) + "\n"


def source_of(header, cache={}):
    if header not in cache:
        cache[header] = (COMPONENTS / header).read_text(encoding="utf-8").splitlines()
    return cache[header]


def table(title, head, rows):
    if not rows:
        return []
    cells = ["<tr>" + "".join(f"<td>{cell}</td>" for cell in row) + "</tr>" for row in rows]
    return [f"<h5>{title}</h5>", '<div class="table">', "<table>",
            "<thead><tr>" + "".join(f"<th>{cell}</th>" for cell in head) + "</tr></thead>",
            "<tbody>", *cells, "</tbody>", "</table>", "</div>"]


class Modules:
    """The modules with their commands and errors. `pages`: the page of its own a module has, by the module's name."""

    def __init__(self, pages):
        catalog = json.loads(ERRORS.read_text(encoding="utf-8"))
        self.pages = pages
        self.severities = {value: name.removeprefix("ERR_SEV_").lower() for name, value in catalog["severities"].items()}
        self.errors = {module["id"]: module for module in catalog["modules"]}
        self.names = {int(number, 16): name for path in COMPONENTS.rglob("*_id.h")
                      for number, name in MODULE_NAME.findall(path.read_text(encoding="utf-8"))}
        self.contracts = {}
        for path in sorted(COMPONENTS.rglob("contract_*.json")):
            contract = json.loads(path.read_text(encoding="utf-8"))
            self.contracts[contract.get("router_key", contract.get("contract_id"))] = contract
        self.numbers = sorted(self.contracts.keys() | self.errors.keys())

    def name(self, number):
        """What links and markers call the module, so they stand when its number changes."""
        return self.contracts.get(number, {}).get("id") or self.errors[number]["name"]

    def tables(self, number):
        escaped = Writer.escaped
        return [
            *table("Commands", ("Code", "Command", "Sides", "What it does"), [
                (f"<code>{c['op']:02X}</code>", escaped(c["label"]),
                 ", ".join(side for side in ("read", "write") if side in c), escaped(c.get("description", "")))
                for c in self.contracts.get(number, {}).get("commands", [])]),
            *table("Events", ("Code", "Event", "What it says"), [
                (f"<code>{e['code']:02X}</code>", escaped(e.get("label") or e.get("alias") or e["id"]), escaped(e.get("description", "")))
                for e in self.contracts.get(number, {}).get("events", [])]),
            *table("Errors", ("Code", "Name", "Severity", "Message"), [
                (f"<code>{t['code']:02X}</code>", f"<code>{t['name']}</code>",
                 "context" if t["severity"] == 0 else self.severities[t["severity"]], escaped(t.get("message", "")))
                for t in self.errors.get(number, {}).get("tags", [])])]

    def entry(self, number):
        contract = self.contracts.get(number, {})
        title = contract.get("alias") or self.names.get(number, "Shared errors")
        counts = ", ".join(f"{len(of)} {what}{'' if len(of) == 1 else 's'}" for of, what in
                           ((contract.get("commands", []), "command"), (self.errors.get(number, {}).get("tags", []), "error")) if of)
        page = self.pages.get(self.name(number))
        return [
            f'<details id="module-{self.name(number)}">',
            f"<summary><code>{number:02X}</code> {Writer.escaped(title)} <span>{counts}</span></summary>",
            *([f"<p>{Writer.escaped(contract['description'])}</p>"] if contract.get("description") else []),
            *([f'<p><a href="{page.name}">How it works, its commands and errors</a></p>'] if page else self.tables(number)),
            "</details>"]

    def all(self):
        """Folded entries: the modules of the system, then the contracts of devices."""
        system = [n for n in self.numbers if n >= FIRST_SYSTEM_MODULE]
        devices = [n for n in self.numbers if 0 < n < FIRST_SYSTEM_MODULE]
        return "\n".join([
            '<h3 id="system-modules">The system</h3>', *(line for n in system for line in self.entry(n)),
            '<h3 id="contracts">Kinds of devices</h3>', *(line for n in devices for line in self.entry(n)),
            '<h3 id="shared-errors">Errors any module can give</h3>', *self.entry(0)]) + "\n"

    def one(self, name):
        for number in self.numbers:
            if self.name(number) == name:
                lines = [line for line in self.tables(number) if line != "<h5>Commands</h5>"]  # the page has the heading
                return "\n".join(['<div class="commands">', *lines, "</div>"]) + "\n"
        raise DocsError(f"no module {name} with commands or errors")


def component_of(path):
    """The component a source belongs to: the nearest folder with a CMakeLists.txt."""
    return next(folder for folder in path.parents if (folder / "CMakeLists.txt").is_file())


class Uses:
    """What the components a page is about are built on. `pages`: the page of a component, by the component's name."""

    def __init__(self, pages, texts):
        self.pages = pages
        self.texts = texts
        self.core = {row[1]: row[2] for row in
                     re.finditer(r'<tr id="(\w+)"><td>(.*?)</td>', texts.get(CORE_PAGE, ""))}
        self.folders, self.headers = {}, {}
        for path in sorted(COMPONENTS.rglob("*.h")):
            if "host_test" not in path.parts:
                folder = component_of(path)
                self.folders[folder.name] = folder
                self.headers[path.name] = folder.name

    def of(self, components):
        """The parts of core and the pages the components need, as links."""
        core, pages = set(), set()
        for name in components:
            if name not in self.folders:
                raise DocsError(f"uses: no component {name}")
            for path in self.folders[name].rglob("*.[ch]"):
                if "host_test" in path.parts:
                    continue
                for header in re.findall(r'#include "([^"]+)"', path.read_text(encoding="utf-8")):
                    used = self.headers.get(Path(header).name)
                    if used is None or used in components or used in USED_BY_ALL:
                        continue
                    if COMPONENTS / "core" in self.folders[used].parents:
                        core.add(used)
                    elif used in self.pages:
                        pages.add(self.pages[used])
        unknown = sorted(core - self.core.keys())
        if unknown:
            raise DocsError(f"core.html does not describe {', '.join(unknown)}")
        return ([f'<a href="core.html#{name}">{self.core[name]}</a>' for name in sorted(core)],
                [f'<a href="{page.name}">{self.title(page)}</a>' for page in sorted(pages, key=self.title)])

    def title(self, page):
        return re.search(r"<h1>(.*?)</h1>", self.texts[page])[1]

    def line(self, page, components):
        core, pages = self.of(components)
        pages = [link for link in pages if f'"{page.name}"' not in link]
        parts = [f"{what}: {', '.join(links)}" for what, links in (("From core", core), ("Other modules", pages)) if links]
        return f'<p class="uses">{". ".join(parts) or "Nothing but what every module uses"}.</p>\n'


class Drivers:
    """What the descriptors say about the drivers. `places`: the page and the heading's id of each, by the descriptor's id."""

    def __init__(self, places, modules):
        self.places, self.modules = places, modules
        self.contracts = {contract["id"]: contract for contract in modules.contracts.values()}
        self.found, self.enums = {}, {}
        for path in sorted([*COMPONENTS.glob("devices/*/*/device_*.json"), *PACKAGES.glob("*/device_*.json")]):
            self.found[json.loads(path.read_text(encoding="utf-8"))["id"]] = path
        for path in sorted([*COMPONENTS.rglob("*.[ch]"), *PACKAGES.glob("*/*.[ch]")]):
            for body, name in ENUM.findall(path.read_text(encoding="utf-8")):
                self.enums[name] = [(member, int(value), alias) for member, value, alias in MEMBER.findall(body)]

    def descriptor(self, name):
        if name not in self.found:
            raise DocsError(f"driver: no descriptor with the id {name}")
        return json.loads(self.found[name].read_text(encoding="utf-8"))

    def is_package(self, name):
        return PACKAGES in self.found[name].parents

    def links(self, driver):
        """The contracts of a driver, each a link to its page."""
        out = []
        for name in driver["contracts"]:
            home = self.modules.pages.get(name)
            if home and name != "DEVICE":
                out.append(f'<a href="{home.name}">{Writer.escaped(self.contracts[name]["alias"])}</a>')
        return out

    def value(self, field):
        """What a setting can be, and its default."""
        kind, default = field["type"], field.get("default")
        unit = f" {field['unit']}" if field.get("unit") else ""
        if kind in ("enum", "choice"):
            options = ([(value, alias, member) for member, value, alias in self.enums.get(field["enum"], [])] if kind == "enum"
                       else [(option["value"], option["label"], None) for option in field["options"]])
            if not options:
                raise DocsError(f"driver: the enum {field['enum']} has no names")
            names = [label for _, label, _ in options]
            text = ", ".join(names) if len(names) <= OPTIONS else f"{names[0]} to {names[-1]}"
            default = next((label for value, label, member in options if default in (value, member) and default is not None), None)
        elif kind == "number":
            low, high = field.get("min"), field.get("max")
            text = f"{low} to {high}{unit}" if None not in (low, high) else f"from {low}{unit}" if low is not None else "a number"
            default = None if default is None else f"{default}{unit}"
        elif kind == "device":
            wanted = self.contracts.get(field.get("requires_contract"), {}).get("alias")
            text, default = "a device" + (f": {wanted}" if wanted else ""), None
        elif kind == "pin":
            text, default = "a pin" if field.get("pin_ref") else "a channel", None
        elif kind == "bitmask":
            text, default = ", ".join(bit["label"] for bit in field.get("bits", [])) or "one for each channel", None
        else:
            raise DocsError(f"driver: a setting of the type {kind}")
        text += "; may be left out" if field.get("optional") else ""
        return Writer.escaped(text + (f"; default {default}" if default is not None else ""))

    def settings(self, drivers):
        """The settings; where the chips differ, each chip's."""
        rows = []
        for field in drivers[0]["config"].get("fields", []):
            each = [next((f for f in d["config"]["fields"] if f["id"] == field["id"]), None) for d in drivers]
            values = [self.value(f) if f else "none" for f in each]
            text = values[0] if len(set(values)) == 1 else "<br>".join(
                f"{Writer.escaped(d['alias'].split()[0])}: {value}" for d, value in zip(drivers, values))
            rows.append((Writer.escaped(field["label"]), text, Writer.escaped(field.get("description", ""))))
        return table("Settings", ("Setting", "What it can be", "What it is for"), rows)

    def left_out(self, driver):
        rows = []
        for lack in driver.get("lacks", []):
            contract = self.contracts[lack["contract"]]
            commands = {c["id"]: c["label"] for c in contract["commands"]}
            events = {e["id"]: e["label"] for e in contract.get("events", [])}
            names = [commands[name] + (f" ({side})" if side else "") for name, _, side in
                     (command.partition(":") for command in lack.get("commands", []))]
            names += [f"{events[name]} (event)" for name in lack.get("events", [])]
            when = " when its pins are not connected" if lack.get("unwired") else ""
            rows.append((Writer.escaped(contract["alias"]), Writer.escaped(", ".join(names) + when)))
        return table("Not from the contract", ("Contract", "What it cannot do"), rows)

    def one(self, names):
        drivers = [self.descriptor(name) for name in names]
        first = drivers[0]
        where = f"A package: <code>{first['id']}</code>" if self.is_package(names[0]) else "In the firmware"
        links = self.links(first)
        sheets = [f'<a href="{html.escape(d["datasheet"])}">{Writer.escaped(d["alias"].split()[0])}</a>' for d in drivers
                  if d.get("datasheet", "").startswith("http") and "runit.local" not in d["datasheet"]]
        parts = [where, *([f"Contracts: {', '.join(links)}"] if links else ["No contract, only its own commands"]),
                 *([f"Datasheet: {', '.join(sheets)}"] if sheets else [])]
        about = lambda items: [(Writer.escaped(i["label"]), Writer.escaped(i.get("description", ""))) for i in items]
        return "\n".join([
            '<div class="commands">', f"<p>{'. '.join(parts)}.</p>",
            *self.settings(drivers),
            *table("Commands of its own", ("Command", "Sides", "What it does"), [
                (Writer.escaped(c["label"]), ", ".join(side for side in ("read", "write") if side in c),
                 Writer.escaped(c.get("description", ""))) for c in first.get("commands", [])]),
            *table("Events of its own", ("Event", "What it says"), about(first.get("events", []))),
            *self.left_out(first), "</div>"]) + "\n"

    def guide(self, name):
        """The guide of a device, folded like its settings."""
        path = self.found[name].parent / "guide.html" if name in self.found else None
        if path is None or not path.is_file():
            raise DocsError(f"guide: no guide.html of a device with the id {name}")
        text = APP_ONLY.sub("", path.read_text(encoding="utf-8"))
        text = re.sub(r"<h2>[^<]*</h2>\s*(?=<h2>|$)", "", text)  # nothing of it is left but its heading
        text = re.sub(r'(<tr) data-pin="[^"]*"', r"\1", text).replace("<h2>", "<h5>").replace("</h2>", "</h5>")
        text = text.replace("<table>", '<div class="table">\n<table>').replace("</table>", "</table>\n</div>")
        text = re.sub(r"\n{2,}", "\n", text).strip()
        return f'<details class="ref"><summary>Wiring and first steps</summary>\n<div class="commands guide">\n{text}\n</div>\n</details>\n'

    def without_guide(self, shown):
        """The drivers with a guide that no page shows."""
        return sorted(name for name, path in self.found.items() if (path.parent / "guide.html").is_file() and name not in shown)

    def all(self):
        """The list of all drivers, those of one page together; a driver no page describes is an error."""
        missing = sorted(self.found.keys() - self.places.keys())
        if missing:
            raise DocsError(f"no page describes the drivers {', '.join(missing)}: <!-- driver NAME -->")
        rows = []
        order = TREE.read_text(encoding="utf-8")  # the pages as the reader sees them
        for names, home, at, title in sorted(dict.fromkeys(self.places.values()), key=lambda place: order.index(f"/{place[1].name}#{place[2]}")):
            driver = self.descriptor(names[0])
            links = self.links(driver)
            rows.append((f'<a href="{home.name}#{at}">{title}</a>', Writer.escaped(", ".join(self.descriptor(name)["alias"] for name in names)), ", ".join(links),
                         "a package" if self.is_package(names[0]) else "the firmware"))
        return "\n".join(
            ['<div class="commands">', *table("", ("Device", "Its name in the app", "Contracts", "Its driver is in"), rows)[1:], "</div>"]) + "\n"


class Blocks:
    """The blocks a program can be made of. `pages`: the page of each, by its id."""

    def __init__(self, pages, enums):
        self.pages, self.enums = pages, enums
        paths = [*COMPONENTS.rglob("block_*.json"), *PACKAGES.glob("*/block_*.json")]
        self.found = {block["id"]: block for block in (json.loads(path.read_text(encoding="utf-8")) for path in paths)}
        self.contracts = {c["id"]: c for c in (json.loads(path.read_text(encoding="utf-8")) for path in COMPONENTS.rglob("contract_*.json"))}
        self.devices = {d["id"]: d for d in (json.loads(path.read_text(encoding="utf-8"))
                                             for path in [*COMPONENTS.rglob("device_*.json"), *PACKAGES.glob("*/device_*.json")])}
        if lost := pages.keys() - self.found.keys():
            raise DocsError(f"block: no block_*.json with the id {', '.join(sorted(lost))}")

    def all(self):
        """A table for each category, in the order of the palette."""
        if missing := sorted(self.found.keys() - self.pages.keys()):
            raise DocsError(f"no page describes the blocks {', '.join(missing)}: <!-- block NAME -->")
        categories = json.loads(BLOCK_SCHEMA.read_text(encoding="utf-8"))["$defs"]["category"]["oneOf"]
        if lost := {block["category"] for block in self.found.values()} - {category["const"] for category in categories}:
            raise DocsError(f"blocks: no category {', '.join(sorted(lost))} in {BLOCK_SCHEMA.name}")
        out = []
        for category in categories:
            mine = sorted((b for b in self.found.values() if b["category"] == category["const"]), key=lambda b: (b.get("order", 1000), b["alias"]))
            if not mine:
                continue
            rows = []
            for block in mine:
                does = Writer.escaped(block["description"])
                if len(variants := [v["alias"] for v in block.get("variants", [])]) > 1:
                    does += f"<br>Can be: {Writer.escaped(', '.join(variants))}."
                rows.append((f'<a href="{self.pages[block["id"]].name}">{Writer.escaped(block["alias"])}</a>', does))
            out += [f'<h2 id="{category["const"]}">{Writer.escaped(category["title"])}</h2>', f"<p>{Writer.escaped(category['description'])}</p>",
                    *table("", ("Block", "What it does"), rows)[1:]]
        return "\n".join(out) + "\n"

    @staticmethod
    def pins(items):
        """The pins of a side; those of a group (Case 1, Case 2, ...) are one entry."""
        return [item.get("group", item) for item in items or []]

    def takes(self, field):
        """What a setting can be."""
        name = lambda option: option.get("alias") or option.get("label")
        if options := field.get("options"):
            return ", ".join(map(name, options))
        if members := self.enums.get(field.get("enum")):
            return ", ".join(alias for _, _, alias in members)
        if field.get("type") == "boolean" or field.get("control") == "switch":
            return "on or off"
        low, high, unit = field.get("min"), field.get("max"), field.get("unit", "")
        text = f"{low:g} to {high:g}" if low is not None and high is not None and high < 1e9 else f"from {low:g}" if low is not None else ""
        if not text and field.get("type") in ("enum", "number", "string"):
            text = {"enum": "a choice", "number": "a number", "string": "a text"}[field["type"]]
        return f"{text or 'a choice of the project'} {unit}".strip()

    def fields_of(self, block, variant):
        """What an operation of a device takes and what it answers, from the command it is made of: [(side, field), ...]."""
        device = block.get("device") or {}
        source = self.contracts.get(device.get("contract")) or self.devices.get(device.get("device_type")) or {}
        command = next((c for c in source.get("commands", []) if c["id"] == variant.get("op")), None)
        if command is None:
            return []
        side = variant.get("dir") or ("write" if "write" in command else "read")
        own = variant.get("args") or {}
        takes = [("in", {**f, **{k: v for k, v in (own.get(f["id"]) or {}).items() if k in ("alias", "description", "unit")}})
                 for f in (command[side].get("args") or {}).get("fields", [])]
        answers = command[side].get("returns") if side == "read" else None
        keys = {f["id"] for _, f in takes}
        gives = [] if not answers else [f for f in answers["fields"] if f["id"] not in keys] if answers.get("fields") else [{"id": "value", **answers}]
        return takes + [("out", f) for f in gives]

    def one(self, name):
        block = self.found[name]
        said = lambda item: Writer.escaped(item.get("description", ""))
        title = lambda item: Writer.escaped(item.get("alias") or item.get("label") or item["id"])
        enable = block.get("enable") or {"alias": "Run when", "description": "When the block runs. Not wired: always."}
        eno = block.get("eno") or {"alias": "When done", "description": "On for each pass the block did its work."}
        sides = [(side, self.pins(block.get(f"{side}s"))) for side in ("input", "output")]
        pins = [(title(enable), "input", said(enable)), *((title(p), side, said(p)) for side, all_of in sides if side == "input" for p in all_of),
                *((title(f), "input or a setting", said(f)) for f in block.get("fields", []) if f.get("input")),
                (title(eno), "output", said(eno)), *((title(p), side, said(p)) for side, all_of in sides if side == "output" for p in all_of)]
        covered = {p.get("overrides") for p in self.pins(block.get("inputs"))}
        fields = [f for f in block.get("fields", []) if not f.get("hidden") and f["id"] not in covered]
        operations, names = [], {}
        for variant in block.get("variants", []):
            of = [*self.fields_of(block, variant), *(("setting", f) for f in variant.get("fields", []) if not f.get("hidden"))]
            shown = [f"{title(f)}{' (output)' if side == 'out' else ''}" for side, f in of]
            operations.append((title(variant), said(variant), ", ".join(shown), Writer.escaped((variant.get("activation") or {}).get("text", ""))))
            names[variant["id"]] = {"alias": variant["alias"], "pins": {f["id"]: f.get("alias") or f.get("label") or f["id"] for _, f in of}}
        for_drawing = {
            "alias": block["alias"], "category": block["category"], "enable": enable["alias"], "eno": eno["alias"],
            "pins": {p["id"]: p["alias"] for _, all_of in sides for p in all_of if "id" in p} | {f["id"]: f["alias"] for f in block.get("fields", [])},
            "options": {f["id"]: [o["alias"] for o in f["options"]] for f in block.get("fields", []) if f.get("options")},
            **({"variants": names} if names else {}),
        }
        return "\n".join([
            f'<script type="application/json" id="block-names">{json.dumps(for_drawing, ensure_ascii=False).replace("<", chr(92) + "u003c")}</script>',
            '<details class="ref"><summary>Pins and settings</summary>', '<div class="commands">', f"<p>{Writer.escaped(block['activation']['text'])}</p>",
            *table("Pins", ("Pin", "Side", "What it is"), pins),
            *table("Settings", ("Setting", "What it can be", "What it is for"), [(title(f), Writer.escaped(self.takes(f)), said(f)) for f in fields]),
            *table("Operations", ("Operation", "What it does", "Its pins and settings", "When"), operations), "</div>", "</details>"]) + "\n"


def hex_of(data):
    """The bytes for a reader: 2F 12 00, many zeros as 00×50."""
    parts, at = [], 0
    for run in re.finditer(rb"\x00{%d,}" % ZEROS, data):
        parts += [data[at:run.start()].hex(" ").upper(), f"00×{len(run[0])}"]
        at = run.end()
    return " ".join(filter(None, [*parts, data[at:].hex(" ").upper()]))


class Wire:
    """The bytes of a frame's fields, from the structs, the numbers and the command tables of the C code."""

    def __init__(self):
        self.code = "\n".join(path.read_text(encoding="utf-8") for path in sorted(COMPONENTS.rglob("*.[ch]"))
                              if "host_test" not in path.parts)
        self.known = {}
        self.enums = {name: kind for kind, name in re.findall(r"typedef enum \w+ : (\w+) \{[^{}]*\} (\w+);", self.code)}

    def find(self, pattern, what):
        found = re.search(pattern, self.code, re.M | re.S)
        if not found:
            raise DocsError(f"data-wire: {what} is not in runit-esp/components")
        return found

    def table(self, name):
        """The rows of a table of macros, `#define NAME(X, P) ...`."""
        return self.find(rf"^#define {name}\(\w+, \w+\)((?:[^\n]*\\\n)*[^\n]*)", name)[1]

    def row(self, table, name):
        """The number of a row of commands or events: X(P, NAME, 0x02, ..."""
        found = re.search(rf"X\(P, {name},\s*(\w+)", self.table(table))
        if not found:
            raise DocsError(f"data-wire: {table} has no {name}")
        return int(found[1], 0)

    def number(self, name):
        if name not in self.known:
            self.known[name] = self.look_up(name)
        return self.known[name]

    def look_up(self, name):
        if module := re.search(rf"^MODULE_ID_DECLARE\({name},\s*(\w+)\)", self.code, re.M):
            return int(module[1], 0)
        if event := re.fullmatch(r"(\w+)_EV_(\w+?)(_FLAGS)?", name):
            module, lane = self.find(rf"^SYS_EVENTS_DECLARE\({event[1]}, (\w+), (\w+)\)", name).groups()
            if not event[3]:
                return self.value(f"EVT_TAG({module}, {self.row(event[1] + '_EVENTS', event[2])})")
            flags = re.search(rf"X\(P, {event[2]},\s*\w+,\s*(\w+)", self.table(event[1] + "_EVENTS"))[1]
            lanes = re.findall(r"X\((\w+)\)", self.find(r"^#define SYS_EVENT_LANES\(X\)((?:[^\n]*\\\n)*[^\n]*)", "the lanes")[1])
            return self.value(f"{flags} | SYS_EVENT_FLAG_LANE({lanes.index(lane)})")
        if command := re.fullmatch(r"(\w+?)_(OP_\w+)", name):
            own = re.search(rf"^SYS_DEVICE_OWN_DECLARE\({command[1]}\)", self.code, re.M)
            kind = re.search(rf"^SYS_DEVICE_CONTRACT_DECLARE\({command[1]}, (\w+)\)", self.code, re.M)
            code = self.row(command[1] + "_OPERATIONS", command[2])
            of = "SYS_DEVICE_CONTRACT_OWN" if own else kind and kind[1]
            return self.value(f"SYS_DEVICE_OP({of}, {code})") if of else code
        if block := re.search(rf"^VM_BLOCK_TYPE_DEFINE\({name}, (\d+)", self.code, re.M):
            return int(block[1])
        if define := re.search(rf"^#define {name}[ \t]+(.+?)\s*(?://|/\*|$)", self.code, re.M):
            return self.value(define[1])
        # A member of an enum: its value, or one more than the member before it.
        member = self.find(rf"enum\b[^{{}};]*\{{((?:(?!\}}).)*?)\b{name}\b\s*(?:=\s*([^,}}]+?)\s*)?(?:,|//|/\*|\}})", name)
        if member[2]:
            return self.value(member[2])
        before = re.findall(r"^\s*([A-Z]\w+)\b", re.sub(r"/\*.*?\*/|//[^\n]*", "", member[1], flags=re.S), re.M)
        return self.number(before[-1]) + 1 if before else 0

    def value(self, text):
        """The value of a C expression of numbers, names of the code and macros of one line."""
        text = re.sub(r"\((?:u?int\d+_t)\)", "", text)
        while call := re.search(r"\b([A-Z]\w*)\(([^()]*)\)", text):
            names, body = self.find(rf"^#define {call[1]}\(([^)]*)\)[ \t]+(.+?)\s*(?://|/\*|$)", call[1]).groups()
            body = re.sub(r"\((?:u?int\d+_t)\)", "", body)
            for name, given in zip(names.split(","), call[2].split(",")):
                body = re.sub(rf"\b{name.strip()}\b", f"({given.strip()})", body)
            text = text.replace(call[0], f"({body})")
        text = re.sub(r"\b(0x[0-9A-Fa-f]+|\d+)[uUlL]*\b", lambda n: str(int(n[1], 0)), text)
        text = re.sub(r"\b[A-Za-z_]\w*\b", lambda n: str(self.number(n[0])), text)
        if not re.fullmatch(r"[\d\s()|&<>+*-]+", text):
            raise DocsError(f"data-wire: cannot work out {text}")
        return eval(text, {"__builtins__": {}})  # digits and operators only

    def fields(self, body):
        """The fields of a struct's body: its name -> its type, how many of it (None: no array)."""
        body = re.sub(r"/\*.*?\*/|//[^\n]*", "", body, flags=re.S)
        return {name: (self.enums.get(kind, kind), count and self.value(count))
                for kind, name, count in re.findall(r"(\w+)\s+(\w+)(?:\[(\w*)\])?\s*;", body)}

    @staticmethod
    def pack(kind, count, value, what):
        if kind not in NUMBERS:
            raise DocsError(f"data-wire: {what} is a {kind}, name its field")
        size, signed = NUMBERS[kind]
        if isinstance(value, bytes):
            if not count or len(value) > count:
                raise DocsError(f"data-wire: the text does not fit {what}")
            return value.ljust(count, b"\0")
        return value.to_bytes(size, "little", signed=signed)

    def item(self, text):
        if error := re.fullmatch(r"(\w+)\{(.*)\}", text):
            return self.error(error[1], [part for part in error[2].split(",") if part.strip()])
        what, _, value = text.partition("=")
        what, value = what.strip(), value.strip()
        if what == "f32":
            return binary.pack("<f", float(value))
        if what == "text":
            return value[1:-1].encode()
        value = value[1:-1].encode() if value.startswith("'") else self.value(value)
        if short := re.fullmatch(r"([ui])(8|16|32|64)", what):
            return self.pack(f"{'u' if short[1] == 'u' else ''}int{short[2]}_t", None, value, what)
        struct, _, field = what.partition(".")
        fields = self.fields(self.find(rf"typedef struct[^{{;]*\{{([^{{}}]*)\}} {struct};", struct)[1])
        if field not in fields:
            raise DocsError(f"data-wire: {struct} has no field {field}")
        return self.pack(*fields[field], value, what)

    def error(self, tag, values):
        """A node of an error record: [tag u32][len u8][payload] (err_record.h)."""
        row = self.find(rf"X\(M, {tag},\s*(\d+),\s*\w+,\s*\{{([^{{}}]*)\}}\)", tag)
        table = re.findall(r"^#define (\w+)\(X, M\)", self.code[:row.start()], re.M)[-1]
        module = self.find(rf"^\s*ERR_TAGS_DECLARE\((\w+), {table}\)", table)[1]
        fields = self.fields(row[2])
        if len(fields) != len(values):
            raise DocsError(f"data-wire: {tag} has the values {', '.join(fields)}")
        data = b"".join(self.pack(*field, self.value(value), tag) for field, value in zip(fields.values(), values))
        number = 0 if module == "MODULE_ID_CORE" else self.number(module)
        return (number << 16 | int(row[1])).to_bytes(4, "little") + bytes([len(data)]) + data

    def frame(self, found):
        spans = found[2].count("<span")
        fields = FIELD.findall(found[2])
        if not fields:
            return found[0]
        if len(fields) != spans:
            raise DocsError("data-wire: a drawn frame has it in some fields only: " + one_line(found[2])[:200])
        # From the last field to the first: a length needs what comes after it.
        whole = []
        for _, wire, *_ in reversed(fields):
            wire = re.sub(r"bytes of (\d+)(?: after (\d+))?", lambda n: str(sum(map(len, whole[int(n[2] or 0):][:int(n[1])]))), html.unescape(wire))
            whole.insert(0, b"".join(self.item(item.strip()) for item in wire.split(";")))
        left = iter(whole)

        def filled(field):
            data = next(left)
            shown = hex_of(data[:FIELD_BYTES]) + (" …" if len(data) > FIELD_BYTES else "")
            return f'{field[1]} data-wire="{field[2]}"{field[3]}{field[4]}<b>{shown}</b>'

        body = FIELD.sub(filled, found[2])
        data = b"".join(whole)
        return f'{found[1]}{body}{found[3]}\n<p class="whole">{len(data)} bytes: <code>{hex_of(data)}</code></p>'


def file_text(path, first, last):
    """A file of the project, or the part of it a page shows."""
    source = ROOT / path
    if not source.is_file():
        raise DocsError(f"file: there is no {path}")
    lines = source.read_text(encoding="utf-8").splitlines()
    if first:
        start = next((i for i, line in enumerate(lines) if first in line), None)
        end = len(lines) if last == "end" else next((i for i, line in enumerate(lines) if start is not None and i > start and last in line), None)
        if start is None or end is None:
            raise DocsError(f"file: {path} has no part from '{first}' to '{last}'")
        lines = lines[start:end]
    kind = "" if source.suffix in (".c", ".h", ".json") else ' class="plain"'  # code.js colours C and JSON
    return f"<pre{kind}><code>{html.escape(chr(10).join(lines).strip(chr(10)), quote=False)}</code></pre>\n"


def slug(text):
    """The id tree.js gives to a heading that has none: the same rule there."""
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


class Sections(HTMLParser):
    """The parts of a page a search can lead to: [title, id, text], the first the page itself."""

    HEADINGS = {"h1", "h2", "h3", "h4", "summary"}
    SKIPPED_TAGS = {"head", "svg", "pre", "script"}
    SKIPPED_CLASSES = {"bytes", "whole"}
    EMPTY = {"meta", "link", "img", "br", "hr", "input", "path", "rect", "circle"}

    def __init__(self, text):
        super().__init__()
        self.ids = set(re.findall(r'\bid="([^"]+)"', text))
        self.open, self.skipping, self.title = [], 0, None
        self.sections = []
        self.feed(text)
        self.sections = [[one_line(title), at, re.sub(r" (?=[.,;:?!)])", "", one_line(body))] for title, at, body in self.sections]

    def handle_starttag(self, tag, attributes):
        if tag in self.EMPTY:
            return
        attributes = dict(attributes)
        self.open.append((tag, attributes.get("id")))
        if self.skipping or tag in self.SKIPPED_TAGS or self.SKIPPED_CLASSES & set((attributes.get("class") or "").split()):
            self.skipping += 1
        elif tag in self.HEADINGS:
            parent = self.open[-2][1] if self.open[-2][0] in ("div", "section", "details") else None
            self.title = attributes.get("id") or parent or ""
            self.sections.append(["", self.title, ""])
        elif tag == "tr" and attributes.get("id"):
            self.sections.append(["", attributes["id"], ""])
            self.title = "row"

    def handle_startendtag(self, tag, attributes):
        pass

    def handle_endtag(self, tag):
        if tag in self.EMPTY:
            return
        while self.open and self.open.pop()[0] != tag:
            pass
        if self.skipping:
            self.skipping -= 1
        elif self.title is not None and (tag in self.HEADINGS or tag == "td"):
            section, self.title = self.sections[-1], None
            if tag != "h1" and not section[1]:
                section[1] = name = slug(section[0])
                number = 1
                while section[1] in self.ids:
                    number += 1
                    section[1] = f"{name}-{number}"
                self.ids.add(section[1])

    def handle_data(self, data):
        if self.sections and not self.skipping:
            self.sections[-1][0 if self.title is not None else 2] += data + ("" if self.title is not None else " ")


# The colour of a box in a diagram by the page it leads to: a part of the firmware has one, everywhere (docs.css, `.e-*`).
ELEMENTS = {
    "e-app": "app",
    "e-program": "vm vm-objects vm-accessors vm-json blocks",
    "e-devices": "devices chip-devices external-chips sensors power-chips displays virtual-devices device-interface device-registry "
                 "contracts contract-io contract-hbridge contract-buses contract-uart contract-sensor contract-display contract-power "
                 "contract-event packages package-write",
    "e-links": "providers provider-interface provider-console provider-uart provider-bluetooth provider-mqtt sessions boards bluetooth "
               "wifi mqtt",
    "e-core": "core core-tools router data-matrix",
    "e-reports": "events errors log watches",
    "e-safety": "safe-state fault-policy",
    "e-storage": "actions updates",
    "e-board": "board-start power screens",
    "e-sys": "sys",
}
ELEMENT_OF = {f"{page}.html": element for element, names in ELEMENTS.items() for page in names.split()}
MANAGES = {"device-registry.html", "sessions.html", "boards.html"}


def colour_problems(text):
    """The boxes of the diagrams whose colour is not that of the part they lead to. A box may lead into its own page with any."""
    for figure in re.findall(r'<figure class="diagram.*?</figure>', text, re.S):
        for tag, inside in re.findall(r"<a\b([^>]*)>(.*?)</a>", figure, re.S):
            to = (re.search(r'href="([^"#]*)', tag) or ["", ""])[1]
            classes = (re.search(r'class="([^"]*)"', tag) or ["", ""])[1].split()
            element = ELEMENT_OF.get(to)
            if element is None or "outside" in classes:
                continue
            name = (re.search(r'class="name"[^>]*>([^<]*)', inside) or ["", "without a name"])[1]
            if element not in classes:
                yield f"the box {name} leads to {to}, so its class is {element}"
            elif to in MANAGES and "deep" not in classes:
                yield f"the box {name} leads to {to}, which manages the rest: its class is {element} deep"


DESCRIPTION = re.compile(r'<meta name="description" content="([^"]*)">')
# Which script a page needs, and by what in it.
SCRIPTS = (("code.js", "<pre"), ("follow.js", "data-follow="), ("block-models.js", 'class="sim"'), ("block-sim.js", 'class="sim"'),
           ("block-scenes.js", 'class="sim"'))


def framed(page, text):
    """The page with its frame made anew: only what is between <main> and </main> is written by hand, and its description."""
    main = re.search(r"<main>.*</main>", text, re.S)
    if main is None:
        raise DocsError(f"{page.relative_to(ROOT).as_posix()} has no <main>")
    heading = one_line(re.sub(r"<.*?>", "", (re.search(r"<h1>(.*?)</h1>", main[0]) or ["", ""])[1]))
    lead = one_line(re.sub(r"<.*?>", "", (re.search(r"<p[^>]*>(.*?)</p>", main[0], re.S) or ["", ""])[1]))
    described = DESCRIPTION.search(text)
    up = "../" * len(page.relative_to(PAGES).parts[:-1])
    scripts = ["tree.js", *(name for name, sign in SCRIPTS if sign in main[0])]
    return "\n".join([
        "<!DOCTYPE html>", '<html lang="en">', "<head>", '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        f"<title>{heading}{'' if page == PAGES / 'index.html' else ' · runIT architecture'}</title>",
        f'<meta name="description" content="{described[1] if described else html.escape(html.unescape(lead))}">',
        f'<link rel="icon" href="{up}../assets/favicon.svg" type="image/svg+xml">', f'<link rel="stylesheet" href="{up}docs.css">',
        f'<script src="{up}../assets/theme.js"></script>',
        *(f'<script src="{up}{name}"></script>' for name in scripts), "</head>", "<body>", main[0], "</body>", "</html>", ""])


def layout_problems(pages):
    """Where a page is not laid out as all are (docs/architecture/README.md), or a link leads nowhere."""
    classes = set(re.findall(r"\.([a-zA-Z][\w-]*)", (PAGES / "docs.css").read_text(encoding="utf-8")))
    bare = {page: re.sub(r"<pre.*?</pre>", "", text, flags=re.S) for page, text in pages.items()}
    ids = {}
    for page, text in pages.items():
        sections = Sections(text)
        ids[page] = sections.ids | {row[1] for row in sections.sections}
    for page, text in bare.items():
        name = page.relative_to(PAGES).as_posix()
        if not re.search(r"<main>\s*<h1>[^\n]*</h1>\s*<p\b", text) or text.count("<h1") != 1:
            yield f"{name}: it starts with one <h1> and a <p> that says what it is about"
        if "<h2>" in text:
            yield f"{name}: an <h2> has no id"
        if 'id="reference"' in text and re.findall(r'<h2 id="([^"]+)"', text)[-1] != "reference":
            yield f"{name}: the Reference comes last"
        for problem in colour_problems(text):
            yield f"{name}: {problem}"
        if re.search(r'<style|\sstyle="', text):
            yield f"{name}: styles are in docs.css only"
        unknown = {c for found in re.findall(r'class="([^"]+)"', text) for c in found.split()} - classes
        if unknown:
            yield f"{name}: docs.css has no class {', '.join(sorted(unknown))}"
        for link in re.findall(r'<a\b[^>]*?href="([^"]+)"', text):
            if link.startswith(("https://", "http://")):
                continue
            path, _, at = link.partition("#")
            to = (page.parent / path).resolve() if path else page
            if to not in pages or (at and at not in ids[to]):
                yield f"{name}: the link {link} leads nowhere"


def index_of(pages):
    rows = []
    for page, text in pages.items():
        sections = Sections(text).sections
        rows.append([page.relative_to(PAGES).as_posix(), *sections])
    return ("// Made by tools/docs-api.py, never edited by hand: [page, [title, id, text], ...] for search.js.\n"
            "globalThis.DOCS_INDEX = [\n" + "".join(json.dumps(row, ensure_ascii=False) + ",\n" for row in rows) + "]\n")


def main(arguments):
    if arguments not in ([], ["--check"]):
        raise DocsError("usage: python tools/docs-api.py [--check]")
    pages = {path: path.read_text(encoding="utf-8") for path in sorted(PAGES.rglob("*.html"))}
    places, headers = {}, []
    for page, text in pages.items():
        name = page.relative_to(ROOT).as_posix()
        blocks = list(BLOCK.finditer(text))
        if len(blocks) != len(OPENING.findall(text)):
            raise DocsError(f"{name}: a marker is not whole: <!-- api header.h: symbols --> ... <!-- /api -->")
        for block in blocks:
            if not (COMPONENTS / block["header"]).is_file():
                raise DocsError(f"{name}: no header {block['header']} in runit-esp/components")
            headers.append(block["header"])
            for symbol in block["symbols"].split():
                if symbol in places:
                    raise DocsError(f"{name}: {symbol} is described twice, also in {places[symbol].relative_to(ROOT).as_posix()}")
                places[symbol] = page
    writer = Writer(*run_doxygen(sorted(set(headers))), places) if headers else None
    modules = Modules({c["module"]: page for page, text in pages.items() for c in COMMANDS.finditer(text)})
    uses = Uses({name: page for page, text in pages.items() for found in USES.finditer(text)
                 for name in found["of"].split()}, pages)
    described = {}
    for page, text in pages.items():
        for found in DRIVER.finditer(text):
            heading = [*re.finditer(r'<h2 id="([\w-]+)">(.*?)</h2>', text[:found.start()])][-1]
            for name in (names := tuple(found["of"].split())):
                described[name] = (names, page, heading[1], heading[2])
    drivers = Drivers(described, modules)
    missing = drivers.without_guide({found["of"] for text in pages.values() for found in GUIDE.finditer(text)})
    if missing:
        raise DocsError(f"no page shows the guides of {', '.join(missing)}: <!-- guide NAME -->")
    blocks_of = Blocks({found["of"]: page for page, text in pages.items() for found in ONE_BLOCK.finditer(text)}, drivers.enums)
    wire = Wire()
    stale = []
    for page, text in pages.items():
        made = MODULES.sub(lambda b: b[1] + modules.all() + b[3], text)
        made = USES.sub(lambda b: b[1] + uses.line(page, b["of"].split()) + b[4], made)
        made = COMMANDS.sub(lambda b: b[1] + modules.one(b["module"]) + b[4], made)
        made = DRIVER.sub(lambda b: b[1] + drivers.one(b["of"].split()) + b[4], made)
        made = GUIDE.sub(lambda b: b[1] + drivers.guide(b["of"]) + b[4], made)
        made = BLOCKS.sub(lambda b: b[1] + blocks_of.all() + b[3], made)
        made = ONE_BLOCK.sub(lambda b: b[1] + blocks_of.one(b["of"]) + b[4], made)
        made = DRIVERS.sub(lambda b: b[1] + drivers.all() + b[3], made)
        made = BLOCK.sub(lambda b: b[1] + writer.block(page, b["header"], b["symbols"].split()) + b[5], made)
        made = FILE.sub(lambda b: b[1] + file_text(b["path"], b["first"], b["last"]) + b[6], made)
        made = framed(page, FRAME.sub(wire.frame, made))
        if made != text:
            stale.append(page.relative_to(ROOT).as_posix())
            pages[page] = made
            if not arguments:
                page.write_text(made, encoding="utf-8", newline="\n")
    if writer and writer.nowhere:
        raise DocsError("\n  ".join(["types no page describes, add each to an api marker:", *sorted(writer.nowhere.values())]))
    problems = list(layout_problems(pages))
    if problems:
        raise DocsError("\n  ".join(["pages that are not laid out as the others:", *problems]))
    index = index_of(pages)
    if not INDEX.is_file() or INDEX.read_text(encoding="utf-8") != index:
        stale.append(INDEX.relative_to(ROOT).as_posix())
        if not arguments:
            INDEX.write_text(index, encoding="utf-8", newline="\n")
    if arguments and stale:
        raise DocsError("not up to date with the code, run python tools/docs-api.py: " + ", ".join(stale))
    print(f"docs-api: {len(places)} symbols, " + (f"written: {', '.join(stale)}" if stale else "up to date"))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except DocsError as error:
        sys.exit(f"docs-api: {error}")
