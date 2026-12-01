export function membersLabel(count: number): string {
  return count === 1 ? "1 student" : `${count} students`;
}

/** "Class 9 · 24 students", or just the count when the group has no class. */
export function groupDetails(group: {
  class_level: number | null;
  member_count: number;
}): string {
  return [
    group.class_level === null ? null : `Class ${group.class_level}`,
    membersLabel(group.member_count),
  ]
    .filter(Boolean)
    .join(" · ");
}
