import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { List, ListTodo, Search, SquareKanban } from 'lucide-react';
import { cn } from '@mantle/web-ui/lib/utils';
import { Button } from '@mantle/web-ui/ui/button';
import { Input } from '@mantle/web-ui/ui/input';
import { MasterDetail } from '@mantle/web-ui/ui/master-detail';
import { SectionCard } from '@mantle/web-ui/ui/section-card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@mantle/web-ui/ui/select';
import { TaskBoard } from '@/app/(app)/tasks/task-board';
import { taskInfo, type TaskRow } from '@/app/(app)/tasks/task-detail';
import { TaskFilesCard } from '@/app/(app)/tasks/task-files';
import { PRIORITIES, STATUS_BADGE, STATUS_LABEL } from '@/app/(app)/tasks/task-meta';
import { TaskTodos } from '@/app/(app)/tasks/task-todos';
import { tasksAdapter } from '@/components/item-tree/kinds/dated';
import { ItemHeader } from '@/components/layout/item-header';
import { useZenMode } from '@/components/layout/zen-mode';
import { NoteMarkdown } from '@/components/note-markdown';
import { sharedQuery } from '@/components/shared/shared-queries';
import { boxBase, sharedTaskFilePath } from '@/lib/shared-boxes';
import type { TaskFile } from '@/lib/task-files';
import type { SharedView } from './shared-client';
import type { ItemProps } from './shared-item';
import { SharedReadState } from './shared-parts';
import { SharedTreeScreen } from './shared-tree-screen';

/** The shared tasks, laid out as the Tasks screen (tasks-client.tsx): the
 *  tree, or the board. */
export function SharedTasks(view: SharedView) {
  const { place, go } = view;
  if (place.board) return <Board {...view} />;
  return (
    <SharedTreeScreen
      view={view}
      kind="tasks"
      adapter={tasksAdapter}
      next="Select a task."
      layout={{ id: 'tasks' }}
      actions={
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Board view"
          title="Board view"
          onClick={() => go({ board: true })}
        >
          <SquareKanban />
        </Button>
      }
    >
      {(id) => <TaskItem key={id} {...view} id={id} />}
    </SharedTreeScreen>
  );
}

/** The most tasks the box answers at once, as on the Tasks screen. */
const MOST = 500;

/** Every task by its status. A card opens its task beside the board. */
function Board(view: SharedView) {
  const { at, box, place, go } = view;
  const { zen } = useZenMode();
  const [find, setFind] = useState('');
  const [priority, setPriority] = useState('all');
  const query = useQuery(
    sharedQuery<{ tasks: TaskRow[]; total: number }>(at, 'task_list', { limit: MOST }),
  );
  if (!query.data) return <SharedReadState query={query} boxName={box.name} />;
  const { tasks, total } = query.data;
  const q = find.trim().toLowerCase();
  const shown = tasks.filter(
    (t) =>
      (priority === 'all' || t.priority === priority) &&
      `${t.title} ${t.body} ${t.tags.join(' ')}`.toLowerCase().includes(q),
  );
  const board = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Tasks
        </h2>
        <div className="relative ml-2 min-w-40 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={find}
            onChange={(e) => setFind(e.target.value)}
            placeholder="Search tasks…"
            className="h-9 pl-8"
          />
        </div>
        <Select value={priority} onValueChange={setPriority}>
          <SelectTrigger size="sm" className="w-36" aria-label="Filter by priority">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All priorities</SelectItem>
            {PRIORITIES.map((p) => (
              <SelectItem key={p} value={p}>
                {p}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          size="icon-sm"
          className="ml-auto"
          aria-label="List view"
          title="List view"
          onClick={() => go({ item: place.item })}
        >
          <List />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin md:flex md:flex-col md:overflow-hidden">
        <TaskBoard
          tasks={shown}
          selectedId={place.item}
          onSelect={(item) => go({ board: true, item })}
        />
      </div>
      {total > tasks.length && (
        <p className="border-t border-border px-3 py-1.5 text-xs text-muted-foreground">
          Showing {tasks.length} of {total} tasks. The list view has them all.
        </p>
      )}
    </div>
  );
  if (!place.item) return board;
  return (
    <MasterDetail
      id="tasks-board"
      listFills
      detailFirst
      listCollapsed={zen}
      itemOpen
      onBack={() => go({ board: true })}
      list={board}
      detail={<TaskItem key={place.item} {...view} id={place.item} />}
    />
  );
}

/** One shared task, read only, as the Tasks screen shows its own. */
function TaskItem({ at, box, id }: ItemProps) {
  const query = useQuery(sharedQuery<TaskRow & { files?: TaskFile[] }>(at, 'task_get', { id }));
  const task = query.data;
  if (!task) return <SharedReadState query={query} boxName={box.name} />;
  const files = task.files ?? [];
  return (
    <div>
      <ItemHeader
        sticky
        section="Tasks"
        visual={<ListTodo className="size-4" aria-hidden />}
        title={
          <span className={cn(task.status === 'done' && 'text-muted-foreground line-through')}>
            {task.title}
          </span>
        }
        badges={
          <span
            className={cn(
              'inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[11px] font-medium',
              STATUS_BADGE[task.status],
            )}
          >
            {STATUS_LABEL[task.status]}
          </span>
        }
        info={taskInfo(task)}
        infoLabel="About this task"
      />
      <div className="space-y-4 p-4 md:p-6">
        {task.body && (
          <SectionCard title="Description">
            {/* No picture loads from a task's text, as on the Tasks screen. */}
            <article className="prose prose-sm dark:prose-invert max-w-none prose-accent">
              <NoteMarkdown content={task.body} assetPath={noPicture} linkBase={boxBase(box)} />
            </article>
          </SectionCard>
        )}
        {files.length > 0 && (
          <TaskFilesCard
            taskId={id}
            files={files}
            pathOf={(taskId, f, part) => sharedTaskFilePath(at, taskId, f.id, part, f.filename)}
          />
        )}
        {task.todos.length > 0 && <TaskTodos todos={task.todos} />}
        {task.summary && (
          <SectionCard title="Indexed summary">
            <p className="text-sm text-muted-foreground">{task.summary}</p>
          </SectionCard>
        )}
      </div>
    </div>
  );
}
const noPicture = () => null;
