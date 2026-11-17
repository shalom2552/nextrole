// `subtitle` is the record's line under its name, as a link row's (`recordSubtitle`).
export interface MentionedBy {
  type: string;
  id: string;
  title: string;
  subtitle: string | null;
}
