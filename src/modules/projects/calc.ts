/** Percentual concluído (0–100) pelas tarefas. */
export function projectProgress(tasks: { done: boolean }[]): number {
  if (!tasks.length) return 0;
  return Math.round((tasks.filter((t) => t.done).length / tasks.length) * 100);
}
