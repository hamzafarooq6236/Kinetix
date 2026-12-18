"""Parses sequence_specs.py and fails when a diagram uses a class or operation that class_model.py does not declare."""
import re

import class_model
from sequence_specs import ALIAS, EXTERNAL, SPECS

UI = "Kinetix Interface"
TRIVIAL = {3, 4, 6, 9, 16, 17, 20, 25, 34, 35, 37, 38, 40, 42, 53, 63}
ENTITIES = {e[0] for e in class_model.ENTITIES}
CLASSES = ENTITIES | {s[0] for s in class_model.SERVICES}


def parse(spec):
    """Returns (participants in order of appearance, steps). A step is (kind, source, target, label)."""
    uid, _, _, human, _, text = spec
    people, steps, depth = [], [], []

    def resolve(code):
        cls, _, inst = code.partition("_")
        name = human if code == "A" else UI if code == "U" else ALIAS.get(code) or EXTERNAL.get(code) or (f"{inst}:{cls}" if inst else code)
        assert name and (name.split(":")[-1] in CLASSES or code in ("A", "U") or code in EXTERNAL), f"{uid}: unknown participant {code}"
        if name not in people:
            people.append(name)
        return name

    for line in text.strip().splitlines():
        if m := re.fullmatch(r"(alt|opt|loop) \[(.+)\]", line):
            depth.append(m[1])
            steps.append(("open", m[1], None, f"[{m[2]}]"))
        elif m := re.fullmatch(r"else \[(.+)\]", line):
            assert depth and depth[-1] == "alt", f"{uid}: else outside alt"
            steps.append(("else", None, None, f"[{m[1]}]"))
        elif line == "end":
            depth.pop()
            steps.append(("end", None, None, ""))
        else:
            m = re.fullmatch(r"(\w+)([>*~])(\w+)(?: (.+))?", line)
            assert m, f"{uid}: cannot read {line!r}"
            source, target, label = resolve(m[1]), resolve(m[3]), m[4]
            if m[2] == "*":
                assert target.split(":")[-1] in ENTITIES and not label, f"{uid}: only entities are created: {line}"
                steps.append(("create", source, target, "«create»"))
                continue
            assert label, f"{uid}: message without text: {line}"
            if m[2] == ">" and target.split(":")[-1] in CLASSES:
                name = label.split("(")[0]
                declared = {o.split("(")[0]: o for o in class_model.operations(target.split(":")[-1])}
                assert name in declared, f"{uid}: {target} does not declare {name}()"
                label = label if "(" in label else declared[name]
            steps.append(("call" if m[2] == ">" else "return", source, target, label))
    assert not depth, f"{uid}: fragment not closed"
    created = [t[2] for t in steps if t[0] == "create"]
    assert len(created) == len(set(created)), f"{uid}: an object is created twice"
    assert len(people) <= 8, f"{uid}: {len(people)} participants: {people}"
    return people, steps


def check():
    class_model.check()
    assert {int(s[0][3:]) for s in SPECS} == set(range(1, 66)) - TRIVIAL, "use case coverage"
    return sum(len(parse(s)[1]) for s in SPECS)


if __name__ == "__main__":
    print(len(SPECS), "diagrams,", check(), "steps, every message is declared in class_model.py")
