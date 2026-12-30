# Runs a solution on one test case and records every step, for the debugger in the Solve editor.
# solve-debugger-worker.js loads this into Pyodide, so it runs in the browser and never on our server.
import ast
import builtins
import contextlib
import dis
import functools
import io
import json
import re
import sys
import traceback

FILE = "<solution>"
MOST_STEPS = 1_500
LONGEST_VALUE = 300
MOST_CALLS_DEEP = 6_000
MOST_ITEMS = 60
MOST_NODES = 60
MOST_PRINTED = 10_000
NOT_YET = "This problem’s test cases need a special setup that the debugger can’t do yet. Run still works."

# What LeetCode imports for everyone.
PRELUDE = """
import bisect, collections, functools, heapq, itertools, math, operator, random, re, string
from bisect import *
from collections import *
from copy import *
from functools import *
from heapq import *
from itertools import *
from math import *
from random import *
from typing import *
"""


# Python's own version of these uses the browser's small stack, which overflows a few hundred calls deep.
def lru_cache(maxsize=128, typed=False):
    def decorate(function):
        known = {}

        @functools.wraps(function)
        def cached(*args, **kwargs):
            key = (args, tuple(sorted(kwargs.items())))
            if key not in known:
                known[key] = function(*args, **kwargs)
            return known[key]

        cached.cache_clear = known.clear
        return cached

    return decorate(maxsize) if callable(maxsize) else decorate


def cache(function):
    return lru_cache(None)(function)


class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


class TooManySteps(BaseException):
    pass


class CannotRun(Exception):
    pass


def make_list(values):
    head = None
    for value in reversed(values or []):
        head = ListNode(value, head)
    return head


def make_tree(values):
    if not values or values[0] is None:
        return None
    root = TreeNode(values[0])
    waiting = [root]
    at = 1
    for node in waiting:
        for side in ("left", "right"):
            if at < len(values):
                if values[at] is not None:
                    child = TreeNode(values[at])
                    setattr(node, side, child)
                    waiting.append(child)
                at += 1
    return root


def show_list(node):
    parts, seen = [], set()
    while isinstance(node, ListNode):
        if id(node) in seen:
            return " → ".join([*parts, f"back to {show(node.val)}"])
        if len(parts) >= MOST_NODES:
            return " → ".join([*parts, "…"])
        seen.add(id(node))
        parts.append(show(node.val))
        node = node.next
    return " → ".join(parts)


def show_tree(root):
    values, waiting, seen = [], [root], set()
    while waiting and len(values) < MOST_NODES:
        node = waiting.pop(0)
        if not isinstance(node, TreeNode) or id(node) in seen:
            values.append("null")
            continue
        seen.add(id(node))
        values.append(show(node.val))
        waiting += [node.left, node.right]
    while values and values[-1] == "null":
        values.pop()
    return f"tree [{', '.join(values)}{', …' if waiting and any(waiting) else ''}]"


# Like repr, but it reads linked lists and trees, and stays short for large values.
def show(value, depth=0):
    if isinstance(value, ListNode):
        return show_list(value)
    if isinstance(value, TreeNode):
        return show_tree(value)
    kind = type(value)
    if value is None or kind in (bool, float):
        return repr(value)
    if isinstance(value, int):
        return repr(value) if value.bit_length() < 1_000 else f"a number of {value.bit_length()} bits"
    if kind is str:
        return repr(value if len(value) <= LONGEST_VALUE else value[:LONGEST_VALUE] + "…")
    if depth > 4:
        return "…"
    name = kind.__name__
    # Only the start of a long value is ever shown, so the rest isn't read.
    def some(parts):
        found, length = [], 0
        for part in parts:
            if len(found) >= MOST_ITEMS or length > LONGEST_VALUE:
                return [*found, "…"]
            found.append(part)
            length += len(part)
        return found

    if isinstance(value, dict):
        inside = "{" + ", ".join(some(f"{show(key, depth + 1)}: {show(item, depth + 1)}" for key, item in value.items())) + "}"
        return inside if kind is dict else f"{name}({inside})"
    if isinstance(value, (list, tuple, set, frozenset)) or name in ("deque", "dict_keys", "dict_values", "dict_items"):
        inside = ", ".join(some(show(item, depth + 1) for item in value))
        if kind is list:
            return f"[{inside}]"
        if isinstance(value, tuple):
            return f"({inside}{',' if len(value) == 1 else ''})"
        if kind is set:
            return "{" + inside + "}" if value else "set()"
        return f"{name}([{inside}])"
    if type(value).__module__ == FILE and type(value).__repr__ is object.__repr__:
        fields = getattr(value, "__dict__", {})
        return f"{name}({', '.join(f'{key}={show(field, depth + 1)}' for key, field in list(fields.items())[:8])})"
    if callable(value):
        return f"function {getattr(value, '__name__', name)}"
    try:
        return repr(value)
    except Exception:
        return f"a {name}"


