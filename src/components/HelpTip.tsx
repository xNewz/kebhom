"use client";

import React from "react";
import { HelpCircle } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

interface HelpTipProps {
  title?: string;
  content: React.ReactNode;
  className?: string;
  align?: "start" | "center" | "end";
}

export function HelpTip({
  title,
  content,
  className,
  align = "center",
}: HelpTipProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={title ? `คำอธิบาย ${title}` : "ดูคำอธิบายเพิ่มเติม"}
          className={cn(
            "relative inline-flex items-center justify-center rounded-full after:absolute after:-inset-1.5 text-muted-foreground/75 hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring transition-colors shrink-0",
            className,
          )}
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        collisionPadding={12}
        align={align}
        sideOffset={6}
        className="w-64 max-w-[calc(100vw-24px)] sm:w-72 p-3 text-xs leading-relaxed text-muted-foreground space-y-1 shadow-md"
      >
        {title && (
          <div className="font-semibold text-foreground text-xs">{title}</div>
        )}
        <div>{content}</div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
