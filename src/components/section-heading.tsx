import { cn } from "@/lib/utils";

export interface SectionHeadingProps extends React.HTMLAttributes<HTMLHeadingElement> {
  children: React.ReactNode;
}

/** Non-collapsible section title, styled to match the accordion triggers. */
export function SectionHeading({ className, children, ...props }: SectionHeadingProps) {
  return (
    <h2 className={cn("py-2.5 text-sm font-medium text-foreground", className)} {...props}>
      {children}
    </h2>
  );
}
