import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/format";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "accent";
export type ButtonSize = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-winter-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-navy text-white hover:bg-navy-700 active:bg-navy-900",
  secondary:
    "border border-navy-200 bg-white text-navy hover:border-navy-300 hover:bg-navy-50",
  ghost: "text-navy hover:bg-navy-100/70",
  danger: "bg-danger-600 text-white hover:bg-danger-700",
  accent: "bg-accent-400 text-navy-900 hover:bg-accent-500 hover:text-white",
};

const sizes: Record<ButtonSize, string> = {
  sm: "px-3 py-1.5 text-[13px]",
  md: "px-4 py-2.5 text-sm",
  lg: "px-5 py-3 text-[15px]",
};

export function buttonStyles(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  fullWidth = false,
  extra?: string,
): string {
  return cn(base, variants[variant], sizes[size], fullWidth && "w-full", extra);
}

interface PrimaryButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  isLoading?: boolean;
  icon?: ReactNode;
  iconRight?: ReactNode;
  ref?: Ref<HTMLButtonElement>;
}

export function PrimaryButton({
  variant = "primary",
  size = "md",
  fullWidth = false,
  isLoading = false,
  icon,
  iconRight,
  className,
  children,
  ref,
  disabled,
  type = "button",
  ...rest
}: PrimaryButtonProps) {
  return (
    <button
      ref={ref}
      type={type}
      className={buttonStyles(variant, size, fullWidth, className)}
      disabled={disabled ?? isLoading}
      aria-busy={isLoading || undefined}
      {...rest}
    >
      {isLoading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : icon}
      {children}
      {!isLoading ? iconRight : null}
    </button>
  );
}
