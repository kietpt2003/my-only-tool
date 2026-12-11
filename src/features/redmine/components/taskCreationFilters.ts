export interface TaskCreationScope {
  onlyMyTasks: boolean;
  recentOnly: boolean;
  includeInactiveProjects: boolean;
  favoritesOnly: boolean;
}
export interface CreationTask {
  id: number;
  subject: string;
  parent?: { id: number };
  subtasks?: CreationTask[];
}
export interface CreationProject {
  id: number;
  name: string;
  identifier?: string;
  tasks?: CreationTask[];
  subProjects?: CreationProject[];
}

// Use the server's filtered tree for both pickers, including nested projects/tasks.
export function taskCreationOptions(tree: CreationProject[]) {
  const projects: Array<{ id: number; name: string; identifier?: string; level: number }> = [];
  const tasksByProject: Record<string, CreationTask[]> = {};
  const visitProjects = (items: CreationProject[], level: number) => {
    for (const project of items) {
      projects.push({ id: project.id, name: project.name, identifier: project.identifier, level });
      const tasks: CreationTask[] = [];
      const visitTasks = (items: CreationTask[], parent?: { id: number }) => {
        for (const task of items) {
          tasks.push({ ...task, parent: task.parent || parent });
          visitTasks(task.subtasks || [], { id: task.id });
        }
      };
      visitTasks(project.tasks || []);
      tasksByProject[String(project.id)] = tasks;
      visitProjects(project.subProjects || [], level + 1);
    }
  };
  visitProjects(tree, 0);
  return { projects, tasksByProject };
}
