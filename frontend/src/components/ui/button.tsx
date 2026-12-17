import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const styles = cva(
  'inline-flex items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap transition disabled:pointer-events-none disabled:opacity-55 cursor-pointer',
  {
    variants: {
      variant: {
        primary: 'gradient shadow-lg shadow-indigo/25 hover:brightness-110',
        secondary: 'bg-raised border border-line text-ink hover:border-indigo/50',
        ghost: 'text-muted hover:bg-raised hover:text-ink',
        danger: 'bg-danger/12 text-danger border border-danger/30 hover:bg-danger/20',
      },
      size: { sm: 'h-9 px-3 text-sm', md: 'h-11 px-4 text-sm', lg: 'h-12 px-6 text-base', icon: 'size-10 shrink-0' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof styles> & { loading?: boolean; asChild?: boolean };

export function Button({ className, variant, size, loading, asChild, children, disabled, type = 'button', ...props }: Props) {
  const classes = cn(styles({ variant, size }), className);
  if (asChild) return <Slot className={classes} {...props}>{children}</Slot>;
  return (
    <button type={type} className={classes} disabled={disabled || loading} aria-busy={loading} {...props}>
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
