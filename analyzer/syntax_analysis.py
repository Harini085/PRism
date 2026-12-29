from bisect import bisect_left
from rules import finding

try:
    from tree_sitter import Language, Parser
    import tree_sitter_python, tree_sitter_javascript
    PARSERS = {
        "python": Parser(Language(tree_sitter_python.language())),
        "javascript": Parser(Language(tree_sitter_javascript.language())),
    }
except (ImportError, TypeError, ValueError):
    PARSERS = {}

FUNCTIONS = {"function_definition","function_declaration","function_expression","arrow_function","method_definition"}
BRANCHES = {"if_statement","elif_clause","for_statement","for_in_statement","while_statement","try_statement","catch_clause","switch_case","conditional_expression","with_statement"}

def ast_scan(file, lang, source, changed):
    parser = PARSERS.get(lang)
    if not parser or source is None:
        return [], False
    tree = parser.parse(source.encode("utf-8"))
    if tree.root_node.has_error:
        return [], False
    out=[]
    changed_sorted = sorted(changed) if changed is not None else None
    nodes=[tree.root_node]
    while nodes:
        node=nodes.pop()
        nodes.extend(reversed(node.named_children))
        if node.type not in FUNCTIONS:
            continue
        start=node.start_point.row+1
        end=node.end_point.row+1
        if changed_sorted is None:
            line = start
        else:
            i = bisect_left(changed_sorted, start)
            if i == len(changed_sorted) or changed_sorted[i] > end:
                continue
            line = changed_sorted[i]
        todo=[(node,0)]
        branches=0
        max_depth=0
        while todo:
            n, depth=todo.pop()
            if n != node and n.type in FUNCTIONS:
                continue
            if n.type in BRANCHES:
                depth += 1
                branches += 1
                max_depth=max(max_depth, depth)
            todo.extend((child,depth) for child in n.named_children)
        if end-start+1 > 60:
            out.append(finding("CMP001","Complexity","Medium",("Long function" if changed is None else "Long changed function"),file,line,"Split the function into smaller, focused functions."))
        if branches>=10 or max_depth>=4:
            out.append(finding("CMP002","Complexity","High",("Complex function" if changed is None else "Complex changed function"),file,line,"Reduce branching and nesting; extract focused helpers and add tests."))
    return out, True
