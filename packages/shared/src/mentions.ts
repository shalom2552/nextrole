export interface MentionedBy {
  type: string;
  id: string;
  title: string;
  subtitle: string | null;
  via: string[];
  archived: boolean;
}
