// `subtitle` is the record's line under its name, as a link row's (`recordIdentity`). `via` holds the labels of the
// relation fields through which the record points here; empty when it is here only through a note mention.
export interface MentionedBy {
  type: string;
  id: string;
  title: string;
  subtitle: string | null;
  via: string[];
}
