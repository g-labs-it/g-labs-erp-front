import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import api from "@/lib/api";

interface CityInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
}

// A text box for a city that suggests Sri Lankan cities as you type, searched on the server.
// Any text can still be typed, for places that aren't on the list.
export default function CityInput({ id, value, onChange, className = "", placeholder = "Start typing a city..." }: CityInputProps) {
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<string[]>([]);
  const [highlighted, setHighlighted] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);

  // Search only while the user is typing here, not when the value is filled in by the form
  useEffect(() => {
    const term = value.trim();
    if (!open || !term) {
      setResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      api
        .get("/cities", { params: { search: term } })
        .then((res) => {
          if (cancelled) return;
          setResults(Array.isArray(res.data?.data) ? res.data.data : []);
          setHighlighted(-1);
        })
        // Typing still works without suggestions
        .catch(() => !cancelled && setResults([]));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value, open]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  // Nothing to suggest once the text is exactly the only match
  const showList = open && results.length > 0 && !(results.length === 1 && results[0] === value);

  const choose = (city: string) => {
    onChange(city);
    setOpen(false);
    setHighlighted(-1);
  };

  // Use the list's spelling when the typed text matches a city apart from case
  const tidy = () => {
    const term = value.trim().toLowerCase();
    const match = term ? results.find((city) => city.toLowerCase() === term) : undefined;
    if (match && match !== value) onChange(match);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showList) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlighted((h) => Math.min(h + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlighted((h) => Math.max(h - 1, -1));
    } else if (e.key === "Enter" && highlighted >= 0) {
      // Pick the highlighted city instead of submitting the form
      e.preventDefault();
      choose(results[highlighted]);
    } else if (e.key === "Escape") {
      // Close the list without closing a surrounding dialog
      e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <Input
        id={id}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        className={className}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={tidy}
        onKeyDown={handleKeyDown}
      />
      {showList && (
        <div className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-border bg-popover shadow-lg">
          {results.map((city, index) => (
            <button
              type="button"
              key={city}
              // Keep focus in the input so the click isn't lost to the blur
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setHighlighted(index)}
              onClick={() => choose(city)}
              className={`block w-full px-3 py-2 text-left text-sm transition-colors ${index === highlighted ? "bg-muted" : ""}`}
            >
              {city}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
