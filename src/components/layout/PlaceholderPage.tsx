// src/components/layout/PlaceholderPage.tsx
interface PlaceholderPageProps {
  title: string;
  description: string;
}

export function PlaceholderPage({ title, description }: PlaceholderPageProps) {
  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="flex min-h-48 items-center justify-center rounded-xl border border-dashed border-border bg-card/40 text-sm text-muted-foreground">
        该模块将在后续阶段实现
      </div>
    </div>
  );
}
