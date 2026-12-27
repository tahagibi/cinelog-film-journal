// A portable link to the parent in this review, also readable by older clients.
export function replyLink(id: string) {
  return `[↩](#comment-${id})\n`;
}
export function parseReply(body: string) {
  const match = /^\[↩\]\(#comment-([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})\)\n/i.exec(body);
  return { parent: match?.[1], text: match ? body.slice(match[0].length) : body };
}
export function threadRows<T extends { id: string; body: string }>(rows: T[]) {
  const children = new Map<string, T[]>(),
    seen = new Set<string>(),
    roots: T[] = [];
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    const { parent } = parseReply(row.body);
    if (parent && seen.has(parent)) {
      const group = children.get(parent) ?? [];
      group.push(row);
      children.set(parent, group);
    } else roots.push(row);
    seen.add(row.id);
  }
  const stack = roots.reverse().map((row) => ({ row, depth: 0 }));
  const result = [];
  while (stack.length) {
    const { row, depth } = stack.pop()!;
    const { parent, text } = parseReply(row.body);
    result.push({ ...row, body: text, depth, parent });
    for (const child of (children.get(row.id) ?? []).reverse())
      stack.push({ row: child, depth: depth + 1 });
  }
  return result;
}
