import type { EntityType } from "@nextrole/shared";
import { ArrowUpRightIcon } from "lucide-react";
import { IconButton } from "../components/IconButton";
import { listPath } from "../entities/paths";

interface OpenListProps {
  title: string;
  type: EntityType;
  words: { open: (title: string) => string; openIn: (where: string) => string };
  search?: Record<string, unknown>;
}

export function OpenList({ title, type, words, search }: OpenListProps) {
  return <IconButton label={words.open(title)} tooltip={words.openIn(type.labels.title.many)} icon={ArrowUpRightIcon} to={listPath(type)} search={search} />;
}
