import { listStateLimits, copy } from "@nextrole/shared";
import { SearchIcon, XIcon } from "lucide-react";
import { type KeyboardEvent, type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useBelow } from "../hooks/use-below";
import { ownChords } from "../commands/keys";
import { IconButton } from "../components/IconButton";
import { Kbd } from "../components/Kbd";
import { isComposing, LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  onSettle?: () => void;
  ref?: Ref<HTMLTextAreaElement>;
}

const keepsSlash = 'input, textarea, select, [contenteditable="true"], [role="dialog"]';

export function SearchField({ value, onChange, onSettle, ref }: SearchFieldProps) {
  const touch = useBelow("md");
  const box = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => box.current as HTMLTextAreaElement);
  const [typed, setTyped] = useState<string | null>(null);
  const text = typed ?? value;
  const [sync, setSync] = useState<{ value: string; sent: readonly string[] }>({ value, sent: [] });
  if (sync.value !== value) {
    const at = sync.sent.indexOf(value);
    setSync({ value, sent: at < 0 ? [] : sync.sent.slice(at + 1) });
    if (at < 0) setTyped(null);
  }

  useEffect(() => {
    if (touch) return;
    function focusOnSlash(event: globalThis.KeyboardEvent) {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest(keepsSlash)) return;
      event.preventDefault();
      box.current?.focus();
    }
    window.addEventListener("keydown", focusOnSlash);
    return () => window.removeEventListener("keydown", focusOnSlash);
  }, [touch]);

  function send(next: string) {
    setSync((current) => ({ ...current, sent: [...current.sent, next] }));
    onChange(next);
  }

  function change(next: string) {
    setTyped(next);
    send(next);
  }

  function clear() {
    const typing = !touch || document.activeElement === box.current;
    if (typing) setTyped("");
    send("");
    onSettle?.();
    if (typing) box.current?.focus();
  }

  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !isComposing(event)) {
      onSettle?.();
      if (touch) box.current?.blur();
      return;
    }
    if (event.key !== "Escape" || text === "") return;
    event.preventDefault();
    change("");
    onSettle?.();
  }

  return (
    <search data-slot="list-search" className="relative block min-w-0">
      <SearchIcon aria-hidden className="pointer-events-none absolute inset-y-0 left-input-x my-auto size-icon text-faint" />
      <LineInput
        ref={box}
        {...nativeInput.search}
        name={inputName("list", "search")}
        aria-label={copy.lists.search.label}
        placeholder={copy.lists.search.placeholder}
        maxLength={listStateLimits.search}
        value={text}
        onChange={(event) => change(event.target.value)}
        onFocus={() => setTyped((current) => current ?? value)}
        onBlur={() => setTyped(null)}
        onKeyDown={keyDown}
      />
      <div className="absolute inset-y-0 right-0 flex w-control items-center justify-center">
        {text !== "" ? (
          <IconButton label={copy.lists.search.clear} tooltip={copy.common.clear} icon={XIcon} onMouseDown={(event) => event.preventDefault()} onClick={clear} />
        ) : (
          !touch && (
            <Kbd aria-hidden chord={ownChords.searchList} />
          )
        )}
      </div>
    </search>
  );
}
