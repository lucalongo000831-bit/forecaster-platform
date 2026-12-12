"use client";

import { useLayoutEffect, useRef } from "react";

export interface TechnicalDateOption { value: string; label: string; }

/** Keep native date menus and every observation, without a React fiber for
 * each option. MAX can otherwise trigger quadratic host-sibling reconciliation.
 * Options are created as text nodes, never parsed as HTML. */
export function TechnicalProfileDateSelect({ label, options, value, onChange }: {
  label: string;
  options: readonly TechnicalDateOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  const selectRef = useRef<HTMLSelectElement>(null);
  useLayoutEffect(() => {
    const select = selectRef.current;
    if (!select) return;
    const fragment = document.createDocumentFragment();
    for (const item of options) {
      const option = document.createElement("option");
      option.value = item.value;
      option.textContent = item.label;
      fragment.appendChild(option);
    }
    select.replaceChildren(fragment);
  }, [options]);
  useLayoutEffect(() => {
    if (selectRef.current) selectRef.current.value = value;
  }, [options, value]);
  return <select ref={selectRef} aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}/>;
}
