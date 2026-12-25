"use client";

import { useEffect } from "react";

function openSection(id: string) {
  const target = document.getElementById(id);
  if (!target) return false;
  if (target instanceof HTMLDetailsElement) target.open = true;
  target.scrollIntoView({ behavior: "smooth", block: "start" });
  return true;
}

export function CompanySectionNav({ items }: { items: [string, string][] }) {
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) openSection(id);
  }, []);

  return (
    <nav>
      {items.map(([id, label]) => (
        <a
          href={`#${id}`}
          key={id}
          onClick={(event) => {
            if (openSection(id)) {
              event.preventDefault();
              window.history.replaceState(null, "", `#${id}`);
            }
          }}
        >
          {label}
        </a>
      ))}
    </nav>
  );
}
