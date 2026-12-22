import { cn } from '@/shared/lib/cn';

const control =
  'w-full rounded-none border border-ink/25 bg-paper px-4 py-3 text-base text-ink placeholder:text-stone/70 transition-colors focus:border-ink focus:outline-none focus-visible:outline-none aria-[invalid=true]:border-danger';

/** Label + control + error, with ids wired for accessibility. */
export function Field({
  id,
  label,
  error,
  hint,
  className,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('space-y-2', className)}>
      <label
        htmlFor={id}
        className="block text-xs font-medium uppercase tracking-[0.16em] text-stone [:lang(bn)_&]:text-sm [:lang(bn)_&]:tracking-normal"
      >
        {label}
      </label>
      {children}
      {hint && !error ? <p className="text-xs text-stone">{hint}</p> : null}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function Input({ className, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      aria-describedby={props['aria-invalid'] ? `${props.id}-error` : undefined}
      className={cn(control, className)}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return <textarea className={cn(control, 'min-h-24 resize-y', className)} {...props} />;
}

/** The arrow's URL is written with %20: a space would split the class name and lose the arrow. */
export function Select({ className, ...props }: React.ComponentProps<'select'>) {
  return (
    <select
      className={cn(
        control,
        'cursor-pointer appearance-none bg-[url("data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%2712%27%20height=%2712%27%20viewBox=%270%200%2012%2012%27%3E%3Cpath%20d=%27M2%204l4%204%204-4%27%20fill=%27none%27%20stroke=%27%23a08a6e%27%20stroke-width=%271.2%27/%3E%3C/svg%3E")] bg-[length:14px] bg-[right_1rem_center] bg-no-repeat pr-10',
        className,
      )}
      {...props}
    />
  );
}
