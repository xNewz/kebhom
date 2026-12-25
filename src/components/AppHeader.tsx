"use client";

import React from "react";
import { HelpTip } from "@/components/HelpTip";
import { Compass, Eye, EyeOff, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ModeToggle } from "@/components/ModeToggle";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { usePrivacy } from "@/contexts/PrivacyContext";

interface AppHeaderProps {
  title: string;
  help?: string;
  subtitle?: string;
  icon?: React.ReactNode;
  backHref?: string;
  actions?: React.ReactNode;
}

export function AppHeader({
  title,
  help,
  subtitle,
  icon,
  actions,
}: AppHeaderProps) {
  const { hideBalance, toggleHideBalance, isLockEnabled, lockNow } = usePrivacy();
  return (
    <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 border-b border-border bg-card sticky top-0 z-40 -mt-3 sm:-mt-4 md:-mt-8 -mx-3 sm:-mx-4 md:-mx-8 px-3 py-2 sm:px-6 sm:py-3 md:px-8">
      <div className="flex items-center justify-between gap-2 min-w-0 w-full sm:w-auto">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <SidebarTrigger className="-ml-1 h-8 w-8 sm:h-7 sm:w-7 shrink-0" />
          <Separator orientation="vertical" className="h-4 sm:h-5 shrink-0" />
          {icon && (
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-md sm:rounded-lg bg-secondary text-secondary-foreground flex items-center justify-center shrink-0 [&>svg]:w-3.5 [&>svg]:h-3.5 sm:[&>svg]:w-4 sm:[&>svg]:h-4">
              {icon}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm sm:text-lg font-semibold tracking-tight text-foreground truncate leading-snug">
                {title}
              </h1>
              {help && <HelpTip title={title} content={help} align="start" />}
            </div>
            {subtitle && (
              <p className="text-[11px] sm:text-xs text-muted-foreground truncate leading-tight">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="sm:hidden flex items-center gap-1 shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={toggleHideBalance}
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
            title={hideBalance ? "แสดงยอดเงิน" : "ซ่อนยอดเงิน"}
            aria-label={hideBalance ? "แสดงยอดเงิน" : "ซ่อนยอดเงิน"}
          >
            {hideBalance ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </Button>
          {isLockEnabled && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={lockNow}
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              title="ล็อกแอปตอนนี้"
              aria-label="ล็อกแอปตอนนี้"
            >
              <Lock className="w-4 h-4" />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() =>
              window.dispatchEvent(new CustomEvent("kebhom:start-tour"))
            }
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
            title="แนะนำการใช้งานหน้านี้"
            aria-label="แนะนำการใช้งานหน้านี้"
          >
            <Compass className="w-4 h-4" />
          </Button>
          <ModeToggle className="h-8 w-8" />
        </div>
      </div>

      {actions && (
        <div className="flex sm:hidden items-center justify-end gap-1.5 pt-1.5 border-t border-border/50 overflow-x-auto scroller [&_button]:h-8 [&_button]:text-xs">
          {actions}
        </div>
      )}

      <div className="hidden sm:flex items-center gap-2 shrink-0">
        {actions}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={toggleHideBalance}
          className="h-9 w-9 text-muted-foreground hover:text-foreground"
          title={hideBalance ? "แสดงยอดเงิน" : "ซ่อนยอดเงิน"}
          aria-label={hideBalance ? "แสดงยอดเงิน" : "ซ่อนยอดเงิน"}
        >
          {hideBalance ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </Button>
        {isLockEnabled && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={lockNow}
            className="h-9 w-9 text-muted-foreground hover:text-foreground"
            title="ล็อกแอปตอนนี้"
            aria-label="ล็อกแอปตอนนี้"
          >
            <Lock className="w-4 h-4" />
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() =>
            window.dispatchEvent(new CustomEvent("kebhom:start-tour"))
          }
          className="h-9 w-9 text-muted-foreground hover:text-foreground"
          title="แนะนำการใช้งานหน้านี้"
          aria-label="แนะนำการใช้งานหน้านี้"
        >
          <Compass className="w-4 h-4" />
        </Button>
        <ModeToggle />
      </div>
    </header>
  );
}
