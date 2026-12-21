"use client";

import React from "react";
import { ModeToggle } from "@/components/ModeToggle";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  backHref?: string;
  actions?: React.ReactNode;
}

export function AppHeader({
  title,
  subtitle,
  icon,
  actions,
}: AppHeaderProps) {
  return (
    <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border bg-card sticky top-0 z-40 -mt-3 sm:-mt-4 md:-mt-8 -mx-3 sm:-mx-4 md:-mx-8 px-4 py-3 sm:px-6 md:px-8">
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="h-5" />
        {icon && (
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-secondary text-secondary-foreground flex items-center justify-center shrink-0">
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-foreground truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs sm:text-sm text-muted-foreground truncate">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
        {actions}
        <ModeToggle />
      </div>
    </header>
  );
}