def short(value):
    text = show(value)
    return text if len(text) <= LONGEST_VALUE else text[:LONGEST_VALUE] + "…"


def visible(name, value):
    return not name.startswith("__") and not (name.startswith(".") or type(value).__name__ == "module")


def variables(frame):
    found = []
    for name, value in frame.f_locals.items():
        if name == "self":
            found += [[f"self.{key}", short(field)] for key, field in getattr(value, "__dict__", {}).items()]
        elif visible(name, value):
            found.append([name, short(value)])
    return found[:40]


class Recorder:
    def __init__(self):
        self.steps = []
        self.output = io.StringIO()
        self.full = False
        self.failing = None

    def depth(self, frame):
        count = 0
        while frame:
            count += frame.f_code.co_filename == FILE and frame.f_code.co_name != "<module>"
            frame = frame.f_back
        return count

    def trace(self, frame, event, value):
        code = frame.f_code
        if code.co_filename != FILE:
            return None
        if code.co_name == "<module>":
            return None
        if event == "exception":
            self.failing = frame
        elif event == "line":
            self.failing = None
        if event not in ("line", "return"):
            return self.trace
        if self.output.tell() > MOST_PRINTED or len(self.steps) >= MOST_STEPS:
            self.full = True
            raise TooManySteps
        step = {
            "line": frame.f_lineno, "event": event, "name": code.co_name, "depth": self.depth(frame),
            "variables": variables(frame), "printed": self.output.tell(),
        }
        if event == "return":
            # A function that fails also "returns" None.
            if self.failing is frame:
                step["event"] = "raise"
            else:
                step["value"] = short(value)
                if code.co_flags & 0x20 and dis.opname[code.co_code[frame.f_lasti]] in ("YIELD_VALUE", "RESUME"):
                    step["event"] = "yield"
        self.steps.append(step)
        return self.trace


def find_node(root, wanted):
    waiting = [root]
    for node in waiting:
        if node and node.val == wanted:
            return node
        waiting += [child for child in (node.left, node.right) if child] if node else []
    return None


# Turns [1,2,3] into a linked list or a tree where the method asks for one.
def convert(value, annotation, earlier=()):
    kind = annotation if isinstance(annotation, str) else ast.unparse(annotation) if annotation else ""
    if "TreeNode" in kind and isinstance(value, int):
        # Lowest common ancestor gives two nodes of the tree by their value.
        return next((find_node(item, value) for item in earlier if isinstance(item, TreeNode)), None)
    for name, make in (("ListNode", make_list), ("TreeNode", make_tree)):
        if name in kind:
            nested = re.match(r"(typing\.)?(List|list)\[", kind)
            return [make(item) for item in value] if nested else make(value)
    return value


def read(line):
    try:
        return json.loads(line)
    except ValueError:
        try:
            return ast.literal_eval(line)
        except (ValueError, SyntaxError):
            raise CannotRun(f"This input can’t be read: {line[:80]}") from None


# The types in the starting code, because people often remove them from their own. A `pass` makes each empty method valid.
def types_in(starter):
    lines = []
    for line in starter.split("\n"):
        lines.append(line)
        if line.lstrip().startswith("def "):
            lines.append(" " * (len(line) - len(line.lstrip()) + 4) + "pass")
    try:
        tree = ast.parse("\n".join(lines))
    except SyntaxError:
        return {}
    return {(node.name, item.name): [argument.annotation for argument in item.args.args[1:]]
            for node in tree.body if isinstance(node, ast.ClassDef) for item in node.body if isinstance(item, ast.FunctionDef)}


