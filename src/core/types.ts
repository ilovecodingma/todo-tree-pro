export type Priority = 'high' | 'medium' | 'low' | 'none';
export type GroupBy = 'priority' | 'file' | 'tag';

export interface TodoItem {
  file: string;
  /** 0-based line */
  line: number;
  /** 0-based column of the tag */
  column: number;
  tag: string;
  priority: Priority;
  assignee?: string;
  text: string;
}

export interface TodoGroup {
  label: string;
  items: TodoItem[];
}
