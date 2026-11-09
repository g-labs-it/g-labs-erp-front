import { ReactNode, useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Loader2, Search } from "lucide-react";

interface SearchPickerProps<T> {
  id?: string;
  placeholder: string;
  // Called with the typed term (debounced); returns the matches to list
  search: (term: string) => Promise<T[]>;
  itemKey: (item: T) => string | number;
  renderItem: (item: T) => ReactNode;
  onSelect: (item: T) => void;
  isDisabled?: (item: T) => boolean;
  emptyText?: string;
  className?: string;
}

// A search box with a dropdown of server-side matches. Selecting an item clears the box,
// so the same picker can add several items in a row.
export default function SearchPicker<T>({
  id,
  placeholder,
  search,
  itemKey,
  renderItem,
  onSelect,
  isDisabled,
  emptyText = "No matches found.",
  className = "",
}: SearchPickerProps<T>) {
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<T[]>([]);
  const [highlighted, setHighlighted] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef(search);
  searchRef.current = search;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      searchRef.current(term.trim())
        .then((items) => {
          if (cancelled) return;
          setResults(items);
          setHighlighted(0);
        })
        .catch(() => !cancelled && setResults([]))
        .finally(() => !cancelled && setLoading(false));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [term, open]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const choose = (item: T) => {
    if (isDisabled?.(item)) return;
    onSelect(item);
    setTerm("");
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setHighlighted((h) => Math.min(h + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlighted((h) => Math.max(h - 1, 0));
    } else if (e.key === "Enter") {
      // Never submit the surrounding form from the search box
      e.preventDefault();
      if (open && results[highlighted]) choose(results[highlighted]);
    } else if (e.key === "Escape" && open) {
      e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <Search className="absolute left-2.5 top-3 h-4 w-4 text-muted-foreground" />
      <Input
        id={id}
        placeholder={placeholder}
        className="pl-9"
        autoComplete="off"
        value={term}
        onChange={(e) => { setTerm(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
      />
      {open && (
        <div className="absolute z-50 mt-1 w-full max-h-72 overflow-y-auto rounded-md border border-border bg-popover shadow-lg">
          {loading ? (
            <div className="py-6 text-center">
              <Loader2 className="h-4 w-4 animate-spin text-primary mx-auto" />
            </div>
          ) : results.length === 0 ? (
            <div className="px-3 py-4 text-center text-sm text-muted-foreground">{emptyText}</div>
          ) : (
            results.map((item, index) => {
              const disabled = isDisabled?.(item) ?? false;
              return (
                <button
                  type="button"
                  key={itemKey(item)}
                  disabled={disabled}
                  onMouseEnter={() => setHighlighted(index)}
                  onClick={() => choose(item)}
                  className={`block w-full px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    index === highlighted ? "bg-muted" : ""
                  }`}
                >
                  {renderItem(item)}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
