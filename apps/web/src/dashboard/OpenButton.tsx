import { ArrowUpRightIcon } from "lucide-react";
import { IconButton } from "../components/IconButton";

interface OpenButtonProps {
  title: string;
  words: { open: (title: string) => string; openIn: (where: string) => string };
  to: string;
  search?: Record<string, unknown>;
  where: string;
}

export function OpenButton({ title, words, to, search, where }: OpenButtonProps) {
  return <IconButton label={words.open(title)} tooltip={words.openIn(where)} icon={ArrowUpRightIcon} to={to} search={search} />;
}
