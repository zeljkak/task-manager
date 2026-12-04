export function canEditTask(user, task) {
  return Boolean(
    user && (
      task?.createdBy?.id === user.id ||
      task?.assignedTo?.id === user.id ||
      user.roleId === 1
    )
  );
}

export function isAdmin(user) {
  return Boolean(
    user && (
      user.roleId === 1
    )
  );
}