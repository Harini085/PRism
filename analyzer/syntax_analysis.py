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
    if not parser or not source:
        return [], False
    tree = parser.parse(source.encode("utf-8"))
    if tree.root_node.has_error:
        return [], False
    out=[]
    nodes=[tree.root_node]
    while nodes:
        node=nodes.pop()
        nodes.extend(reversed(node.named_children))
        if node.type not in FUNCTIONS:
            continue
        start=node.start_point.row+1
        end=node.end_point.row+1
        if not any(start <= n <= end for n in changed):
            continue
        # Report on a changed line inside the relevant function.
        line=min(n for n in changed if start<=n<=end)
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
            out.append(finding("CMP001","Complexity","Medium","Long changed function",file,line,"Split the function into smaller, focused functions."))
        if branches>=10 or max_depth>=4:
            out.append(finding("CMP002","Complexity","High","Complex changed function",file,line,"Reduce branching and nesting; extract focused helpers and add tests."))
    return out, True