# What to call: Solution's method, or a list of calls for problems that ask for a whole class.
def plan(tree, starter, lines):
    classes = {node.name: node for node in tree.body if isinstance(node, ast.ClassDef)}
    methods = lambda node: {item.name: item for item in node.body if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef))}
    wanted = re.findall(r"^class (\w+)", starter, re.M)
    names = re.findall(r"^    def (\w+)", starter, re.M)
    types = types_in(starter)
    target = classes.get(wanted[-1]) if wanted else None
    if not target:
        raise CannotRun(f"The code needs the class {wanted[-1] if wanted else 'Solution'} from the starting code.")
    if target.name == "Solution" and len(names) == 1:
        method = methods(target).get(names[0])
        if not method:
            raise CannotRun(f"The code needs the method {names[0]} from the starting code.")
        arguments = method.args.args[1:]
        annotations = types.get((target.name, names[0]), [])
        if len(annotations) != len(lines):
            raise CannotRun(NOT_YET)
        if len(arguments) < len(lines):
            raise CannotRun(f"{names[0]} needs the {len(lines)} inputs from the starting code.")
        values = []
        for line, annotation in zip(lines, annotations):
            values.append(convert(read(line), annotation, values))
        return target.name, [(names[0], values)], False
    if len(lines) != 2:
        raise CannotRun(NOT_YET)
    calls, inputs = read(lines[0]), read(lines[1])
    if not isinstance(calls, list) or not calls or calls[0] != target.name or not isinstance(inputs, list) or len(calls) != len(inputs):
        raise CannotRun(NOT_YET)
    ready = []
    for name, values in zip(calls, inputs):
        annotations = types.get((target.name, "__init__" if name == target.name else name), [])
        ready.append((name, [convert(value, annotations[at] if at < len(annotations) else None) for at, value in enumerate(values)]))
    return target.name, ready, True


def explain(error, code):
    line = getattr(error, "lineno", None) if isinstance(error, SyntaxError) else None
    if line is None:
        line = next((frame.lineno for frame in reversed(traceback.extract_tb(error.__traceback__)) if frame.filename == FILE), None)
    if isinstance(error, ModuleNotFoundError):
        return {"message": f"The debugger doesn’t have {error.name}. Run still works.", "line": line}
    if isinstance(error, RecursionError):
        return {"message": "Your code called itself more times than the debugger can follow. Try a smaller test case.", "line": line}
    message = error.msg if isinstance(error, SyntaxError) else str(error)
    return {"message": f"{type(error).__name__}{': ' + message if message else ''}"[:500], "line": line}


def debug(code, starter, lines):
    recorder = Recorder()
    result = {"steps": recorder.steps, "output": "", "full": False, "error": None, "returned": None}
    space = {"__name__": FILE, "__builtins__": builtins}
    exec(PRELUDE, space)
    # math's pow hides the usual one, which also takes a modulus.
    space.update(ListNode=ListNode, TreeNode=TreeNode, pow=builtins.pow, cache=cache, lru_cache=lru_cache)
    functools.cache, functools.lru_cache = cache, lru_cache
    limit = sys.getrecursionlimit()
    try:
        tree = ast.parse(code, FILE)
        # Some people uncomment these. The inputs are built from ours, so both must be the same class.
        tree.body = [node for node in tree.body if not (isinstance(node, ast.ClassDef) and node.name in ("ListNode", "TreeNode"))]
        name, calls, is_class = plan(tree, starter, lines)
        sys.setrecursionlimit(MOST_CALLS_DEEP)
        with contextlib.redirect_stdout(recorder.output):
            exec(compile(tree, FILE, "exec"), space)
            sys.settrace(recorder.trace)
            try:
                if is_class:
                    made = space[name](*calls[0][1])
                    answers = [None] + [getattr(made, call)(*values) for call, values in calls[1:]]
                    result["returned"] = short(answers)
                else:
                    call, values = calls[0]
                    answer = getattr(space[name](), call)(*values)
                    sys.settrace(None)
                    result["returned"] = short(answer)
                    # Problems such as Rotate Array change their input instead of returning something.
                    if answer is None and values:
                        result["changed"] = short(values[0])
            finally:
                sys.settrace(None)
    except TooManySteps:
        pass
    except CannotRun as error:
        result["error"] = {"message": str(error), "line": None, "setup": True}
    except BaseException as error:
        result["error"] = explain(error, code)
    finally:
        sys.setrecursionlimit(limit)
    result["full"] = recorder.full
    result["output"] = recorder.output.getvalue()[:MOST_PRINTED]
    return json.dumps(result)
