"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";

type Option = {
  value: string;
  label: string;
  content?: ReactNode;
  description?: string;
  icon?: string;
  disabled?: boolean;
  live?: boolean;
};

function LivePill() {
  return <span className="select-live-pill"><i />Live</span>;
}

export function DashboardSelect({ value, onChange, options, label, runFilter = false }: {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  label: string;
  runFilter?: boolean;
}) {
  const selected = options.find(option => option.value === value);
  // Keep the placeholder in the trigger without taking up a selectable row.
  const items = options
    .filter(option => !runFilter || options.length === 1 || option.value || !option.disabled)
    .map(option => ({ ...option, value: option.value || "__all__" }));

  return (
    <Select value={value || "__all__"} items={items}
      onValueChange={next => {
        if (next != null) onChange(next === "__all__" ? "" : String(next));
      }}>
      <SelectTrigger className="w-full" aria-label={label}>
        <SelectValue>
          <span key={value} className="select-selection-motion country-label">
            {selected?.content ?? <>
              {selected?.icon && <Image src={selected.icon} alt="" width={20} height={14} />}
              <span>{selected?.label || value}</span>
            </>}
            {selected?.live && <LivePill />}
          </span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} scrollArrows={!runFilter}
        className={runFilter ? "run-filter-options" : undefined}>
        {items.map(item => (
          <SelectItem key={item.value} value={item.value} disabled={item.disabled}>
            <span className="select-option">
              <span className="country-label">
                {item.content ?? <>
                  {item.icon && <Image src={item.icon} alt="" width={20} height={14} />}
                  <span title={item.label}>{item.label}</span>
                </>}{item.live && <LivePill />}
              </span>
              {item.description && <small title={item.description}>{item.description}</small>}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
